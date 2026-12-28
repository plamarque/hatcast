package com.hatcast.api.advent

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.Mockito.`when`
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.mock.env.MockEnvironment
import org.springframework.test.context.ActiveProfiles
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.server.ResponseStatusException
import java.sql.Timestamp
import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

@SpringBootTest
@ActiveProfiles("test")
class AdventMemberGameTest {
    @Test fun `compensation is reflected in ranking and result without changing answer`() {
        val awarded = Instant.parse("2026-12-03T12:00:00Z")
        jdbc.update("INSERT INTO advent_score_compensations (user_id, quiz_day, awarded_at, points, reason) VALUES (?, 3, ?, 14, 'Accès tardif')", member, Timestamp.from(awarded))
        try {
            at("2026-12-04T12:00:00Z")
            val answerId = UUID.randomUUID()
            jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, seen_at, late) VALUES (?, 1, ?, 0, 0, ?, ?, ?, FALSE)", member, answerId, Timestamp.from(Instant.parse("2026-12-01T10:00:00Z")), Timestamp.from(Instant.parse("2026-12-01T23:00:00Z")), Timestamp.from(Instant.parse("2026-12-02T10:00:00Z")))
            val ranking = game.ranking(member, troupe, excluded).ranking!!
            assertEquals(25, ranking.score)
            val entry = ranking.entries.single { it.mine }
            assertEquals(14, entry.pointsByDay[3])
            assertEquals("Accès tardif", entry.pointTimeline!!.last().compensationReason)
            assertEquals(25, entry.pointTimeline!!.last().cumulativePoints)
            assertEquals(25, game.result(member, 1)!!.totalPoints)
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ?", Int::class.java, member))
            assertThrows(org.springframework.dao.DataIntegrityViolationException::class.java) {
                jdbc.update("INSERT INTO advent_score_compensations (user_id, quiz_day, awarded_at, points, reason) VALUES (?, 3, ?, 14, 'Accès tardif')", member, Timestamp.from(awarded))
            }
        } finally {
            jdbc.update("DELETE FROM advent_score_compensations WHERE user_id = ?", member)
        }
    }

    @Test fun `portrait adoption credits once after saving and rejects other owners and future quizzes`() {
        val day = 19
        val portrait = "test-adoption.png"
        val ownerGame = AdventMemberGame(jdbc, clock, testGame,
            MockEnvironment().withProperty("hatcast.advent.race-portraits", "$member=$portrait"))
        jdbc.update("""INSERT INTO advent_quizzes
            (quiz_day, display_name, portrait_ref, statement_0, statement_1, statement_2, false_choice)
            VALUES (?, 'Fictif', ?, 'A', 'B', 'C', 0)""", day, portrait)
        try {
            val session = ownerGame.session()
            at("2026-12-18T12:00:00Z")
            assertThrows(ResponseStatusException::class.java) {
                ownerGame.adoptPortrait(member, day, session, false) { fail<Unit>("future portrait") }
            }
            at("2026-12-19T12:00:00Z")
            assertThrows(ResponseStatusException::class.java) {
                ownerGame.adoptPortrait(other, day, session, false) { fail<Unit>("foreign portrait") }
            }
            assertThrows(IllegalStateException::class.java) {
                ownerGame.adoptPortrait(member, day, session, false) { error("storage failed") }
            }
            assertFalse(ownerGame.portraitAwarded(member))

            assertEquals(10, ownerGame.adoptPortrait(member, day, session, false) { assertEquals(portrait, it) })
            assertEquals(0, ownerGame.adoptPortrait(member, day, session, false) { assertEquals(portrait, it) })
            val updated = Instant.parse("2026-12-19T12:00:00Z")
            assertEquals(portrait, ownerGame.recoverablePortrait(member, "first.png", updated))
            assertNull(ownerGame.recoverablePortrait(member, "replacement.png", updated.plusSeconds(10)))
            assertNull(ownerGame.recoverablePortrait(other, "first.png", updated))
            val ranking = ownerGame.ranking(member, troupe, excluded).ranking!!
            assertEquals(10, ranking.score)
            assertEquals(10, ranking.entries.single { it.mine }.pointTimeline!!.single().portraitPoints)
        } finally {
            jdbc.update("DELETE FROM advent_portrait_awards WHERE user_id = ?", member)
            jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = ?", day)
        }
    }

    @Test fun `pending bonus elf is private until reveal and grants five points without a quiz and avoids a duplicate supplement`() {
        val day = 20
        val portrait = "pending-fixture.png"
        val realClock = org.mockito.Mockito.mock(AdventRealClock::class.java)
        fun advanceTo(instant: String) {
            at(instant)
            `when`(realClock.instant()).thenReturn(Instant.parse(instant))
        }
        val ownerGame = AdventMemberGame(jdbc, clock, testGame,
            MockEnvironment().withProperty("hatcast.advent.race-portraits", "$member=$portrait"), realClock)
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (?, 'Fictif', 'A', 'B', 'C', 0)", day)
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, portrait_ref) VALUES (?, 'pending-fixture', 'Fictif bonus', ?)", day, portrait)
        try {
            advanceTo("2026-12-20T23:00:00Z")
            val unplayed = ownerGame.calendar(member).days!![day - 1]
            assertEquals("past-unplayed", unplayed.state)
            assertTrue(unplayed.bonusElfDownload)

            advanceTo("2026-12-20T12:00:00Z")
            assertFalse(ownerGame.calendar(member, preview = true).days!![day - 1].bonusElfDownload)
            val generation = ownerGame.reconcile(member, day).generation!!
            val attempt = UUID.randomUUID()
            ownerGame.reserve(member, day, attempt, generation)
            val gift = AdventBonusGift("Fictif bonus", 5)
            assertEquals(gift, ownerGame.confirm(member, day, 0, attempt).bonusGift)
            assertEquals(gift, ownerGame.confirm(member, day, 0, attempt).bonusGift)
            assertNull(ownerGame.result(member, day))
            assertEquals(0, ownerGame.ranking(member, troupe, excluded).ranking!!.score)
            assertNull(ownerGame.quiz(day, bonus = true, user = member))
            assertEquals("unavailable", ownerGame.reconcile(member, day, bonus = true).status)
            assertNull(ownerGame.calendar(member).days!![day - 1].bonusState)
            assertNull(ownerGame.bonusElfDownload(member, day))
            assertNull(ownerGame.racePortrait(troupe, member, excluded))

            advanceTo("2026-12-20T23:00:00Z")
            val result = ownerGame.result(member, day)!!
            assertFalse(result.bonusAvailable)
            assertEquals(gift, result.bonusGift)
            assertEquals(16, result.totalPoints)
            ownerGame.acknowledge(member, day, UUID.fromString(result.answerId))
            assertTrue(ownerGame.calendar(member).days!![day - 1].bonusElfDownload)
            val ranking = ownerGame.ranking(member, troupe, excluded).ranking!!
            assertEquals(16, ranking.score)
            val timelineStep = ranking.entries.single { it.mine }.pointTimeline!!.single()
            assertEquals(5, timelineStep.giftPoints)
            assertEquals(16, timelineStep.quizPoints)
            assertEquals(ranking.score, timelineStep.cumulativePoints)
            assertFalse(ownerGame.calendar(other).days!![day - 1].bonusElfDownload)
            assertEquals(portrait, ownerGame.bonusElfDownload(member, day))
            assertNull(ownerGame.bonusElfDownload(other, day))
            assertEquals(portrait, ownerGame.racePortrait(troupe, member, excluded))
            assertNull(ownerGame.racePortrait(troupe, member, excluded + member))

            jdbc.update("UPDATE advent_quizzes SET portrait_ref = ? WHERE quiz_day = ?", portrait, day)
            assertFalse(ownerGame.calendar(member).days!![day - 1].bonusElfDownload)
            assertNull(ownerGame.bonusElfDownload(member, day))
            assertNull(ownerGame.racePortrait(troupe, member, excluded))
            jdbc.update("UPDATE advent_quizzes SET portrait_ref = NULL WHERE quiz_day = ?", day)

            val lateGeneration = ownerGame.reconcile(other, day, lateAccess = true).generation!!
            val lateAttempt = UUID.randomUUID()
            ownerGame.reserve(other, day, lateAttempt, lateGeneration)
            val lateGift = AdventBonusGift("Fictif bonus", 0)
            assertEquals(lateGift, ownerGame.confirm(other, day, 0, lateAttempt).bonusGift)
            assertEquals(lateGift, ownerGame.result(other, day)!!.bonusGift)
            assertEquals(0, ownerGame.ranking(other, troupe, excluded).ranking!!.score)

            jdbc.update("UPDATE advent_bonus_quizzes SET statement_0 = 'D', statement_1 = 'E', statement_2 = 'F', false_choice = 1 WHERE quiz_day = ?", day)
            assertEquals("available", ownerGame.calendar(member).days!![day - 1].bonusState)
            assertEquals(listOf("D", "E", "F"), ownerGame.quiz(day, bonus = true, user = member)!!.statements)
            assertEquals(portrait, ownerGame.bonusElfDownload(member, day))
            assertEquals(16, ownerGame.result(member, day)!!.totalPoints)

            advanceTo("2026-12-20T12:00:00Z")
            val bonusGeneration = ownerGame.reconcile(member, day, bonus = true).generation!!
            val bonusAttempt = UUID.randomUUID()
            ownerGame.reserve(member, day, bonusAttempt, bonusGeneration, bonus = true)
            ownerGame.confirm(member, day, 1, bonusAttempt, bonus = true)
            advanceTo("2026-12-20T23:00:00Z")
            val bonusResult = ownerGame.result(member, day, bonus = true)!!
            assertNull(bonusResult.bonusGift)
            assertEquals(1, bonusResult.participationPoints)
            assertEquals(27, bonusResult.totalPoints)
            ownerGame.acknowledge(member, day, UUID.fromString(bonusResult.answerId), bonus = true)
            assertEquals(27, ownerGame.ranking(member, troupe, excluded).ranking!!.score)

            val dailyToken = ownerGame.state(member, day, operator = true).replayToken!!
            assertEquals("available", ownerGame.replay(member, day, dailyToken, ownerGame.session()).status)
            assertNull(ownerGame.result(member, day))
            assertEquals(0, ownerGame.ranking(member, troupe, excluded).ranking!!.score)
        } finally {
            jdbc.update("DELETE FROM advent_bonus_attempts WHERE user_id = ? AND quiz_day = ?", member, day)
            jdbc.update("DELETE FROM advent_bonus_generations WHERE user_id = ? AND quiz_day = ?", member, day)
            jdbc.update("DELETE FROM advent_bonus_answers WHERE user_id = ? AND quiz_day = ?", member, day)
            for (table in listOf("advent_member_attempts", "advent_member_generations", "advent_member_replays", "advent_member_answers"))
                jdbc.update("DELETE FROM $table WHERE user_id IN (?, ?) AND quiz_day = ?", member, other, day)
            jdbc.update("DELETE FROM advent_bonus_quizzes WHERE quiz_day = ?", day)
            jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = ?", day)
        }
    }

    @Test fun `bonus requires daily answer and reveals after it without leaking pending points`() {
        jdbc.update("DELETE FROM advent_bonus_quizzes WHERE quiz_day = 1")
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (1, 'bonus-fictif', 'Bonus fictif', 'A', 'B', 'C', 0)")
        assertEquals("unavailable", game.state(member, 1, bonus = true).status)
        assertThrows(ResponseStatusException::class.java) { game.quiz(1, bonus = true, user = member) }
        val dailyGeneration = game.reconcile(member, 1).generation!!
        val dailyAttempt = UUID.randomUUID()
        game.reserve(member, 1, dailyAttempt, dailyGeneration)
        game.confirm(member, 1, 0, dailyAttempt)
        assertEquals("available", game.calendar(member).days!![0].bonusState)
        val generation = game.reconcile(member, 1, bonus = true).generation!!
        val attempt = UUID.randomUUID()
        game.reserve(member, 1, attempt, generation, bonus = true)
        assertEquals("recorded", game.confirm(member, 1, 0, attempt, bonus = true).status)
        assertEquals("recorded", game.confirm(member, 1, 0, attempt, bonus = true).status)
        assertEquals("unavailable", game.state(other, 1, bonus = true).status)
        assertNull(game.result(other, 1, bonus = true))
        assertNull(game.result(member, 1, bonus = true))
        at("2026-12-01T22:59:59Z")
        val pending = game.ranking(other, troupe, excluded).ranking!!.entries.single { !it.mine }
        assertEquals(0, pending.score)
        assertEquals(emptyList<AdventRankingStep>(), pending.pointTimeline)
        at("2026-12-01T23:00:00Z")
        val revealed = game.ranking(other, troupe, excluded).ranking!!.entries.single { !it.mine }
        assertEquals(27, revealed.score)
        assertEquals(listOf(
            AdventRankingStep(1, false, true, 10, 1, 0, 11, 11),
            AdventRankingStep(1, true, true, 10, 6, 0, 16, 27),
        ), revealed.pointTimeline)
        val daily = game.latestUnseen(member)!!
        assertFalse(daily.bonus)
        game.acknowledge(member, 1, UUID.fromString(daily.answerId))
        val bonus = game.latestUnseen(member)!!
        assertTrue(bonus.bonus)
        assertEquals(6, bonus.participationPoints)
        assertEquals(27, bonus.totalPoints)
        game.acknowledge(member, 1, UUID.fromString(bonus.answerId), bonus = true)
        assertNull(game.latestUnseen(member))
        assertEquals(27, game.ranking(member, troupe, excluded).ranking!!.score)
    }
    @Test fun `skipped bonus follows daily reveal and late play never changes score`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 4")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (4, 'Daily', 'A', 'B', 'C', 0)")
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (4, 'bonus-late', 'Bonus', 'A', 'B', 'C', 0)")
        at("2026-12-04T12:00:00Z")
        val generation=game.reconcile(member, 4).generation!!;val attempt=UUID.randomUUID()
        game.reserve(member, 4, attempt, generation);game.confirm(member, 4, 0, attempt)
        at("2026-12-04T23:00:00Z")
        val daily=game.latestUnseen(member)!!
        assertFalse(daily.bonus);assertTrue(daily.bonusAvailable);assertEquals(11, daily.totalPoints)
        game.acknowledge(member, 4, UUID.fromString(daily.answerId))
        val lateGeneration=game.reconcile(member, 4, lateAccess = true, bonus = true).generation!!;val lateAttempt=UUID.randomUUID()
        game.reserve(member, 4, lateAttempt, lateGeneration, bonus = true)
        game.confirm(member, 4, 0, lateAttempt, bonus = true)
        val result=game.result(member, 4, bonus = true)!!
        assertTrue(result.late);assertEquals(0, result.responsePoints + result.participationPoints + result.bonusPoints);assertEquals(11, result.totalPoints)
        val ranking = game.ranking(member, troupe, excluded).ranking!!
        assertEquals(11, ranking.score)
        assertEquals(listOf(AdventRankingStep(4, false, true, 10, 1, 0, 11, 11)), ranking.entries.single { it.mine }.pointTimeline)
    }
    @Test fun `replaying the daily answer clears the bonus answer too`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 5")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (5, 'Daily', 'A', 'B', 'C', 0)")
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (5, 'bonus-replay', 'Bonus', 'A', 'B', 'C', 0)")
        at("2026-12-05T12:00:00Z")
        val gen=game.reconcile(member,5,operator=true).generation!!;val attempt=UUID.randomUUID()
        game.reserve(member,5,attempt,gen,operator=true);val daily=game.confirm(member,5,0,attempt,operator=true)
        val bonusGen=game.reconcile(member,5,operator=true,bonus=true).generation!!;val bonusAttempt=UUID.randomUUID()
        game.reserve(member,5,bonusAttempt,bonusGen,operator=true,bonus=true);val bonus=game.confirm(member,5,1,bonusAttempt,operator=true,bonus=true)
        jdbc.update("INSERT INTO advent_bonus_answers (user_id,quiz_day,answer_id,choice,correct_choice,answered_at,reveal_at) SELECT ?,quiz_day,?,choice,correct_choice,answered_at,reveal_at FROM advent_bonus_answers WHERE user_id=? AND quiz_day=5", other, UUID.randomUUID(), member)
        game.replay(member,5,UUID.randomUUID(),game.session())
        assertEquals(bonus.replayToken,game.state(member,5,operator=true,bonus=true).replayToken)
        assertEquals("available",game.replay(member,5,daily.replayToken!!,game.session()).status)
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id=? AND quiz_day=5",Int::class.java,member))
        for (table in listOf("advent_bonus_answers", "advent_bonus_attempts", "advent_bonus_generations", "advent_bonus_replays"))
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM $table WHERE user_id=? AND quiz_day=5",Int::class.java,member))
        assertEquals("available",game.state(member,5,operator=true).status)
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM advent_bonus_answers WHERE user_id=? AND quiz_day=5",Int::class.java,other))
    }
    @Test fun `replaying from the bonus resets both quizzes`() {
        jdbc.update("DELETE FROM advent_bonus_quizzes WHERE quiz_day = 7")
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 7")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (7, 'Daily', 'A', 'B', 'C', 0)")
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (7, 'bonus-reset', 'Bonus', 'A', 'B', 'C', 0)")
        at("2026-12-07T12:00:00Z")
        val dailyGen = game.reconcile(member,7,operator=true).generation!!; val dailyAttempt=UUID.randomUUID()
        game.reserve(member,7,dailyAttempt,dailyGen,operator=true); game.confirm(member,7,0,dailyAttempt,operator=true)
        val bonusGen = game.reconcile(member,7,operator=true,bonus=true).generation!!; val bonusAttempt=UUID.randomUUID()
        game.reserve(member,7,bonusAttempt,bonusGen,operator=true,bonus=true); val bonus=game.confirm(member,7,1,bonusAttempt,operator=true,bonus=true)
        assertEquals("available",game.replay(member,7,bonus.replayToken!!,game.session(),bonus=true).status)
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id=? AND quiz_day=7",Int::class.java,member))
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM advent_bonus_answers WHERE user_id=? AND quiz_day=7",Int::class.java,member))
        assertEquals("available",game.reconcile(member,7,operator=true).status)
    }
    @Test fun `Christmas reveals daily then bonus and final ranking includes both`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day=24")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day,display_name,statement_0,statement_1,statement_2,false_choice) VALUES (24,'Daily','A','B','C',0)")
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day,character_key,display_name,statement_0,statement_1,statement_2,false_choice) VALUES (24,'bonus-christmas','Bonus','A','B','C',0)")
        at("2026-12-24T22:59:59Z")
        val gen=game.reconcile(member,24).generation!!;val attempt=UUID.randomUUID()
        game.reserve(member,24,attempt,gen);game.confirm(member,24,0,attempt)
        val bonusGen=game.reconcile(member,24,bonus=true).generation!!;val bonusAttempt=UUID.randomUUID()
        game.reserve(member,24,bonusAttempt,bonusGen,bonus=true);game.confirm(member,24,0,bonusAttempt,bonus=true)
        assertNull(game.result(member,24));assertNull(game.result(member,24,bonus=true))
        assertEquals(0,game.ranking(member,troupe,excluded).ranking!!.score)
        at("2026-12-24T23:00:00Z")
        val daily=game.latestUnseen(member)!!;assertFalse(daily.bonus);assertTrue(daily.bonusUnseen)
        game.acknowledge(member,24,UUID.fromString(daily.answerId))
        val bonus=game.latestUnseen(member)!!;assertTrue(bonus.bonus)
        game.acknowledge(member,24,UUID.fromString(bonus.answerId),bonus=true)
        assertEquals(27,game.ranking(member,troupe,excluded).ranking!!.score)
        assertEquals("christmas",game.calendar(member).days!![24].state)
    }
    @Test fun `late daily and bonus are played in order without points`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day=6")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day,display_name,statement_0,statement_1,statement_2,false_choice) VALUES (6,'Daily','A','B','C',0)")
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day,character_key,display_name,statement_0,statement_1,statement_2,false_choice) VALUES (6,'bonus-both-late','Bonus','A','B','C',0)")
        at("2026-12-07T12:00:00Z")
        assertEquals("unavailable",game.reconcile(member,6,lateAccess=true,bonus=true).status)
        val gen=game.reconcile(member,6,lateAccess=true).generation!!;val attempt=UUID.randomUUID()
        game.reserve(member,6,attempt,gen);game.confirm(member,6,0,attempt)
        assertTrue(game.result(member,6)!!.bonusAvailable)
        val bonusGen=game.reconcile(member,6,lateAccess=true,bonus=true).generation!!;val bonusAttempt=UUID.randomUUID()
        game.reserve(member,6,bonusAttempt,bonusGen,bonus=true);game.confirm(member,6,0,bonusAttempt,bonus=true)
        assertTrue(game.result(member,6,bonus=true)!!.late)
        assertEquals(0,game.ranking(member,troupe,excluded).ranking!!.score)
    }
    @Test fun `after Christmas the bonus is independent and both answers remain unscored`() {
        jdbc.update("DELETE FROM advent_bonus_quizzes WHERE quiz_day = 1")
        jdbc.update("""INSERT INTO advent_bonus_quizzes
            (quiz_day, character_key, display_name, portrait_ref, statement_0, statement_1, statement_2, false_choice)
            VALUES (1, 'fictional-bonus', 'Bonus fictif', 'bonus.png', 'A', 'B', 'C', 0)""")
        at("2026-12-25T22:59:59Z")
        assertNull(game.calendar(member).days!!.first().bonusPortraitName)
        assertNull(game.calendarPortrait(1, bonus = true))
        at("2026-12-25T23:00:00Z")
        val day = game.calendar(member).days!!.first()
        assertEquals("Bonus fictif", day.bonusPortraitName)
        assertEquals("available", day.bonusState)
        assertEquals("bonus.png", game.calendarPortrait(1, bonus = true))
        assertEquals("Bonus fictif", game.quiz(1, bonus = true, user = member)!!.name)
        assertEquals("unavailable", game.state(member, 1, preview = true, bonus = true).status)
        assertEquals("closed", game.reconcile(member, 1, bonus = true).status)
        val bonus = game.reconcile(member, 1, lateAccess = true, bonus = true)
        val attempt = UUID.randomUUID()
        game.reserve(member, 1, attempt, bonus.generation!!, bonus = true)
        game.confirm(member, 1, 0, attempt, bonus = true)
        assertTrue(game.result(member, 1, bonus = true)!!.late)
        assertEquals(0, game.result(member, 1, bonus = true)!!.totalPoints)
        val recorded = game.calendar(member).days!!.first()
        assertEquals("recorded", recorded.bonusState)
        assertEquals("past-unplayed", recorded.state)
        val daily = game.reconcile(member, 1, lateAccess = true)
        val dailyAttempt = UUID.randomUUID()
        game.reserve(member, 1, dailyAttempt, daily.generation!!)
        game.confirm(member, 1, 0, dailyAttempt)
        assertFalse(game.result(member, 1)!!.bonusAvailable)
        assertEquals(0, game.result(member, 1)!!.totalPoints)
        assertEquals(0, game.ranking(member, troupe, excluded).ranking!!.score)
    }

    @Test fun `daily portraits are available even without playing only from midnight in Paris`() {
        jdbc.update("UPDATE advent_quizzes SET portrait_ref = 'fixture.png' WHERE quiz_day = 1")
        at("2026-12-25T22:59:59Z")
        assertNull(game.calendar(member).days!!.first().portraitName)
        assertNull(game.calendarPortrait(1))

        at("2026-12-25T23:00:00Z")
        val days = game.calendar(member).days!!
        assertEquals("past-unplayed", days.first().state)
        assertEquals("Personnage fictif", days.first().portraitName)
        assertEquals("fixture.png", game.calendarPortrait(1))
        assertNull(days.last().portraitName)
    }

    @Test fun `early Christmas is available in private preview but locked for ordinary members`() {
        assertEquals("christmas", game.calendar(member, preview = true).days!![24].state)
        assertEquals("locked", game.calendar(member).days!![24].state)
    }
    @Autowired lateinit var game: AdventMemberGame
    @Autowired lateinit var jdbc: JdbcTemplate
    @Autowired lateinit var testGame: AdventTestAnswers
    @Autowired lateinit var txManager: PlatformTransactionManager
    @MockBean lateinit var clock: AdventMemberClock
    private val troupe = UUID.randomUUID()
    private val member = UUID.randomUUID()
    private val other = UUID.randomUUID()
    private val excluded = setOf(UUID.randomUUID(), UUID.randomUUID())
    private fun at(value: String) { `when`(clock.instant()).thenReturn(Instant.parse(value)) }
    @BeforeEach fun prepare() {
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)", troupe, "Troupe fictive", "advent-$troupe")
        for (id in excluded + setOf(member, other)) {
            jdbc.update("INSERT INTO users (id, google_sub, slug, created_at, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", id, "advent-$id", "advent-$id")
            jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, id, "Fictif $id")
        }
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 1")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (1, 'Personnage fictif', 'A', 'B', 'C', 0)")
        at("2026-12-01T12:00:00Z")
    }
    @Test fun `privileged capability publishes real answers but not future previews`() {
        val analytics = org.mockito.Mockito.mock(org.springframework.context.ApplicationEventPublisher::class.java)
        val publishingGame = AdventMemberGame(jdbc, clock, testGame, MockEnvironment(), AdventRealClock(), analytics)
        val generation = publishingGame.reconcile(member, 1, testFuture = true).generation!!
        val attempt = UUID.randomUUID()
        publishingGame.reserve(member, 1, attempt, generation, testFuture = true)
        publishingGame.confirm(member, 1, 0, attempt, testFuture = true)
        publishingGame.confirm(member, 1, 0, attempt, testFuture = true)
        org.mockito.Mockito.verify(analytics, org.mockito.Mockito.times(1)).publishEvent(org.mockito.ArgumentMatchers.any(AdventMetricsChanged::class.java))
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 2")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (2, 'Fictif', 'A', 'B', 'C', 0)")
        val futureGeneration = publishingGame.reconcile(other, 2, testFuture = true).generation!!
        val futureAttempt = UUID.randomUUID()
        publishingGame.reserve(other, 2, futureAttempt, futureGeneration, testFuture = true)
        publishingGame.confirm(other, 2, 0, futureAttempt, testFuture = true)
        org.mockito.Mockito.verify(analytics, org.mockito.Mockito.times(1)).publishEvent(org.mockito.ArgumentMatchers.any(AdventMetricsChanged::class.java))
    }
    @Test fun `isolated future gift waits for its reveal without changing the clock`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 2")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (2, 'Fictif', 'A', 'B', 'C', 0)")
        jdbc.update("UPDATE advent_quizzes SET story_0 = ?, story_2 = ? WHERE quiz_day = 2", "Première\n\nDeuxième", "Fin")
        val before = game.clockProjection().date
        assertEquals("locked", game.calendar(member).days!![1].state)
        assertThrows(ResponseStatusException::class.java) { game.quiz(2) }
        assertEquals(listOf("Première\n\nDeuxième", null, "Fin"), game.quiz(2, testFuture = true)!!.stories)
        assertEquals("today", game.calendar(member, testFuture = true).days!![1].state)
        assertEquals("christmas", game.calendar(member, testFuture = true).days!![24].state)
        assertEquals("locked", game.calendar(member).days!![24].state)
        assertEquals("christmas", game.calendar(member, preview = true).days!![24].state)
        val generation = game.reconcile(member, 2, operator = true, testFuture = true).generation!!
        val attempt = UUID.randomUUID()
        assertEquals("available", game.reserve(member, 2, attempt, generation, operator = true, testFuture = true).status)
        val answer = game.confirm(member, 2, 0, attempt, operator = true, testFuture = true)
        assertEquals("recorded", answer.status)
        assertNull(game.result(member, 2))
        assertNull(game.result(other, 2, testFuture = true))
        assertNull(game.result(member, 2, testFuture = true))
        assertEquals("pending", game.calendar(member, testFuture = true).days!![1].outcome)
        assertThrows(ResponseStatusException::class.java) { game.acknowledge(member, 2, answer.replayToken!!, testFuture = true) }
        assertThrows(ResponseStatusException::class.java) { game.history(member, 2, testFuture = true) }
        val previewResult = game.result(member, 2, preview = true)!!
        assertTrue(previewResult.correct)
        assertEquals(listOf("Première\n\nDeuxième", null, "Fin"), previewResult.stories)
        assertEquals(before, game.clockProjection().date)
        assertEquals("available", game.replay(member, 2, answer.replayToken!!, game.session(), testFuture = true).status)
    }
    @Test fun `previously acknowledged future answer remains seen and accessible only after reveal`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 2")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (2, 'Fictif', 'A', 'B', 'C', 0)")
        val answerId = UUID.randomUUID()
        val seenAt = Instant.parse("2026-12-01T12:01:00Z")
        val revealAt = Instant.parse("2026-12-02T23:00:00Z")
        jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, seen_at, late) VALUES (?, 2, ?, 0, 0, ?, ?, ?, FALSE)", member, answerId, Timestamp.from(Instant.parse("2026-12-01T12:00:00Z")), Timestamp.from(revealAt), Timestamp.from(seenAt))

        at("2026-12-02T22:59:59Z")
        assertNull(game.result(member, 2, testFuture = true))
        assertNull(game.latestUnseen(member))
        assertThrows(ResponseStatusException::class.java) { game.history(member, 2, testFuture = true) }
        assertEquals("pending", game.calendar(member, testFuture = true).days!![1].outcome)

        at("2026-12-02T23:00:00Z")
        assertNull(game.latestUnseen(member))
        val history = game.history(member, 2).history!!
        assertEquals(answerId.toString(), history.result!!.answerId)
        assertTrue(history.result!!.seen)
        assertTrue(history.result!!.correct)
        assertEquals(seenAt, jdbc.queryForObject("SELECT seen_at FROM advent_member_answers WHERE user_id = ? AND quiz_day = 2", Timestamp::class.java, member)!!.toInstant())
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ? AND quiz_day = 2", Int::class.java, member))
    }
    @Test fun `future test access preserves missing content and other members ranking`() {
        val operator = excluded.first()
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day IN (2, 3)")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (2, 'Fictif', 'A', 'B', 'C', 0)")
        val beforeRanking = game.ranking(other, troupe, excluded, operator = true).ranking
        val beforeOther = game.calendar(other).days
        val calendar = game.calendar(operator, testFuture = true).days!!
        assertEquals("missing", calendar[2].state)
        assertEquals("christmas", calendar[24].state)
        assertNull(game.quiz(3, testFuture = true))
        assertEquals("unavailable", game.state(operator, 3, testFuture = true).status)
        assertThrows(ResponseStatusException::class.java) { game.quiz(25, testFuture = true) }
        val generation = game.reconcile(operator, 2, operator = true, testFuture = true).generation!!
        val attempt = UUID.randomUUID()
        game.reserve(operator, 2, attempt, generation, operator = true, testFuture = true)
        game.confirm(operator, 2, 0, attempt, operator = true, testFuture = true)
        assertEquals(beforeOther, game.calendar(other).days)
        assertEquals(beforeRanking, game.ranking(other, troupe, excluded, operator = true).ranking)
        assertNull(game.result(other, 2, testFuture = true))
        assertEquals("played", game.calendar(operator, testFuture = true).days!![1].state)
        assertNull(game.result(operator, 2, testFuture = true))
    }
    @Test fun `future score omits pending today and changes only after reveal`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        for (day in 2..3) {
            jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = ?", day)
            jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (?, 'Fictif', 'A', 'B', 'C', 0)", day)
        }
        for (day in 1..3) {
            val generation = game.reconcile(member, day, operator = true, testFuture = true).generation!!
            val attempt = UUID.randomUUID()
            assertEquals("available", game.reserve(member, day, attempt, generation, operator = true, testFuture = true).status)
            assertEquals("recorded", game.confirm(member, day, 0, attempt, operator = true, testFuture = true).status)
        }
        assertNull(game.result(member, 3, testFuture = true))
        assertNull(game.result(member, 1, testFuture = true))
        val dayTwo = LocalDate.of(2026, 12, 2)
        assertNull(game.result(member, 2, simulated = dayTwo, testFuture = true))
        val revealedDayOne = game.result(member, 1, simulated = dayTwo)!!
        game.acknowledge(member, 1, UUID.fromString(revealedDayOne.answerId), simulated = dayTwo)
        assertEquals("pending", game.calendar(member, simulated = dayTwo, testFuture = true).days!![1].outcome)
        assertNull(game.result(member, 3, simulated = dayTwo, testFuture = true))
        val dayThree = LocalDate.of(2026, 12, 3)
        assertNull(game.result(member, 3, simulated = dayThree, testFuture = true))
        val revealed = game.result(member, 3, simulated = LocalDate.of(2026, 12, 4), testFuture = true)!!
        assertEquals(35, revealed.totalPoints)
        assertEquals(2, revealed.bonusPoints)
    }
    @Test fun `opening replay clears only the ordinary day for the current member`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        game.confirm(member, 1, 0, reserve())
        game.dismiss(member)
        game.dismiss(other)
        val otherGeneration = game.reconcile(other, 1).generation!!
        val otherAttempt = UUID.randomUUID()
        game.reserve(other, 1, otherAttempt, otherGeneration)
        game.confirm(other, 1, 1, otherAttempt)
        val preparation = game.prepareOpeningReplay(session)
        assertEquals(LocalDate.of(2026, 12, 1), preparation.date)
        assertTrue(preparation.eligible)
        assertThrows(ResponseStatusException::class.java) { game.replayOpening(member, session, preparation.date.plusDays(1)) }
        assertThrows(ResponseStatusException::class.java) { game.replayOpening(member, UUID.randomUUID(), preparation.date) }
        assertFalse(game.entry(member).autoOpen)
        game.replayOpening(member, session, preparation.date)
        assertTrue(game.entry(member).autoOpen)
        assertFalse(game.entry(other).autoOpen)
        assertEquals("recorded", game.state(other, 1).status)
        game.replayOpening(member, session, preparation.date)
        assertTrue(game.entry(member).autoOpen)
        `when`(clock.isolatedControlsAllowed()).thenReturn(false)
        assertThrows(ResponseStatusException::class.java) { game.replayOpening(member, session, preparation.date) }
    }

    @Test fun `opening replay invalidates a reserved attempt`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        val attempt = reserve()
        game.replayOpening(member, session, LocalDate.of(2026, 12, 1))
        assertEquals("stale", game.confirm(member, 1, 0, attempt).status)
        assertEquals("available", game.state(member, 1).status)
    }
    @Test fun `opening replay preserves earlier unseen results and discovery`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        val discovery = game.discovery(member, session).attemptId!!
        game.discover(member, discovery, session)
        game.confirm(member, 1, 0, reserve())
        at("2026-12-02T12:00:00Z")
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 2")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (2, 'Fictif', 'A', 'B', 'C', 0)")
        val unseen = game.latestUnseen(member)!!
        game.replayOpening(member, session, LocalDate.of(2026, 12, 2))
        assertEquals(unseen.answerId, game.latestUnseen(member)!!.answerId)
        assertTrue(game.discovery(member, session).discovered)
        assertTrue(game.entry(member).autoOpen)
    }
    @Test fun `opening replay rejects missing content and dates outside the quiz period`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 1")
        assertEquals("missing-quiz", game.prepareOpeningReplay(session).reason)
        assertThrows(ResponseStatusException::class.java) { game.replayOpening(member, session, LocalDate.of(2026, 12, 1)) }
        at("2026-11-01T12:00:00Z")
        assertEquals("outside-period", game.prepareOpeningReplay(session).reason)
        assertThrows(ResponseStatusException::class.java) { game.replayOpening(member, session, LocalDate.of(2026, 11, 1)) }
    }
    @Test fun `clock projection samples Paris midnight coherently in real and simulated modes`() {
        at("2026-12-24T22:59:59Z")
        val before = game.clockProjection()
        assertEquals(LocalDate.of(2026, 12, 24), before.date)
        assertEquals(Instant.parse("2026-12-24T22:59:59Z"), before.effectiveInstant)
        assertEquals(Instant.parse("2026-12-24T23:00:00Z"), before.nextMidnight)
        assertFalse(before.simulated)
        at("2026-12-24T23:00:00Z")
        val after = game.clockProjection()
        assertEquals(LocalDate.of(2026, 12, 25), after.date)
        assertEquals(Instant.parse("2026-12-25T23:00:00Z"), after.nextMidnight)
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        val simulated = game.clockProjection(session, LocalDate.of(2026, 12, 2))
        assertEquals(Instant.parse("2026-12-01T23:00:00Z"), simulated.effectiveInstant)
        assertEquals(Instant.parse("2026-12-02T23:00:00Z"), simulated.nextMidnight)
        assertTrue(simulated.simulated)
        `when`(clock.isolatedControlsAllowed()).thenReturn(false)
        assertThrows(ResponseStatusException::class.java) { game.clockProjection(session, LocalDate.of(2026, 12, 2)) }
    }
    private fun reserve(day: Int = 1): UUID {
        val generation = game.reconcile(member, day).generation!!
        val attempt = UUID.randomUUID()
        assertEquals("available", game.reserve(member, day, attempt, generation).status)
        return attempt
    }
    @Test fun `concurrent welcomes remain idempotent and ordinary requests preserve priority`() {
        val session = game.session()
        val first = game.discovery(member, session)
        val second = game.discovery(member, session)
        assertFalse(first.discovered); assertFalse(second.discovered)
        assertNotEquals(first.attemptId, second.attemptId)
        assertFalse(game.discovery(other, session).discovered)
        assertNull(game.discover(other, first.attemptId!!, session))
        game.confirm(member, 1, 0, reserve())
        at("2026-12-01T23:00:00Z")
        val answer = game.latestUnseen(member)!!
        val tx = TransactionTemplate(txManager)
        val pool = Executors.newFixedThreadPool(2)
        try {
            val calls = listOf(first.attemptId!!, second.attemptId!!).map { attempt ->
                pool.submit(Callable { tx.execute { game.discover(member, attempt, session) }!! })
            }
            calls.forEach { assertNotNull(it.get(10, TimeUnit.SECONDS).days) }
        } finally { pool.shutdownNow() }
        assertTrue(game.discovery(member, session).discovered)
        assertNotNull(game.discover(member, first.attemptId!!, session)!!.days)
        assertNotNull(game.discover(member, second.attemptId!!, session)!!.days)
        assertEquals(answer.answerId, game.discover(member, UUID.randomUUID(), session)!!.priorityResult!!.answerId)
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_discoveries WHERE user_id = ?", Int::class.java, member))
        assertEquals(answer.answerId, game.latestUnseen(member)!!.answerId)
        assertEquals(answer.answerId, game.calendar(member).priorityResult!!.answerId)
    }
    @Test fun `welcome attempts expire after 24 hours and are cleaned up`() {
        val session = game.session()
        val first = game.discovery(member, session).attemptId!!
        val second = game.discovery(member, session).attemptId!!
        val expiredOther = game.discovery(other, session).attemptId!!
        game.confirm(member, 1, 0, reserve())
        at("2026-12-02T11:59:59Z")
        assertNotNull(game.discover(member, first, session)!!.days)
        assertNotNull(game.discover(member, second, session)!!.days)
        assertNotNull(game.discover(member, first, session)!!.days)
        at("2026-12-02T12:00:00Z")
        assertNotNull(game.discover(member, first, session)!!.priorityResult)
        assertNull(game.discover(other, expiredOther, session))
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_discovery_attempts WHERE user_id IN (?, ?)", Int::class.java, member, other))
        val fresh = game.discovery(other, session).attemptId!!
        assertNotNull(game.discover(other, fresh, session)!!.days)
    }
    @Test fun `attempt lifetime follows real clock not simulated date`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        val attempt = game.discovery(member, session, LocalDate.of(2026, 12, 5)).attemptId!!
        assertNotNull(game.discover(member, attempt, session, LocalDate.of(2026, 12, 10))!!.days)
    }
    @Test fun `entry and dismissal are shared per member and Paris day`() {
        assertTrue(game.entry(member).autoOpen)
        game.dismiss(member)
        game.dismiss(member)
        assertFalse(game.entry(member).autoOpen)
        assertTrue(game.entry(other).autoOpen)
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_dismissals WHERE user_id = ?", Int::class.java, member))
        at("2026-12-01T23:00:00Z")
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 2")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (2, 'Fictif', 'A', 'B', 'C', 0)")
        assertTrue(game.entry(member).autoOpen)
    }

    @Test fun `absent quiz does not consume entry and an answer prevents opening`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 1")
        assertFalse(game.entry(member).autoOpen)
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_dismissals WHERE user_id = ?", Int::class.java, member))
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (1, 'Fictif', 'A', 'B', 'C', 0)")
        assertTrue(game.entry(member).autoOpen)
        game.confirm(member, 1, 0, reserve())
        assertFalse(game.entry(member).autoOpen)
        at("2026-11-30T22:59:59Z")
        assertThrows(ResponseStatusException::class.java) { game.entry(member) }
        at("2027-01-15T23:00:00Z")
        assertFalse(game.entry(member).autoOpen)
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    fun `vote totals use the Paris day and keep daily and bonus answers separate`() {
        val day = 21
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (21, 'Daily', 'A', 'B', 'C', 0)")
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (21, 'bonus-vote-totals', 'Bonus', 'A', 'B', 'C', 0)")
        val reveal = Timestamp.from(Instant.parse("2026-12-21T23:00:00Z"))
        fun answer(user: UUID, choice: Int, at: String, late: Boolean = false, bonus: Boolean = false) {
            val table = if (bonus) "advent_bonus_answers" else "advent_member_answers"
            jdbc.update("INSERT INTO $table (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, late) VALUES (?, ?, ?, ?, 0, ?, ?, ?)",
                user, day, UUID.randomUUID(), choice, Timestamp.from(Instant.parse(at)), reveal, late)
        }

        answer(member, 0, "2026-12-20T23:00:00Z")
        answer(other, 1, "2026-12-21T22:59:59Z")
        answer(excluded.first(), 2, "2026-12-20T22:59:59Z")
        answer(excluded.last(), 2, "2026-12-21T23:00:00Z")
        answer(member, 2, "2026-12-21T22:59:59Z", bonus = true)
        answer(other, 1, "2026-12-21T12:00:00Z", late = true, bonus = true)

        at("2026-12-21T22:59:59Z")
        assertEquals(404, assertThrows(ResponseStatusException::class.java) { game.voteTotals(member, troupe, day) }.statusCode.value())
        assertEquals(404, assertThrows(ResponseStatusException::class.java) { game.voteTotals(member, troupe, day, preview = true) }.statusCode.value())
        at("2026-12-21T23:00:00Z")
        assertEquals(AdventVoteTotals(2, listOf(1, 1, 0)), game.voteTotals(member, troupe, day))
        assertEquals(AdventVoteTotals(1, listOf(0, 0, 1)), game.voteTotals(member, troupe, day, bonus = true))
        jdbc.update("UPDATE troupe_memberships SET status = 'INACTIVE' WHERE user_id = ? AND troupe_id = ?", other, troupe)
        assertEquals(AdventVoteTotals(2, listOf(1, 1, 0)), game.voteTotals(member, troupe, day))
        jdbc.update("UPDATE troupe_memberships SET status = 'ACTIVE', baseline_role = 'EXTERNE' WHERE user_id = ? AND troupe_id = ?", other, troupe)
        assertEquals(AdventVoteTotals(1, listOf(1, 0, 0)), game.voteTotals(other, troupe, day))
        jdbc.update("UPDATE troupe_memberships SET baseline_role = 'EXTERNE' WHERE user_id = ? AND troupe_id = ?", member, troupe)
        assertEquals(AdventVoteTotals(0, listOf(0, 0, 0)), game.voteTotals(member, troupe, day, bonus = true))
        assertEquals(404, assertThrows(ResponseStatusException::class.java) { game.voteTotals(member, troupe, 25) }.statusCode.value())
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    fun `external answers stay personal while guest sees the member standings`() {
        jdbc.update("UPDATE troupe_memberships SET baseline_role = 'EXTERNE' WHERE user_id = ? AND troupe_id = ?", other, troupe)
        jdbc.update("DELETE FROM advent_bonus_quizzes WHERE quiz_day = 1")
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (1, 'guest-bonus-test', 'Fictif', 'A', 'B', 'C', 0)")
        assertEquals("unavailable", game.reconcile(other, 1, bonus = true).status)
        val generation = game.reconcile(other, 1).generation!!
        val attempt = UUID.randomUUID()
        game.reserve(other, 1, attempt, generation)
        assertTrue(game.confirm(other, 1, 0, attempt).bonusAvailable)
        val bonusGeneration = game.reconcile(other, 1, bonus = true).generation!!
        val bonusAttempt = UUID.randomUUID()
        game.reserve(other, 1, bonusAttempt, bonusGeneration, bonus = true)
        game.confirm(other, 1, 0, bonusAttempt, bonus = true)
        game.confirm(member, 1, 1, reserve())
        org.junit.jupiter.api.Assertions.assertNull(game.result(other, 1))

        at("2026-12-01T23:00:00Z")
        val priority = game.ranking(other, troupe, excluded, guest = true).priorityResult!!
        assertTrue(priority.correct)
        assertFalse(priority.bonus)
        game.acknowledge(other, 1, UUID.fromString(priority.answerId))
        val bonus = game.ranking(other, troupe, excluded, guest = true).priorityResult!!
        assertTrue(bonus.bonus)
        game.acknowledge(other, 1, UUID.fromString(bonus.answerId), bonus = true)
        val personal = game.latestUnseen(member)!!
        game.acknowledge(member, 1, UUID.fromString(personal.answerId))

        for (now in listOf("2026-12-02T12:00:00Z", "2026-12-26T12:00:00Z")) {
            at(now)
            val standings = game.ranking(member, troupe, excluded).ranking!!
            val asGuest = game.ranking(other, troupe, excluded, guest = true).ranking!!
            org.junit.jupiter.api.Assertions.assertNull(asGuest.score)
            org.junit.jupiter.api.Assertions.assertNull(asGuest.rank)
            assertEquals(standings.entries.map { it.copy(mine = false) }, asGuest.entries)
            assertEquals(listOf(1), asGuest.entries.map { it.score })
        }
    }

    @Test fun `calendar and history respect Paris dates personal answers and priority revelation`() {
        val attempt = reserve()
        game.confirm(member, 1, 0, attempt)
        val pending = game.calendar(member).days!!
        assertEquals(25, pending.size)
        assertEquals("played", pending[0].state)
        assertEquals("pending", pending[0].outcome)
        assertNull(game.calendar(other).days!![0].outcome)
        assertEquals("locked", pending[1].state)
        assertEquals("today", game.calendar(other).days!![0].state)
        assertEquals(404, assertThrows(ResponseStatusException::class.java) { game.history(member, 1) }.statusCode.value())
        at("2026-12-01T23:00:00Z")
        val priority = game.calendar(member).priorityResult!!
        assertEquals(priority.answerId, game.history(member, 1).priorityResult!!.answerId)
        game.acknowledge(member, 1, UUID.fromString(priority.answerId))
        assertEquals("played", game.calendar(member).days!![0].state)
        assertEquals(if (priority.correct) "correct" else "incorrect", game.calendar(member).days!![0].outcome)
        assertEquals("past-unplayed", game.calendar(other).days!![0].state)
        assertNull(game.history(other, 1).history!!.falseChoice)
        assertNull(game.history(other, 1).history!!.result)
        assertEquals(priority.answerId, game.history(member, 1).history!!.result!!.answerId)
        assertEquals("available", game.state(other, 1).status)
        at("2027-01-15T22:59:59Z")
        assertEquals("christmas", game.calendar(other).days!![24].state)
        at("2027-01-15T23:00:00Z")
        assertEquals("christmas", game.calendar(other).days!![24].state)
    }

    @Test fun `calendar rolls revealed results back to neutral at the server boundary`() {
        val attempt = reserve()
        game.confirm(member, 1, 1, attempt)
        at("2026-12-01T22:59:59Z")
        assertEquals("pending", game.calendar(member).days!![0].outcome)
        at("2026-12-01T23:00:00Z")
        val priority = game.calendar(member).priorityResult!!
        assertFalse(priority.correct)
        game.acknowledge(member, 1, UUID.fromString(priority.answerId))
        assertEquals("incorrect", game.calendar(member).days!![0].outcome)
        assertNull(game.calendar(other).days!![0].outcome)
        at("2026-12-01T22:59:59Z")
        assertEquals("pending", game.calendar(member).days!![0].outcome)
    }

    @Test fun `out of order preview recalculates only the owners provisional streak bonus`() {
        at("2026-12-01T12:00:00Z")
        for (day in 2..3) {
            jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT ?, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = ?)", day, day)
            jdbc.update("UPDATE advent_quizzes SET false_choice = 0 WHERE quiz_day = ?", day)
        }
        val owner = excluded.first()
        val before = game.ranking(other, troupe, excluded).ranking!!
        fun answer(day: Int) {
            val generation = game.reconcile(owner, day, preview = true).generation!!
            val attempt = UUID.randomUUID()
            assertEquals("available", game.reserve(owner, day, attempt, generation, preview = true).status)
            assertEquals("recorded", game.confirm(owner, day, 0, attempt, preview = true).status)
        }
        answer(3)
        assertEquals(0, game.result(owner, 3, preview = true)!!.bonusPoints)
        answer(2); answer(1)
        assertEquals(2, game.result(owner, 3, preview = true)!!.bonusPoints)
        assertNull(game.result(other, 3, preview = true))
        val after = game.ranking(other, troupe, excluded).ranking!!
        assertEquals(before.score, after.score)
        assertEquals(before.rank, after.rank)
    }

    @Test fun `explicit late answer persists without affecting ranking participation or streak`() {
        val stories = listOf("Premier\n\nÉté", null, "Troisième")
        jdbc.update("UPDATE advent_quizzes SET story_0 = ?, story_2 = ? WHERE quiz_day = 1", stories[0], stories[2])
        at("2026-12-02T12:00:00Z")
        assertEquals("closed", game.reconcile(member, 1).status)
        assertNull(game.history(member, 1).history!!.falseChoice)
        val generation = game.reconcile(member, 1, lateAccess = true).generation!!
        val attempt = UUID.randomUUID()
        assertEquals("available", game.reserve(member, 1, attempt, generation).status)
        val answer = game.confirm(member, 1, 1, attempt)
        assertEquals("recorded", answer.status)
        assertTrue(answer.late)
        assertTrue(game.confirm(member, 1, 0, attempt).late)
        val result = game.result(member, 1)!!
        assertTrue(result.late)
        assertEquals(stories, result.stories)
        assertEquals(stories, game.history(member, 1).history!!.result!!.stories)
        assertEquals("incorrect", game.calendar(member).days!![0].outcome)
        assertFalse(result.correct)
        assertEquals(0, result.responsePoints + result.participationPoints + result.bonusPoints)
        assertNull(game.latestUnseen(member))
        assertNull(game.result(other, 1))
        for (day in 2..4) {
            jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT ?, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = ?)", day, day)
            jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, seen_at) VALUES (?, ?, ?, 0, 0, ?, ?, ?)", member, day, UUID.randomUUID(), Timestamp.from(Instant.parse("2026-12-01T12:00:00Z")), Timestamp.from(Instant.parse("2026-12-02T00:00:00Z")), Timestamp.from(Instant.parse("2026-12-02T00:00:00Z")))
        }
        at("2026-12-05T12:00:00Z")
        assertEquals(35, game.ranking(member, troupe, excluded).ranking!!.score)
        assertEquals(2, game.result(member, 4)!!.bonusPoints)
        assertEquals(0, game.ranking(other, troupe, excluded).ranking!!.score)
        assertEquals(result.answerId, game.history(member, 1).history!!.result!!.answerId)
    }

    @Test fun `simultaneous late confirmation records only one answer`() {
        at("2026-12-02T12:00:00Z")
        val generation = game.reconcile(member, 1, lateAccess = true).generation!!
        val attempt = UUID.randomUUID()
        game.reserve(member, 1, attempt, generation)
        val start = CountDownLatch(1)
        val pool = Executors.newFixedThreadPool(2)
        try {
            val reads = (0..1).map { choice -> pool.submit(Callable { start.await(); game.confirm(member, 1, choice, attempt) }) }
            start.countDown()
            assertTrue(reads.all { it.get(10, TimeUnit.SECONDS).late })
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ? AND quiz_day = 1", Int::class.java, member))
        } finally { pool.shutdownNow() }
    }

    @Test fun `operator replay cannot turn a late answer into scored participation`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        at("2026-12-02T12:00:00Z")
        val session = game.session()
        val generation = game.reconcile(member, 1, true, session, lateAccess = true).generation!!
        val attempt = UUID.randomUUID()
        game.reserve(member, 1, attempt, generation, true, session)
        val recorded = game.confirm(member, 1, 0, attempt, true, session)
        assertEquals("available", game.replay(member, 1, recorded.replayToken!!, session).status)
        assertEquals("closed", game.reconcile(member, 1, true, session).status)
        val lateGeneration = game.reconcile(member, 1, true, session, lateAccess = true).generation!!
        val replayAttempt = UUID.randomUUID()
        game.reserve(member, 1, replayAttempt, lateGeneration, true, session)
        assertTrue(game.confirm(member, 1, 0, replayAttempt, true, session).late)
        assertEquals(0, game.ranking(member, troupe, excluded, true, session).ranking!!.score)
    }

    @Test fun `late replay on its simulated day remains unscored and hidden until reveal`() {
        val stories = listOf("Premier\n\nÉté", null, "Troisième")
        jdbc.update("UPDATE advent_quizzes SET story_0 = ?, story_2 = ? WHERE quiz_day = 1", stories[0], stories[2])
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        at("2026-12-02T12:00:00Z")
        val session = game.session()
        val later = LocalDate.of(2026, 12, 2)
        val today = LocalDate.of(2026, 12, 1)
        val generation = game.reconcile(member, 1, true, session, later, true).generation!!
        val attempt = UUID.randomUUID()
        game.reserve(member, 1, attempt, generation, true, session, later)
        val recorded = game.confirm(member, 1, 0, attempt, true, session, later)
        assertEquals("available", game.replay(member, 1, recorded.replayToken!!, session, today).status)
        val replayState = game.reconcile(member, 1, true, session, today)
        assertTrue(replayState.late)
        val replayGeneration = replayState.generation!!
        val replayAttempt = UUID.randomUUID()
        assertEquals("available", game.reserve(member, 1, replayAttempt, replayGeneration, true, session, today).status)
        assertTrue(game.confirm(member, 1, 0, replayAttempt, true, session, today).late)
        assertNull(game.result(member, 1, session, today))
        assertEquals(0, game.ranking(member, troupe, excluded, true, session, today).ranking!!.score)
        assertTrue(game.result(member, 1, session, later)!!.late)
        val priority = game.latestUnseen(member, session, later)!!
        assertEquals(1, priority.day)
        assertEquals(stories, priority.stories)
    }

    @Test fun `late reservations are fenced by generation and simulation date`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        val lateDay = LocalDate.of(2026, 12, 2)
        val first = game.reconcile(member, 1, true, session, lateDay, true).generation!!
        val second = game.reconcile(member, 1, true, session, lateDay, true).generation!!
        assertEquals("stale", game.reserve(member, 1, UUID.randomUUID(), first, true, session, lateDay).status)
        val attempt = UUID.randomUUID()
        assertEquals("available", game.reserve(member, 1, attempt, second, true, session, lateDay).status)
        assertEquals("closed", game.confirm(member, 1, 0, attempt, true, session, LocalDate.of(2026, 12, 1)).status)
        assertTrue(game.confirm(member, 1, 0, attempt, true, session, lateDay).late)
        assertNull(game.result(member, 1, session, LocalDate.of(2026, 12, 1)))
    }

    @Test fun `closing today restores normal play and rejects stale sessions`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        val recorded = game.confirm(member, 1, 0, reserve(), true, session)
        assertEquals("cleared", game.replay(member, 1, recorded.replayToken!!, session, closeOnly = true).status)
        assertEquals("available", game.reconcile(member, 1, true, session).status)
        game.reset(session)
        assertThrows(ResponseStatusException::class.java) { game.replay(member, 1, recorded.replayToken!!, session, closeOnly = true) }
    }

    @Test fun `closing an operator case clears only own answer and never grants scored replay`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        val attempt = reserve()
        val recorded = game.confirm(member, 1, 0, attempt, true, session)
        val otherGen = game.reconcile(other, 1).generation!!
        val otherAttempt = UUID.randomUUID()
        game.reserve(other, 1, otherAttempt, otherGen)
        game.confirm(other, 1, 0, otherAttempt)
        at("2026-12-02T12:00:00Z")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT 2, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = 2)")
        val nextGen = game.reconcile(member, 2, true, session).generation!!
        val nextAttempt = UUID.randomUUID()
        game.reserve(member, 2, nextAttempt, nextGen, true, session)
        game.confirm(member, 2, 0, nextAttempt, true, session)
        val reveal = game.latestUnseen(member)!!
        assertEquals("priority", game.replay(member, 1, recorded.replayToken!!, session, closeOnly = true).status)
        assertNotNull(game.result(member, 1))
        game.acknowledge(member, 1, UUID.fromString(reveal.answerId), session)
        assertEquals("stale", game.replay(member, 1, UUID.randomUUID(), session, closeOnly = true).status)
        assertEquals("cleared", game.replay(member, 1, recorded.replayToken!!, session, closeOnly = true).status)
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_replays WHERE user_id = ? AND quiz_day = 1", Int::class.java, member))
        assertNull(game.result(member, 1, session))
        assertEquals("recorded", game.state(member, 2, true, session).status)
        assertNotNull(game.result(other, 1, session))
        assertEquals("closed", game.reconcile(member, 1, true, session).status)
        val lateGen = game.reconcile(member, 1, true, session, lateAccess = true).generation!!
        val lateAttempt = UUID.randomUUID()
        game.reserve(member, 1, lateAttempt, lateGen, true, session)
        assertTrue(game.confirm(member, 1, 0, lateAttempt, true, session).late)
        assertEquals(0, game.result(member, 1, session)!!.participationPoints)
    }

    @Test fun `quiz published during its Paris day becomes normally playable until midnight`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 17")
        at("2026-12-17T12:00:00Z")
        assertEquals("missing", game.calendar(member).days!![16].state)
        assertNull(game.quiz(17))
        assertEquals("unavailable", game.state(member, 17).status)
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (17, 'Fictif', 'A', 'B', 'C', 0)")
        at("2026-12-17T22:59:59Z")
        assertEquals("today", game.calendar(member).days!![16].state)
        val generation = game.reconcile(member, 17).generation!!
        val attempt = UUID.randomUUID()
        assertEquals("available", game.reserve(member, 17, attempt, generation).status)
        val recorded = game.confirm(member, 17, 0, attempt)
        assertEquals("recorded", recorded.status)
        assertFalse(recorded.late)
        assertNull(game.result(member, 17))
        assertEquals(0, game.ranking(member, troupe, excluded).ranking!!.score)
        at("2026-12-17T23:00:00Z")
        val result = game.result(member, 17)!!
        assertEquals(10, result.responsePoints)
        assertEquals(1, result.participationPoints)
        assertFalse(result.late)
    }

    @Test fun `quiz published after its Paris day becomes explicit zero point late discovery`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 18")
        at("2026-12-19T12:00:00Z")
        assertEquals("missing", game.calendar(member).days!![17].state)
        assertNull(game.history(member, 18).history)
        assertEquals("unavailable", game.state(member, 18).status)
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (18, 'Fictif', 'A', 'B', 'C', 0)")
        assertEquals("past-unplayed", game.calendar(member).days!![17].state)
        assertNull(game.history(member, 18).history!!.falseChoice)
        assertEquals("closed", game.reconcile(member, 18).status)
        val generation = game.reconcile(member, 18, lateAccess = true).generation!!
        val attempt = UUID.randomUUID()
        assertEquals("available", game.reserve(member, 18, attempt, generation).status)
        assertTrue(game.confirm(member, 18, 0, attempt).late)
        val result = game.result(member, 18)!!
        assertTrue(result.correct)
        assertTrue(result.late)
        assertEquals(0, result.responsePoints + result.participationPoints + result.bonusPoints)
        assertEquals(0, game.ranking(member, troupe, excluded).ranking!!.score)
        assertNull(game.result(other, 18))
        assertEquals(result.answerId, game.history(member, 18).history!!.result!!.answerId)
    }

    @Test fun `zero answer member sees Christmas and final ranking through Paris January 15`() {
        for (instant in listOf("2026-12-25T00:00:00Z", "2027-01-15T22:59:59Z")) {
            at(instant)
            assertEquals("christmas", game.calendar(other).days!![24].state)
            assertEquals(0, game.ranking(other, troupe, excluded).ranking!!.score)
            assertNull(game.latestUnseen(other))
        }
        at("2027-01-15T23:00:00Z")
        assertEquals("christmas", game.calendar(other).days!![24].state)
        assertEquals(0, game.ranking(other, troupe, excluded).ranking!!.score)
        at("2027-07-01T10:00:00Z")
        assertFalse(game.entry(other).autoOpen)
        assertEquals(0, game.ranking(other, troupe, excluded).ranking!!.score)
        assertNotNull(game.history(other, 1).history)
        assertThrows(ResponseStatusException::class.java) { game.reconcile(other, 1, lateAccess = true) }
        assertThrows(ResponseStatusException::class.java) { game.confirm(other, 1, 0, UUID.randomUUID()) }
    }

    @Test fun `offline game reads the prepared catalogue instead of a demo replacement`() {
        `when`(clock.isOfflineDatabase()).thenReturn(true)
        jdbc.update("DELETE FROM advent_member_demo_quizzes WHERE quiz_day = 1")
        jdbc.update("INSERT INTO advent_member_demo_quizzes VALUES (1, 'Ancien fictif', 'X', 'Y', 'Z', 2)")
        val offline = AdventMemberGame(jdbc, clock, testGame, MockEnvironment().apply { setActiveProfiles("offline") })
        assertEquals("Personnage fictif", offline.quiz(1)!!.name)
        assertEquals(listOf("A", "B", "C"), offline.quiz(1)!!.statements)
    }
    @Test fun `ambiguous historical content blocks offline quiz and ranking`() {
        `when`(clock.isOfflineDatabase()).thenReturn(true)
        val offline = AdventMemberGame(jdbc, clock, testGame, MockEnvironment().apply { setActiveProfiles("offline") })
        jdbc.update("INSERT INTO advent_offline_content_conflicts (quiz_day) VALUES (1)")
        try {
            assertEquals(423, assertThrows(ResponseStatusException::class.java) { offline.quiz(1) }.statusCode.value())
            assertEquals(423, assertThrows(ResponseStatusException::class.java) { offline.ranking(member, troupe, excluded) }.statusCode.value())
        } finally { jdbc.update("DELETE FROM advent_offline_content_conflicts WHERE quiz_day = 1") }
    }
    @Test fun `reservation retries are idempotent only for the same account and day`() {
        val generation = game.reconcile(member, 1).generation!!
        val attempt = UUID.randomUUID()
        assertEquals("available", game.reserve(member, 1, attempt, generation).status)
        assertEquals("available", game.reserve(member, 1, attempt, generation).status)
        val otherGeneration = game.reconcile(other, 1).generation!!
        assertEquals("stale", game.reserve(other, 1, attempt, otherGeneration).status)
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT 2, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = 2)")
        at("2026-12-02T12:00:00Z")
        val dayTwoGeneration = game.reconcile(member, 2).generation!!
        assertEquals("stale", game.reserve(member, 2, attempt, dayTwoGeneration).status)
    }
    @Test fun `unseen selection skips ambiguous days without including their scores`() {
        `when`(clock.isOfflineDatabase()).thenReturn(true)
        at("2026-12-03T12:00:00Z")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT 2, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = 2)")
        for (day in 1..2) jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at) VALUES (?, ?, ?, 0, 0, ?, ?)", member, day, UUID.randomUUID(), Timestamp.from(Instant.parse("2026-12-01T12:00:00Z")), Timestamp.from(Instant.parse("2026-12-02T00:00:00Z")))
        jdbc.update("INSERT INTO advent_offline_content_conflicts (quiz_day) VALUES (2)")
        val offline = AdventMemberGame(jdbc, clock, testGame, MockEnvironment().apply { setActiveProfiles("offline") })
        try {
            val result = offline.latestUnseen(member)!!
            assertEquals(1, result.day)
            assertEquals(11, result.totalPoints)
            assertEquals(423, assertThrows(ResponseStatusException::class.java) { offline.ranking(member, troupe, excluded) }.statusCode.value())
            assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ?", Int::class.java, member))
        } finally { jdbc.update("DELETE FROM advent_offline_content_conflicts WHERE quiz_day = 2") }
    }
    @Test fun `pending answer is durable and reveals no points in ranking`() {
        val attempt = reserve()
        assertEquals("recorded", game.confirm(member, 1, 0, attempt).status)
        assertEquals("recorded", game.confirm(member, 1, 1, UUID.randomUUID()).status)
        assertNull(game.result(member, 1))
        assertEquals(0, game.ranking(member, troupe, excluded).ranking!!.score)
        assertEquals(0, game.ranking(other, troupe, excluded).ranking!!.score)
        assertThrows(ResponseStatusException::class.java) { game.quiz(2) }
        at("2026-12-01T23:00:00Z")
        val reveal = game.latestUnseen(member)!!
        assertTrue(reveal.correct)
        assertEquals(11, reveal.responsePoints + reveal.participationPoints + reveal.bonusPoints)
        assertNotNull(game.ranking(member, troupe, excluded).priorityResult)
        game.acknowledge(member, 1, UUID.fromString(reveal.answerId))
        assertEquals(11, game.ranking(member, troupe, excluded).ranking!!.score)
        assertEquals(0, game.ranking(other, troupe, excluded).ranking!!.score)
        assertNull(game.result(other, 1))
    }
    @Test fun `reconciliation invalidates delayed attempt and test reset preserves member answer`() {
        val stale = reserve()
        val next = game.reconcile(member, 1).generation!!
        assertEquals("stale", game.confirm(member, 1, 0, stale).status)
        val valid = UUID.randomUUID()
        assertEquals("available", game.reserve(member, 1, valid, next).status)
        assertEquals("recorded", game.confirm(member, 1, 0, valid).status)
        val session = testGame.session()
        testGame.reset(session)
        assertEquals("recorded", game.state(member, 1).status)
    }
    @Test fun `last answer becomes final at Paris midnight on Christmas`() {
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 24")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (24, 'Fictif', 'A', 'B', 'C', 0)")
        at("2026-12-24T22:59:59Z")
        val attempt = reserve(24)
        assertEquals("recorded", game.confirm(member, 24, 0, attempt).status)
        assertEquals(0, game.ranking(member, troupe, excluded).ranking!!.score)
        at("2026-12-24T23:00:00Z")
        val reveal = game.latestUnseen(member)!!
        game.acknowledge(member, 24, UUID.fromString(reveal.answerId))
        assertEquals(11, game.ranking(member, troupe, excluded).ranking!!.score)
        at("2027-01-15T22:59:59Z")
        assertEquals(11, game.ranking(member, troupe, excluded).ranking!!.score)
    }
    @Test fun `real date access limits and closed past answer`() {
        at("2026-11-30T22:59:59Z")
        assertThrows(ResponseStatusException::class.java) { game.today() }
        at("2026-12-01T23:00:00Z")
        assertEquals("stale", game.confirm(member, 1, 0, UUID.randomUUID()).status)
        at("2027-01-15T22:59:59Z")
        assertEquals("2027-01-15", game.today().toString())
        at("2027-01-15T23:00:00Z")
        assertEquals("2027-01-16", game.today().toString())
    }
    @Test fun `operator simulation stays local while answers and reset remain shared`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        val session = game.session()
        val generation = game.reconcile(member, 1, true, session).generation!!
        val attempt = UUID.randomUUID()
        game.reserve(member, 1, attempt, generation, true, session)
        val recorded = game.confirm(member, 1, 0, attempt, true, session)
        assertNotNull(recorded.replayToken)
        assertEquals(0, game.ranking(other, troupe, excluded).ranking!!.entries.first { it.mine }.score)
        assertEquals(11, game.ranking(member, troupe, excluded, true, session).ranking!!.score)
        assertEquals(0, game.ranking(member, troupe, excluded).ranking!!.score)
        val simulated = LocalDate.of(2026, 12, 2)
        assertEquals("2026-12-02", game.today(session, simulated).toString())
        assertEquals("2026-12-01", game.today().toString())
        val reveal = game.latestUnseen(member, session, simulated)!!
        game.acknowledge(member, 1, UUID.fromString(reveal.answerId), session, simulated)
        assertEquals(Instant.parse("2026-12-01T12:00:00Z"), jdbc.queryForObject("SELECT seen_at FROM advent_member_answers WHERE user_id = ? AND quiz_day = 1", Timestamp::class.java, member)!!.toInstant())
        assertEquals(0, game.ranking(member, troupe, excluded).ranking!!.score)
        assertEquals(11, game.ranking(member, troupe, excluded, true, session, simulated).ranking!!.score)
        at("2026-12-02T12:00:00Z")
        assertEquals(11, game.ranking(member, troupe, excluded).ranking!!.score)
        at("2026-12-01T12:00:00Z")
        assertEquals("available", game.replay(member, 1, recorded.replayToken!!, session, simulated).status)
        assertEquals("2026-12-01", game.today().toString())
        assertEquals("available", game.state(member, 1, true, session, simulated).status)
        jdbc.update("INSERT INTO advent_test_answers (user_id, quiz_day, choice, correct_choice, response_points, participation_points, bonus_points, received_at, reveal_at) VALUES (?, 1, 0, 0, 10, 1, 0, ?, ?)", member, Timestamp.from(Instant.parse("2026-12-01T12:00:00Z")), Timestamp.from(Instant.parse("2026-12-01T23:00:00Z")))
        jdbc.update("INSERT INTO advent_offline_content_conflicts (quiz_day) VALUES (1)")
        game.reset(session)
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM advent_offline_content_conflicts", Int::class.java))
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM advent_test_answers WHERE user_id = ?", Int::class.java, member))
        assertThrows(ResponseStatusException::class.java) { game.today(session) }
        assertEquals("available", game.state(member, 1).status)
    }
    @Test fun `simulated date is not persisted as answer timestamp`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT 2, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = 2)")
        val session = game.session()
        val simulated = LocalDate.of(2026, 12, 2)
        val generation = game.reconcile(member, 2, true, session, simulated).generation!!
        val attempt = UUID.randomUUID()
        game.reserve(member, 2, attempt, generation, true, session, simulated)
        assertEquals("recorded", game.confirm(member, 2, 0, attempt, true, session, simulated).status)
        assertEquals(Instant.parse("2026-12-01T12:00:00Z"), jdbc.queryForObject("SELECT answered_at FROM advent_member_answers WHERE user_id = ? AND quiz_day = 2", Timestamp::class.java, member)!!.toInstant())
        assertEquals("2026-12-01", game.today(session).toString())
    }
    @Test fun `production rejects a simulated date and ignores persisted development clock offset`() {
        `when`(clock.isolatedControlsAllowed()).thenReturn(false)
        jdbc.update("UPDATE advent_member_lock SET test_offset_seconds = 86400 WHERE id = 1")
        try {
            assertEquals("2026-12-01", game.today().toString())
            assertThrows(ResponseStatusException::class.java) { game.today(null, LocalDate.of(2026, 12, 2)) }
        }
        finally { jdbc.update("UPDATE advent_member_lock SET test_offset_seconds = 0 WHERE id = 1") }
    }
    @Test fun `waiting confirmation samples time after the lock`() {
        val attempt = reserve()
        val held = CountDownLatch(1)
        val release = CountDownLatch(1)
        val pool = Executors.newFixedThreadPool(2)
        try {
            val writer = pool.submit {
                TransactionTemplate(txManager).executeWithoutResult {
                    jdbc.queryForObject("SELECT id FROM advent_member_lock WHERE id = 1 FOR UPDATE", Int::class.java)
                    held.countDown(); check(release.await(10, TimeUnit.SECONDS))
                }
            }
            assertTrue(held.await(10, TimeUnit.SECONDS))
            val confirmation = pool.submit(Callable { game.confirm(member, 1, 0, attempt) })
            assertThrows(TimeoutException::class.java) { confirmation.get(100, TimeUnit.MILLISECONDS) }
            at("2026-12-01T23:00:00Z")
            release.countDown(); writer.get(10, TimeUnit.SECONDS)
            assertEquals("closed", confirmation.get(10, TimeUnit.SECONDS).status)
        } finally { release.countDown(); pool.shutdownNow() }
    }
    @Test fun `member read waits for transaction and ignores rollback`() {
        val held = CountDownLatch(1)
        val release = CountDownLatch(1)
        val pool = Executors.newFixedThreadPool(2)
        try {
            val writer = pool.submit {
                TransactionTemplate(txManager).executeWithoutResult { status ->
                    jdbc.queryForObject("SELECT id FROM advent_member_lock WHERE id = 1 FOR UPDATE", Int::class.java)
                    jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at) VALUES (?, 1, ?, 0, 0, ?, ?)", member, UUID.randomUUID(), Timestamp.from(Instant.parse("2026-12-01T12:00:00Z")), Timestamp.from(Instant.parse("2026-12-01T23:00:00Z")))
                    held.countDown(); check(release.await(10, TimeUnit.SECONDS)); status.setRollbackOnly()
                }
            }
            assertTrue(held.await(10, TimeUnit.SECONDS))
            val read = pool.submit(Callable { game.ranking(member, troupe, excluded) })
            assertThrows(TimeoutException::class.java) { read.get(100, TimeUnit.MILLISECONDS) }
            release.countDown(); writer.get(10, TimeUnit.SECONDS)
            assertEquals(0, read.get(10, TimeUnit.SECONDS).ranking!!.score)
        } finally { release.countDown(); pool.shutdownNow() }
    }
    @Test fun `member final ranking keeps shared ranks while the legacy isolated ranking breaks ties`() {
        val received = Instant.parse("2026-12-01T12:00:00Z")
        val revealed = Instant.parse("2026-12-01T23:00:00Z")
        for ((id, delta) in listOf(member to 0L, other to 30L)) {
            val stamp = Timestamp.from(received.plusSeconds(delta))
            jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, seen_at, late) VALUES (?, 1, ?, 0, 0, ?, ?, ?, FALSE)", id, UUID.randomUUID(), stamp, Timestamp.from(revealed), stamp)
            jdbc.update("INSERT INTO advent_test_answers (user_id, quiz_day, choice, correct_choice, response_points, participation_points, bonus_points, received_at, reveal_at) VALUES (?, 1, 0, 0, 10, 1, 0, ?, ?)", id, stamp, Timestamp.from(revealed))
        }
        val late = Timestamp.from(Instant.parse("2026-12-04T12:00:00Z"))
        jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, seen_at, late) VALUES (?, 2, ?, 0, 0, ?, ?, ?, TRUE)", other, UUID.randomUUID(), late, late, late)
        val before = Instant.parse("2026-12-24T22:59:59Z")
        val after = Instant.parse("2026-12-24T23:00:00Z")
        at(before.toString())
        val memberCurrent = game.ranking(member, troupe, excluded)
        val isolatedCurrent = testGame.testRevealableRanking(member, troupe, before, excluded)
        assertFalse(memberCurrent.final!!)
        assertEquals(listOf(2, 2), memberCurrent.ranking!!.entries.map { it.rank })
        assertEquals(listOf(2, 2), isolatedCurrent.entries.map { it.rank })
        assertTrue(isolatedCurrent.entries.all { it.tieReason == null })
        at(after.toString())
        assertFalse(game.ranking(member, troupe, excluded).final!!)
        at("2026-12-25T23:00:00Z")
        val memberFinal = game.ranking(member, troupe, excluded)
        assertTrue(memberFinal.final!!)
        assertEquals(listOf(2, 2), memberFinal.ranking!!.entries.map { it.rank })
        assertEquals(listOf(11, 11), memberFinal.ranking.entries.map { it.score })
        assertTrue(memberFinal.ranking.entries.all { it.tieReason == null })
        val isolatedFinal = testGame.testRevealableRanking(member, troupe, after, excluded)
        assertEquals(listOf(1, 2), isolatedFinal.entries.map { it.rank })
        assertTrue(isolatedFinal.entries.first().mine)
        assertEquals(AdventTieReason.ATTAINMENT, isolatedFinal.entries.first().tieReason)
    }
    @Test fun `Christmas matching stays private until Paris midnight and shares totals across the final board`() {
        val session = game.session()
        val onTime = Timestamp.from(Instant.parse("2026-12-24T12:00:00Z"))
        val open = Timestamp.from(Instant.parse("2026-12-24T23:00:00Z"))
        val dailyAnswer = UUID.randomUUID()
        val zero = UUID.randomUUID()
        val guest = UUID.randomUUID()
        jdbc.update("INSERT INTO users (id, google_sub, slug, created_at, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
            guest, "advent-$guest", "advent-$guest")
        jdbc.update("""INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at)
            VALUES (?, ?, ?, 'ACTIVE', 'EXTERNE', 'Invité fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""", UUID.randomUUID(), troupe, guest)
        jdbc.update("INSERT INTO users (id, google_sub, slug, created_at, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
            zero, "advent-$zero", "advent-$zero")
        jdbc.update("""INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at)
            VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif zéro', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""", UUID.randomUUID(), troupe, zero)
        jdbc.update("""INSERT INTO advent_quizzes
            (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice)
            SELECT 24, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = 24)""")
        jdbc.update("""INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at)
            VALUES (?, 24, ?, 0, 0, ?, ?)""", member, dailyAnswer, onTime, open)
        val pairs = List(8) { ChristmasPair(UUID.randomUUID(), UUID.randomUUID()) }
        fun insert(index: Int) {
            val pair = pairs[index]
            jdbc.update("""INSERT INTO advent_christmas_matching_entries
                (anecdote_id, portrait_id, title, portrait_name, portrait_ref) VALUES (?, ?, ?, ?, ?)""",
                pair.anecdoteId, pair.portraitId, "Anecdote $index", "Portrait $index", "portrait-$index.png")
        }
        try {
            repeat(7, ::insert)
            at("2026-12-24T22:59:59Z")
            assertEquals(404, assertThrows(ResponseStatusException::class.java) {
                game.christmasMatching(member, session, null, false)
            }.statusCode.value())
            at("2026-12-24T23:00:00Z")
            assertEquals("summary", game.christmasMatching(other, session, null, false).status)
            insert(7)
            jdbc.update("UPDATE advent_christmas_matching_entries SET story = ? WHERE anecdote_id = ?", "Récit fictif", pairs.first().anecdoteId)
            at("2026-12-24T22:59:59Z")
            val early = game.christmasMatching(other, session, null, true)
            assertEquals("play", early.status)
            assertNull(early.result)
            assertEquals("portrait-0.png", game.christmasMatchingPortrait(other, session, null, pairs.first().portraitId, preview = true))
            repeat(2) {
                val trial = game.confirmChristmasMatching(other, session, null, pairs, preview = true)
                assertEquals("result", trial.status)
                assertEquals(25, trial.result!!.points)
            }
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM advent_christmas_matching_submissions WHERE user_id = ?", Int::class.java, other))
            assertEquals("play", game.christmasMatching(other, session, null, true).status)
            at("2026-12-24T23:00:00Z")
            val priority = game.confirmChristmasMatching(member, session, null, pairs)
            assertEquals(dailyAnswer.toString(), priority.priorityResult?.answerId)
            game.acknowledge(member, 24, dailyAnswer, session)
            val quiz = game.christmasMatching(member, session, null, false)
            assertEquals("play", quiz.status)
            assertEquals(pairs.map { it.anecdoteId }.toSet(), quiz.anecdotes!!.map { it.id }.toSet())
            assertEquals(pairs.map { it.portraitId }.toSet(), quiz.portraits!!.map { it.id }.toSet())
            assertNull(quiz.result)
            assertTrue(quiz.anecdotes!!.all { it.story == null })
            assertEquals(listOf(0, 2, 4, 6, 9, 12, 16, 20, 25), quiz.pointsByCorrectCount)
            assertEquals("portrait-0.png", game.christmasMatchingPortrait(member, session, null, pairs.first().portraitId))
            assertNull(game.christmasMatchingPortrait(member, session, null, UUID.randomUUID()))
            val duplicate = pairs.dropLast(1) + pairs.first()
            val unknown = pairs.dropLast(1) + pairs.last().copy(portraitId = UUID.randomUUID())
            for (invalid in listOf(pairs.take(7), duplicate, unknown, pairs.dropLast(1) + null)) {
                assertEquals(400, assertThrows(ResponseStatusException::class.java) {
                    game.confirmChristmasMatching(member, session, null, invalid)
                }.statusCode.value())
            }
            fun rotated(fixed: Int): List<ChristmasPair> =
                pairs.mapIndexed { i, pair -> if (i < fixed) pair else pair.copy(portraitId = pairs[fixed + (i - fixed + 1) % (pairs.size - fixed)].portraitId) }

            val trial = game.confirmChristmasMatching(other, session, null, rotated(6), preview = true)
            assertEquals(6, trial.result!!.correctCount)
            assertEquals(16, trial.result.points)

            val executor = Executors.newFixedThreadPool(2)
            try {
                val start = CountDownLatch(1)
                val confirms = List(2) {
                    executor.submit(Callable { start.await(); game.confirmChristmasMatching(member, session, null, pairs) })
                }
                start.countDown()
                confirms.forEach { assertEquals("waiting", it.get(5, TimeUnit.SECONDS).status) }
            } finally { executor.shutdownNow() }
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM advent_christmas_matching_submissions WHERE user_id = ?", Int::class.java, member))
            assertEquals("waiting", game.confirmChristmasMatching(member, session, null, rotated(0)).status)
            assertEquals("waiting", game.confirmChristmasMatching(other, session, null, rotated(1)).status)
            assertEquals("waiting", game.confirmChristmasMatching(zero, session, null, rotated(0)).status)
            assertEquals("waiting", game.confirmChristmasMatching(guest, session, null, pairs).status)
            assertEquals("waiting", game.confirmChristmasMatching(excluded.first(), session, null, pairs).status)
            jdbc.update("UPDATE advent_christmas_matching_entries SET title = 'Version modifiée' WHERE anecdote_id = ?", pairs.first().anecdoteId)
            at("2026-12-25T22:59:59Z")
            assertEquals(404, assertThrows(ResponseStatusException::class.java) {
                game.finalAwards(member, troupe, excluded, session, null, false)
            }.statusCode.value())
            val waiting = game.christmasMatching(member, session, null, false)
            assertNull(waiting.result)
            assertNull(waiting.pointsByCorrectCount)
            assertNull(game.christmasMatchingPortrait(member, session, null, pairs.first().portraitId))
            val provisional = game.ranking(member, troupe, excluded, operator = true)
            assertEquals(false, provisional.final)
            assertEquals(11, provisional.ranking!!.score)
            assertFalse(provisional.ranking.entries.any { 25 in it.pointsByDay })
            at("2026-12-25T23:00:00Z")
            assertEquals(8, game.christmasMatching(guest, session, null, false).result!!.correctCount)
            assertEquals(404, assertThrows(ResponseStatusException::class.java) {
                game.finalAwards(member, troupe, excluded, session, null, false)
            }.statusCode.value())
            val filmId = UUID.randomUUID()
            val bytes = "0000ftypisom".toByteArray()
            game.uploadFilm(session, filmId, 0, bytes.size, bytes)
            assertThrows(ResponseStatusException::class.java) { game.filmAccess(member, filmId, false) }
            assertThrows(ResponseStatusException::class.java) { game.publishAwards(session, true, filmId) }
            game.previewedFilm(session, filmId)
            game.publishAwards(session, true, filmId)
            assertEquals(filmId, game.filmAccess(member, filmId, false).id)
            val awards = game.finalAwards(member, troupe, excluded, session, null, false)
            game.publishAwards(session, false)
            assertThrows(ResponseStatusException::class.java) { game.filmAccess(member, filmId, false) }
            assertEquals(404, assertThrows(ResponseStatusException::class.java) {
                game.finalAwardPortrait(member, 1, session, null)
            }.statusCode.value())
            val finalBoard = game.ranking(member, troupe, excluded).ranking!!
            assertEquals(finalBoard.entries.filter { it.rank <= 3 && it.score > 0 }.map { it.name },
                awards.podium.map { it.name })
            val guestBoard = game.ranking(guest, troupe, excluded, guest = true).ranking!!
            assertNull(guestBoard.score)
            assertNull(guestBoard.rank)
            assertEquals(listOf(36, 2, 0), guestBoard.entries.map { it.score })
            assertNull(game.racePortrait(troupe, guest, excluded))
            val results = listOf(Triple(member, 8, 25), Triple(other, 1, 2), Triple(zero, 0, 0), Triple(excluded.first(), 8, 25))
            for ((player, matches, points) in results) {
                val view = game.christmasMatching(player, session, null, false)
                assertEquals("result", view.status)
                assertEquals(points, view.result!!.points)
                assertEquals(matches, view.result.correctCount)
                assertEquals(pairs.toSet(), view.result.solution.toSet())
                assertEquals("Anecdote 0", view.anecdotes!!.single { it.id == pairs.first().anecdoteId }.title)
                assertEquals("Récit fictif", view.anecdotes.single { it.id == pairs.first().anecdoteId }.story)
                val final = game.ranking(player, troupe, excluded)
                assertEquals(true, final.final)
                assertEquals(points + if (player == member) 11 else 0, final.ranking!!.score)
                assertEquals(3, final.ranking.entries.size)
                final.ranking.entries.firstOrNull { it.mine }?.let {
                    assertEquals(points, it.pointsByDay[25])
                    val last = it.pointTimeline!!.last()
                    assertEquals(matches, last.christmasMatches)
                    assertEquals(final.ranking.score, last.cumulativePoints)
                }
            }
            assertEquals("summary", game.christmasMatching(excluded.last(), session, null, false).status)
            assertEquals("portrait-0.png", game.christmasMatchingPortrait(member, session, null, pairs.first().portraitId))
            assertNull(game.christmasMatchingPortrait(excluded.last(), session, null, pairs.first().portraitId))
            assertEquals(404, assertThrows(ResponseStatusException::class.java) {
                game.confirmChristmasMatching(excluded.last(), session, null, pairs)
            }.statusCode.value())
        } finally {
            jdbc.update("DELETE FROM advent_christmas_matching_submissions WHERE session_id = ?", session)
            jdbc.update("DELETE FROM advent_christmas_matching_entries")
        }
    }

    @Test fun `Christmas matching shares equal final totals without changing daily counters`() {
        val first = RankingMember(member, "Alice")
        val second = RankingMember(other, "Basile")
        val now = Instant.parse("2026-12-25T23:00:00Z")
        val daily = RankingAnswer(member, 1, false, now)
        val otherDays = (1..3).map { RankingAnswer(other, it, false, now) }
        val board = AdventRankingCalculator.calculate(member, listOf(first, second), listOf(daily) + otherDays,
            now, emptySet(), christmasMatches = mapOf(member to ChristmasScore(1, 7), other to ChristmasScore(0, 7)))
        assertEquals(listOf(3, 3), board.entries.map { it.score })
        assertEquals(listOf(2, 2), board.entries.map { it.rank })
        assertTrue(board.entries.all { it.tieReason == null })
        assertEquals(listOf(2, 0), board.entries.map { it.pointTimeline!!.last().responsePoints })
        assertTrue(board.entries.all { it.pointTimeline!!.last().participationPoints == 0 })
    }

    @Test fun `isolated rankings retain recorded unrevealed scores even at Christmas`() {
        val answered = Timestamp.from(Instant.parse("2026-12-01T12:00:00Z"))
        // Artificial future reveal exercises the exception independently of the ordinary 1-24 calendar.
        val reveal = Timestamp.from(Instant.parse("2027-01-01T00:00:00Z"))
        jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, seen_at, late) VALUES (?, 1, ?, 0, 0, ?, ?, NULL, FALSE)", member, UUID.randomUUID(), answered, reveal)
        jdbc.update("INSERT INTO advent_test_answers (user_id, quiz_day, choice, correct_choice, response_points, participation_points, bonus_points, received_at, reveal_at) VALUES (?, 1, 0, 0, 10, 1, 0, ?, ?)", member, answered, reveal)
        for (instant in listOf("2026-12-24T22:59:59Z", "2026-12-24T23:00:00Z", "2026-12-25T23:00:00Z").map(Instant::parse)) {
            at(instant.toString())
            assertEquals(0, game.ranking(other, troupe, excluded).ranking!!.entries.first { it.name == jdbc.queryForObject("SELECT display_name FROM troupe_memberships WHERE troupe_id = ? AND user_id = ?", String::class.java, troupe, member) }.score)
            assertEquals(11, game.ranking(other, troupe, excluded, operator = true).ranking!!.entries.first { it.score == 11 }.score)
            jdbc.update("UPDATE advent_test_clock SET offset_seconds = 0, observed_at = NULL WHERE id = 1")
            assertEquals(11, testGame.testRanking(other, troupe, instant, excluded).entries.first { it.score == 11 }.score)
            assertTrue(testGame.testRevealableRanking(other, troupe, instant, excluded).entries.all { it.score == 0 })
        }
    }
}
