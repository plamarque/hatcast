package com.hatcast.api.advent

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DataSourceTransactionManager
import org.springframework.jdbc.datasource.DriverManagerDataSource
import org.springframework.jdbc.datasource.init.ScriptUtils
import org.springframework.core.io.ClassPathResource
import org.springframework.mock.env.MockEnvironment
import org.springframework.transaction.support.TransactionTemplate
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

@EnabledIfEnvironmentVariable(named = "ADVENT_TEST_POSTGRES_URL", matches = ".+")
class AdventMemberPostgresTest {
    @Test fun `bonus migration preserves daily rows and serializes midnight confirmation`() {
        val url = System.getenv("ADVENT_TEST_POSTGRES_URL")
        require(url.startsWith("jdbc:postgresql://127.0.0.1:"))
        val username = System.getenv("ADVENT_TEST_POSTGRES_USER"); val password = System.getenv("ADVENT_TEST_POSTGRES_PASSWORD")
        val root = JdbcTemplate(DriverManagerDataSource(url, username, password))
        val schema = "advent_bonus_" + UUID.randomUUID().toString().replace("-", "")
        root.execute("CREATE SCHEMA $schema")
        try {
            val ds = DriverManagerDataSource(url + (if (url.contains('?')) "&" else "?") + "currentSchema=$schema", username, password)
            val jdbc = JdbcTemplate(ds)
            listOf(
                "CREATE TABLE users (id UUID PRIMARY KEY)",
                "CREATE TABLE advent_member_lock (id INTEGER PRIMARY KEY, test_session_id UUID)", "INSERT INTO advent_member_lock VALUES (1, NULL)",
                "CREATE TABLE advent_member_answers (user_id UUID, quiz_day INTEGER, answer_id UUID, choice INTEGER, correct_choice INTEGER, answered_at TIMESTAMPTZ, reveal_at TIMESTAMPTZ, seen_at TIMESTAMPTZ, late BOOLEAN NOT NULL DEFAULT FALSE)",
                "CREATE TABLE advent_quizzes (quiz_day INTEGER, display_name TEXT, portrait_ref TEXT, statement_0 TEXT, statement_1 TEXT, statement_2 TEXT, false_choice INTEGER, explanation TEXT, story_0 TEXT, story_1 TEXT, story_2 TEXT)",
                "INSERT INTO advent_quizzes VALUES (1, 'Daily', NULL, 'A', 'B', 'C', 0, NULL, NULL, NULL, NULL)"
            ).forEach(jdbc::execute)
            val user = UUID.randomUUID(); jdbc.update("INSERT INTO users VALUES (?)", user)
            val dailyId = UUID.randomUUID()
            jdbc.update("INSERT INTO advent_member_answers VALUES (?, 1, ?, 0, 0, ?, ?, NULL, FALSE)", user, dailyId, Timestamp.from(Instant.parse("2026-12-01T12:00:00Z")), Timestamp.from(Instant.parse("2026-12-01T23:00:00Z")))
            ds.connection.use { ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V87__advent_bonus_quizzes.sql")) }
            assertEquals(dailyId, jdbc.queryForObject("SELECT answer_id FROM advent_member_answers", UUID::class.java))
            jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (1, 'bonus', 'Bonus', 'A', 'B', 'C', 0)")
            assertThrows(org.springframework.dao.DataIntegrityViolationException::class.java) { jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (1, 'other', 'Bonus', 'A', 'B', 'C', 0)") }
            val clock = mock(AdventMemberClock::class.java)
            val instant = java.util.concurrent.atomic.AtomicReference(Instant.parse("2026-12-01T22:59:59Z"))
            `when`(clock.instant()).thenAnswer { instant.get() }
            val game = AdventMemberGame(jdbc, clock, AdventTestAnswers(jdbc), MockEnvironment())
            val tx = TransactionTemplate(DataSourceTransactionManager(ds))
            val generation = tx.execute { game.reconcile(user, 1, bonus = true).generation!! }!!
            val attempt = UUID.randomUUID()
            tx.executeWithoutResult { game.reserve(user, 1, attempt, generation, bonus = true) }
            val pool=Executors.newFixedThreadPool(2);val held=CountDownLatch(1);val release=CountDownLatch(1)
            try {
                val writer=pool.submit { tx.executeWithoutResult { jdbc.queryForObject("SELECT id FROM advent_member_lock WHERE id=1 FOR UPDATE", Int::class.java); held.countDown(); check(release.await(10, TimeUnit.SECONDS)) } }
                assertTrue(held.await(10, TimeUnit.SECONDS))
                val confirmation=pool.submit(Callable { tx.execute { game.confirm(user, 1, 0, attempt, bonus = true) }!! })
                assertThrows(TimeoutException::class.java) { confirmation.get(100, TimeUnit.MILLISECONDS) }
                instant.set(Instant.parse("2026-12-01T23:00:00Z"));release.countDown();writer.get(10, TimeUnit.SECONDS)
                assertEquals("closed", confirmation.get(10, TimeUnit.SECONDS).status)
                assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM advent_bonus_answers", Int::class.java))
                assertEquals(dailyId, jdbc.queryForObject("SELECT answer_id FROM advent_member_answers", UUID::class.java))
                instant.set(Instant.parse("2026-12-01T12:00:00Z"))
                val resumed=tx.execute { game.reconcile(user, 1, bonus = true).generation!! }!!
                val retryAttempt=UUID.randomUUID();tx.executeWithoutResult { game.reserve(user, 1, retryAttempt, resumed, bonus = true) }
                val first=pool.submit(Callable { tx.execute { game.confirm(user, 1, 0, retryAttempt, bonus = true) }!! })
                val second=pool.submit(Callable { tx.execute { game.confirm(user, 1, 0, retryAttempt, bonus = true) }!! })
                assertEquals("recorded",first.get(10, TimeUnit.SECONDS).status);assertEquals("recorded",second.get(10, TimeUnit.SECONDS).status)
                assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM advent_bonus_answers", Int::class.java))
            } finally { release.countDown();pool.shutdownNow() }
        } finally { root.execute("DROP SCHEMA $schema CASCADE") }
    }
    @Test fun `preview reads only its owners future result on PostgreSQL`() {
        val url = System.getenv("ADVENT_TEST_POSTGRES_URL")
        require(url.startsWith("jdbc:postgresql://127.0.0.1:"))
        val root = JdbcTemplate(DriverManagerDataSource(url, System.getenv("ADVENT_TEST_POSTGRES_USER"), System.getenv("ADVENT_TEST_POSTGRES_PASSWORD")))
        val schema = "advent_preview_" + UUID.randomUUID().toString().replace("-", "")
        root.execute("CREATE SCHEMA $schema")
        try {
            val ds = DriverManagerDataSource(url + (if (url.contains('?')) "&" else "?") + "currentSchema=$schema", System.getenv("ADVENT_TEST_POSTGRES_USER"), System.getenv("ADVENT_TEST_POSTGRES_PASSWORD"))
            val jdbc = JdbcTemplate(ds)
            listOf(
                "CREATE TABLE advent_member_lock (id INTEGER PRIMARY KEY, test_session_id UUID)", "INSERT INTO advent_member_lock VALUES (1, NULL)",
                "CREATE TABLE advent_member_answers (user_id UUID, quiz_day INTEGER, answer_id UUID, choice INTEGER, correct_choice INTEGER, answered_at TIMESTAMPTZ, reveal_at TIMESTAMPTZ, seen_at TIMESTAMPTZ, late BOOLEAN NOT NULL DEFAULT FALSE)",
                "CREATE TABLE advent_member_attempts (id UUID PRIMARY KEY, user_id UUID, quiz_day INTEGER, late BOOLEAN NOT NULL DEFAULT FALSE, cancelled BOOLEAN NOT NULL DEFAULT FALSE)",
                "CREATE TABLE advent_member_generations (user_id UUID, quiz_day INTEGER, generation UUID, late BOOLEAN NOT NULL DEFAULT FALSE)",
                "CREATE TABLE advent_member_replays (user_id UUID, quiz_day INTEGER, late BOOLEAN NOT NULL DEFAULT FALSE)",
                "CREATE TABLE advent_quizzes (quiz_day INTEGER, display_name TEXT, portrait_ref TEXT, statement_0 TEXT, statement_1 TEXT, statement_2 TEXT, false_choice INTEGER, explanation TEXT, story_0 TEXT, story_1 TEXT, story_2 TEXT)",
                "INSERT INTO advent_quizzes (quiz_day,display_name,portrait_ref,statement_0,statement_1,statement_2,false_choice,explanation) VALUES (23, 'Fictif', NULL, 'A', 'B', 'C', 1, 'Explication fictive')"
            ).forEach(jdbc::execute)
            jdbc.execute("CREATE TABLE users (id UUID PRIMARY KEY)")
            ds.connection.use {
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V87__advent_bonus_quizzes.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V98__advent_bonus_gift_awards.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V99__advent_christmas_matching.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V105__advent_score_compensations.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V122__advent_awards_publication.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V123__advent_awards_film.sql"))
            }
            val owner = UUID.randomUUID(); val other = UUID.randomUUID()
            jdbc.update("INSERT INTO advent_member_answers VALUES (?, 23, ?, 1, 1, ?, ?, ?, FALSE)", owner, UUID.randomUUID(), Timestamp.from(Instant.parse("2026-11-30T12:00:00Z")), Timestamp.from(Instant.parse("2026-12-23T23:00:00Z")), Timestamp.from(Instant.parse("2026-11-30T12:00:00Z")))
            val clock = mock(AdventMemberClock::class.java)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-11-30T22:59:59Z"))
            val game = AdventMemberGame(jdbc, clock, AdventTestAnswers(jdbc), MockEnvironment())
            val tx = TransactionTemplate(DataSourceTransactionManager(ds))
            tx.executeWithoutResult {
                assertEquals("Explication fictive", game.result(owner, 23, preview = true)!!.explanation)
                assertNull(game.result(other, 23, preview = true))
                assertThrows(org.springframework.web.server.ResponseStatusException::class.java) { game.result(owner, 23) }
                assertEquals("correct", game.calendar(owner, preview = true).days!!.single { it.day == 23 }.outcome)
                val generation = game.reconcile(other, 23, preview = true).generation!!
                val attempt = UUID.randomUUID()
                assertEquals("available", game.reserve(other, 23, attempt, generation, preview = true).status)
                assertEquals("recorded", game.confirm(other, 23, 1, attempt, preview = true).status)
                val result = game.result(other, 23, preview = true)!!
                assertEquals("Explication fictive", result.explanation)
                game.acknowledge(other, 23, UUID.fromString(result.answerId), preview = true)
                assertNull(game.latestUnseen(other, preview = true))
                val session = game.session()
                val ownerToken = game.state(owner, 23, preview = true).replayToken!!
                assertEquals("recorded", game.replay(other, 23, ownerToken, session, preview = true).status)
                assertEquals("available", game.replay(owner, 23, ownerToken, session, preview = true).status)
                assertNotNull(game.result(other, 23, preview = true))
                jdbc.update("UPDATE advent_quizzes SET display_name = ?, portrait_ref = ?, statement_0 = ?, explanation = ? WHERE quiz_day = 23", "Lutin modifié", "portrait-modifie.png", "Nouvelle anecdote", "Nouvelle explication")
                val updatedQuiz = game.quiz(23, preview = true)!!
                assertEquals("Lutin modifié", updatedQuiz.name)
                assertEquals("portrait-modifie.png", updatedQuiz.portraitRef)
                assertEquals("Nouvelle anecdote", updatedQuiz.statements[0])
                val replayGeneration = game.reconcile(owner, 23, preview = true).generation!!
                val replayAttempt = UUID.randomUUID()
                game.reserve(owner, 23, replayAttempt, replayGeneration, preview = true)
                assertEquals("recorded", game.confirm(owner, 23, 0, replayAttempt, preview = true).status)
                assertFalse(game.result(owner, 23, preview = true)!!.correct)
                assertEquals("Nouvelle explication", game.result(owner, 23, preview = true)!!.explanation)
                assertEquals("available", game.replay(owner, 23, game.state(owner, 23, preview = true).replayToken!!, session, preview = true).status)
            }
        } finally { root.execute("DROP SCHEMA $schema CASCADE") }
    }
    @Test fun `offline transition migration preserves data and identifies ambiguous days`() {
        val url = System.getenv("ADVENT_TEST_POSTGRES_URL")
        require(url.startsWith("jdbc:postgresql://127.0.0.1:"))
        val username = System.getenv("ADVENT_TEST_POSTGRES_USER"); val password = System.getenv("ADVENT_TEST_POSTGRES_PASSWORD")
        val root = JdbcTemplate(DriverManagerDataSource(url, username, password))
        val schema = "advent_migration_" + UUID.randomUUID().toString().replace("-", "")
        root.execute("CREATE SCHEMA $schema")
        try {
            val ds = DriverManagerDataSource(url + (if (url.contains('?')) "&" else "?") + "currentSchema=$schema", username, password)
            val jdbc = JdbcTemplate(ds)
            jdbc.execute("CREATE TABLE advent_member_answers (quiz_day INTEGER, marker TEXT)")
            jdbc.execute("CREATE TABLE advent_member_demo_quizzes (quiz_day INTEGER, display_name TEXT, statement_0 TEXT, statement_1 TEXT, statement_2 TEXT, false_choice INTEGER)")
            jdbc.execute("CREATE TABLE advent_quizzes (quiz_day INTEGER, display_name TEXT, statement_0 TEXT, statement_1 TEXT, statement_2 TEXT, false_choice INTEGER)")
            jdbc.update("INSERT INTO advent_member_answers VALUES (1, 'saved'), (2, 'saved'), (3, 'saved')")
            jdbc.update("INSERT INTO advent_member_demo_quizzes VALUES (1, 'Fictif', 'A', 'B', 'C', 0), (2, 'Ancien', 'A', 'B', 'C', 0)")
            jdbc.update("INSERT INTO advent_quizzes VALUES (1, 'Fictif', 'A', 'B', 'C', 0), (2, 'Autre', 'A', 'B', 'C', 0)")
            ds.connection.use { ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V78__advent_offline_content_conflicts.sql")) }
            assertEquals(listOf(2, 3), jdbc.queryForList("SELECT quiz_day FROM advent_offline_content_conflicts ORDER BY quiz_day", Int::class.java))
            assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers", Int::class.java))
            assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM advent_quizzes", Int::class.java))
        } finally { root.execute("DROP SCHEMA $schema CASCADE") }
    }

    @Test fun `late answer migration preserves existing data and defaults and stores explicit late writes`() {
        val url = System.getenv("ADVENT_TEST_POSTGRES_URL")
        require(url.startsWith("jdbc:postgresql://127.0.0.1:"))
        val username = System.getenv("ADVENT_TEST_POSTGRES_USER"); val password = System.getenv("ADVENT_TEST_POSTGRES_PASSWORD")
        val root = JdbcTemplate(DriverManagerDataSource(url, username, password))
        val schema = "advent_late_migration_" + UUID.randomUUID().toString().replace("-", "")
        root.execute("CREATE SCHEMA $schema")
        try {
            val ds = DriverManagerDataSource(url + (if (url.contains('?')) "&" else "?") + "currentSchema=$schema", username, password)
            val jdbc = JdbcTemplate(ds)
            val tables = listOf("advent_member_answers", "advent_member_generations", "advent_member_attempts", "advent_member_replays")
            for (table in tables) {
                jdbc.execute("CREATE TABLE $table (id INTEGER PRIMARY KEY, marker TEXT NOT NULL)")
                jdbc.update("INSERT INTO $table (id, marker) VALUES (1, 'existing fiction')")
            }
            ds.connection.use { ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V79__advent_late_answers.sql")) }
            for (table in tables) {
                assertEquals("existing fiction", jdbc.queryForObject("SELECT marker FROM $table WHERE id = 1", String::class.java))
                assertFalse(jdbc.queryForObject("SELECT late FROM $table WHERE id = 1", Boolean::class.java)!!)
                jdbc.update("INSERT INTO $table (id, marker) VALUES (2, 'normal fiction')")
                assertFalse(jdbc.queryForObject("SELECT late FROM $table WHERE id = 2", Boolean::class.java)!!)
                jdbc.update("INSERT INTO $table (id, marker, late) VALUES (3, 'late fiction', TRUE)")
                assertTrue(jdbc.queryForObject("SELECT late FROM $table WHERE id = 3", Boolean::class.java)!!)
                assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM $table", Int::class.java))
                assertThrows(org.springframework.dao.DataIntegrityViolationException::class.java) {
                    jdbc.update("INSERT INTO $table (id, marker, late) VALUES (4, 'invalid fiction', NULL)")
                }
            }
        } finally { root.execute("DROP SCHEMA $schema CASCADE") }
    }

    @Test fun `member ranking observes only committed revealed answers under lock`() {
        val url = System.getenv("ADVENT_TEST_POSTGRES_URL")
        require(url.startsWith("jdbc:postgresql://127.0.0.1:"))
        val username = System.getenv("ADVENT_TEST_POSTGRES_USER"); val password = System.getenv("ADVENT_TEST_POSTGRES_PASSWORD")
        val root = JdbcTemplate(DriverManagerDataSource(url, username, password))
        val schema = "advent_member_" + UUID.randomUUID().toString().replace("-", "")
        root.execute("CREATE SCHEMA $schema")
        try {
            val ds = DriverManagerDataSource(url + (if (url.contains('?')) "&" else "?") + "currentSchema=$schema", username, password)
            val jdbc = JdbcTemplate(ds)
            listOf(
                "CREATE TABLE advent_portrait_awards (user_id UUID PRIMARY KEY, quiz_day INTEGER, awarded_at TIMESTAMPTZ)",
                "CREATE TABLE advent_member_lock (id INTEGER PRIMARY KEY, test_offset_seconds BIGINT NOT NULL DEFAULT 0, test_session_id UUID)", "INSERT INTO advent_member_lock (id) VALUES (1)",
                "CREATE TABLE users (id UUID PRIMARY KEY, avatar_updated_at TIMESTAMP)",
                "CREATE TABLE troupe_memberships (troupe_id UUID, user_id UUID, display_name VARCHAR(255), status VARCHAR(32), baseline_role VARCHAR(32))",
                "CREATE TABLE advent_member_answers (user_id UUID, quiz_day INTEGER, answer_id UUID, choice INTEGER, correct_choice INTEGER, answered_at TIMESTAMPTZ, reveal_at TIMESTAMPTZ, seen_at TIMESTAMPTZ, late BOOLEAN NOT NULL DEFAULT FALSE)",
                "CREATE TABLE advent_quizzes (quiz_day INTEGER, display_name TEXT, portrait_ref TEXT, statement_0 TEXT, statement_1 TEXT, statement_2 TEXT, false_choice INTEGER, explanation TEXT, story_0 TEXT, story_1 TEXT, story_2 TEXT)",
                "INSERT INTO advent_quizzes (quiz_day,display_name,portrait_ref,statement_0,statement_1,statement_2,false_choice,explanation) VALUES (1, 'Fictif', NULL, 'A', 'B', 'C', 0, NULL)"
            ).forEach(jdbc::execute)
            ds.connection.use {
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V87__advent_bonus_quizzes.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V98__advent_bonus_gift_awards.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V99__advent_christmas_matching.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V105__advent_score_compensations.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V122__advent_awards_publication.sql"))
                ScriptUtils.executeSqlScript(it, ClassPathResource("db/migration/V123__advent_awards_film.sql"))
            }
            val member = UUID.randomUUID(); val troupe = UUID.randomUUID(); val excluded = setOf(UUID.randomUUID(), UUID.randomUUID())
            (excluded + member).forEach { jdbc.update("INSERT INTO users (id) VALUES (?)", it) }
            jdbc.update("INSERT INTO troupe_memberships VALUES (?, ?, 'Fictif', 'ACTIVE', 'MEMBER')", troupe, member)
            val clock = mock(AdventMemberClock::class.java)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-12-02T12:00:00Z"))
            val game = AdventMemberGame(jdbc, clock, AdventTestAnswers(jdbc), MockEnvironment())
            val tx = TransactionTemplate(DataSourceTransactionManager(ds)); val pool = Executors.newFixedThreadPool(2)
            try {
                for (commit in listOf(false, true)) {
                    val held = CountDownLatch(1); val release = CountDownLatch(1)
                    val writer = pool.submit { tx.executeWithoutResult { status ->
                        jdbc.queryForObject("SELECT id FROM advent_member_lock WHERE id = 1 FOR UPDATE", Int::class.java)
                        jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, seen_at) VALUES (?, 1, ?, 0, 0, ?, ?, ?)", member, UUID.randomUUID(), Timestamp.from(Instant.parse("2026-12-01T12:00:00Z")), Timestamp.from(Instant.parse("2026-12-01T23:00:00Z")), Timestamp.from(Instant.parse("2026-12-02T00:00:00Z")))
                        held.countDown(); check(release.await(10, TimeUnit.SECONDS)); if (!commit) status.setRollbackOnly()
                    } }
                    try {
                        assertTrue(held.await(10, TimeUnit.SECONDS))
                        val read = pool.submit(Callable { tx.execute { game.ranking(member, troupe, excluded) }!! })
                        assertThrows(TimeoutException::class.java) { read.get(100, TimeUnit.MILLISECONDS) }
                        release.countDown(); writer.get(10, TimeUnit.SECONDS)
                        assertEquals(if (commit) 11 else 0, read.get(10, TimeUnit.SECONDS).ranking!!.score)
                    } finally { release.countDown() }
                }
            } finally { pool.shutdownNow() }
        } finally { root.execute("DROP SCHEMA $schema CASCADE") }
    }
}
