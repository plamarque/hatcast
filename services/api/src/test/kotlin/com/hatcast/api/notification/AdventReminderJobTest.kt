package com.hatcast.api.notification

import com.hatcast.api.advent.AdventMemberClock
import com.hatcast.api.advent.AdventMemberGame
import com.hatcast.api.advent.AdventRealClock
import com.hatcast.api.advent.AdventTestAnswers
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.TroupeMembershipService
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.mockito.kotlin.*
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DataSourceTransactionManager
import org.springframework.jdbc.datasource.DriverManagerDataSource
import org.springframework.mock.env.MockEnvironment
import org.springframework.transaction.support.TransactionTemplate
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID

class AdventReminderJobTest {
    @Test
    fun `personal invitations respect Paris campaign bounds ownership and eligibility at dispatch`() {
        val ds = DriverManagerDataSource("jdbc:h2:mem:${UUID.randomUUID()};MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "")
        val jdbc = JdbcTemplate(ds)
        listOf(
            "CREATE TABLE advent_member_lock (id INTEGER PRIMARY KEY, test_session_id UUID)",
            "INSERT INTO advent_member_lock VALUES (1, RANDOM_UUID())",
            "CREATE TABLE advent_reminder_preferences (user_id UUID PRIMARY KEY, enabled BOOLEAN)",
            "CREATE TABLE advent_reminder_devices (user_id UUID)",
            "CREATE TABLE advent_quizzes (quiz_day INTEGER PRIMARY KEY, display_name TEXT, portrait_ref TEXT, statement_0 TEXT, statement_1 TEXT, statement_2 TEXT, false_choice INTEGER, explanation TEXT)",
            "CREATE TABLE users (id UUID PRIMARY KEY)",
        ).forEach(jdbc::execute)
        jdbc.execute(javaClass.getResource("/db/migration/V130__advent_personal_films.sql")!!.readText())
        jdbc.execute(javaClass.getResource("/db/migration/V131__advent_module.sql")!!.readText())
        val troupe = UUID.randomUUID()
        val users = (1..8).associateWith { UUID.randomUUID() }
        val eligible = users.getValue(1)
        val lastDay = users.getValue(2)
        val revoked = users.getValue(3)
        val disabled = users.getValue(4)
        val noDevice = users.getValue(5)
        val unmapped = users.getValue(6)
        val missing = users.getValue(7)
        val guest = users.getValue(8)
        val memberships = mock<TroupeMembershipService>()
        val firstSlot = Instant.parse("2026-12-28T08:00:00Z")
        val lastSlot = Instant.parse("2027-01-05T18:00:00Z")
        for ((day, user) in users) {
            jdbc.update("INSERT INTO users VALUES (?)", user)
            jdbc.update("INSERT INTO advent_quizzes VALUES (?, 'Lutin', ?, 'A', 'B', 'C', 0, NULL)", day, "elf-$day.png")
            jdbc.update("INSERT INTO advent_reminder_preferences VALUES (?, ?)", user, user != disabled)
            if (user != noDevice) jdbc.update("INSERT INTO advent_reminder_devices VALUES (?)", user)
            jdbc.update("""INSERT INTO advent_personal_films (user_id, quiz_day, bonus, display_name, publish_at, content)
                VALUES (?, ?, FALSE, ?, ?, ?)""", user, day, "Lutin $day",
                Timestamp.from(if (user == lastDay) lastSlot else firstSlot), "0000ftypisom".toByteArray())
            if (user != missing) whenever(memberships.adventParticipationRole(user, troupe)).thenReturn(TroupeBaselineRole.MEMBER)
        }
        whenever(memberships.adventParticipationRole(revoked, troupe)).thenReturn(TroupeBaselineRole.MEMBER, TroupeBaselineRole.EXTERNE)
        whenever(memberships.adventParticipationRole(guest, troupe)).thenReturn(TroupeBaselineRole.EXTERNE)
        val real = mock<AdventRealClock>()
        val clock = mock<AdventMemberClock>()
        whenever(clock.instant()).thenAnswer { real.instant() }
        val sender = mock<WebPushNotificationSender>()
        val env = MockEnvironment().withProperty("hatcast.advent.troupe-id", troupe.toString())
            .withProperty("hatcast.advent.race-portraits", users.filterValues { it != unmapped }
                .entries.joinToString(",") { (day, user) -> "$user=elf-$day.png" })
        val quizzes = AdventTestAnswers(jdbc)
        val job = AdventReminderJob(jdbc, quizzes, env, TransactionTemplate(DataSourceTransactionManager(ds)),
            sender, real, memberships, AdventMemberGame(jdbc, clock, quizzes, env))
        fun runAt(time: Instant, profile: String = "prod") {
            env.setActiveProfiles(profile)
            whenever(real.instant()).thenReturn(time)
            job.inviteToPersonalFilm()
        }
        runAt(firstSlot.minusSeconds(1))
        for (profile in listOf("dev", "test", "offline", "cloud")) runAt(firstSlot, profile)
        verifyNoInteractions(sender)
        runAt(firstSlot)
        runAt(firstSlot.plusSeconds(300))
        verify(sender).sendAdventPush(eq(eligible), argThat {
            url == "/avent?film=perso" && kind == "advent" && body.contains("Lutin 1")
        })
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM advent_personal_films WHERE attempted_at IS NOT NULL", Int::class.java))
        runAt(lastSlot)
        verify(sender).sendAdventPush(eq(lastDay), any())
        jdbc.update("UPDATE advent_reminder_preferences SET enabled = TRUE WHERE user_id = ?", disabled)
        runAt(Instant.parse("2027-01-05T23:00:00Z"))
        verifyNoMoreInteractions(sender)
    }

    @Test
    fun `production dispatches only eligible members once and development never dispatches`() {
        val ds = DriverManagerDataSource("jdbc:h2:mem:${UUID.randomUUID()};DB_CLOSE_DELAY=-1", "sa", "")
        val jdbc = JdbcTemplate(ds)
        listOf(
            "CREATE TABLE advent_member_lock (id INTEGER PRIMARY KEY)", "INSERT INTO advent_member_lock VALUES (1)",
            "CREATE TABLE advent_quizzes (quiz_day INTEGER PRIMARY KEY, display_name TEXT, portrait_ref TEXT, statement_0 TEXT, statement_1 TEXT, statement_2 TEXT, false_choice INTEGER, explanation TEXT)",
            "INSERT INTO advent_quizzes VALUES (1, 'Fictif', NULL, 'A', 'B', 'C', 0, NULL), (2, 'Fictif', NULL, 'A', 'B', 'C', 0, NULL)",
            "CREATE TABLE troupe_memberships (troupe_id UUID, user_id UUID, status TEXT, baseline_role TEXT)",
            "CREATE TABLE advent_reminder_preferences (user_id UUID PRIMARY KEY, enabled BOOLEAN)",
            "CREATE TABLE advent_reminder_devices (user_id UUID)",
            "CREATE TABLE advent_member_answers (user_id UUID, quiz_day INTEGER)",
            "CREATE TABLE advent_reminder_attempts (quiz_day INTEGER, user_id UUID, attempted_at TIMESTAMP WITH TIME ZONE, PRIMARY KEY (quiz_day, user_id))",
        ).forEach(jdbc::execute)
        val troupe = UUID.randomUUID()
        val eligible = UUID.randomUUID()
        val answered = UUID.randomUUID()
        val guest = UUID.randomUUID()
        val revoked = UUID.randomUUID()
        val revokedAfterReservation = UUID.randomUUID()
        val disabledAfterReservation = UUID.randomUUID()
        val disabled = UUID.randomUUID()
        val memberships = mock<TroupeMembershipService>()
        whenever(memberships.adventParticipationRole(guest, troupe)).thenReturn(TroupeBaselineRole.EXTERNE)
        whenever(memberships.adventParticipationRole(disabled, troupe)).thenReturn(TroupeBaselineRole.EXTERNE)
        whenever(memberships.adventParticipationRole(revokedAfterReservation, troupe))
            .thenReturn(TroupeBaselineRole.EXTERNE, null)
        whenever(memberships.adventParticipationRole(disabledAfterReservation, troupe)).thenAnswer {
            jdbc.update("UPDATE advent_reminder_preferences SET enabled = FALSE WHERE user_id = ?", disabledAfterReservation)
            TroupeBaselineRole.EXTERNE
        }
        val guests = listOf(guest, revoked, disabled, revokedAfterReservation, disabledAfterReservation)
        for (user in guests + listOf(eligible, answered)) {
            jdbc.update("INSERT INTO troupe_memberships VALUES (?, ?, 'ACTIVE', ?)", troupe, user,
                if (user in guests) "EXTERNE" else "MEMBER")
            jdbc.update("INSERT INTO advent_reminder_preferences VALUES (?, TRUE)", user)
            jdbc.update("INSERT INTO advent_reminder_devices VALUES (?)", user)
        }
        jdbc.update("UPDATE advent_reminder_preferences SET enabled = FALSE WHERE user_id = ?", disabled)
        jdbc.update("INSERT INTO advent_member_answers VALUES (?, 1)", answered)
        val sender = mock<WebPushNotificationSender>()
        val clock = mock<AdventRealClock>()
        whenever(clock.instant()).thenReturn(Instant.parse("2026-12-01T09:00:00Z"))
        val tx = TransactionTemplate(DataSourceTransactionManager(ds))
        fun job(profile: String) = AdventReminderJob(jdbc, AdventTestAnswers(jdbc), MockEnvironment().withProperty("hatcast.advent.troupe-id", troupe.toString()).apply { setActiveProfiles(profile) }, tx, sender, clock, memberships, mock<AdventMemberGame>().also { whenever(it.moduleEnabled()).thenReturn(true) })

        job("dev").run()
        job("test").run()
        verifyNoInteractions(sender)
        val production = job("prod")
        production.run()
        production.run()
        val payload = argumentCaptor<NotificationPayload>()
        verify(sender, times(1)).sendAdventPush(eq(eligible), payload.capture())
        org.junit.jupiter.api.Assertions.assertEquals("/avent?jour=1&source=advent_reminder", payload.firstValue.url)
        org.junit.jupiter.api.Assertions.assertEquals("advent", payload.firstValue.kind)
        verify(sender, times(1)).sendAdventPush(eq(guest), any())
        for (user in listOf(revokedAfterReservation, disabledAfterReservation)) {
            org.junit.jupiter.api.Assertions.assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM advent_reminder_attempts WHERE user_id = ? AND quiz_day = 1", Int::class.java, user,
            ))
        }
        for (user in listOf(answered, revoked, disabled, revokedAfterReservation, disabledAfterReservation)) {
            verify(sender, never()).sendAdventPush(eq(user), any())
        }
        whenever(memberships.adventParticipationRole(guest, troupe)).thenReturn(null)
        whenever(clock.instant()).thenReturn(Instant.parse("2026-12-02T09:00:00Z"))
        production.run()
        verify(sender, times(1)).sendAdventPush(eq(guest), any())
    }
}
