package com.hatcast.api.role

import org.flywaydb.core.Flyway
import org.flywaydb.core.api.MigrationVersion
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.sql.DriverManager
import java.sql.Statement
import java.util.UUID

class GroupRoleCatalogMigrationTest {
    @Test
    fun `V109 historical records survive V110 and legacy writers receive independent catalogs`() {
        // PostgreSQL is optional for local rehearsal and must be a fresh, disposable loopback fixture.
        val postgresUrl = System.getenv("GROUP_ROLE_CATALOG_TEST_PG_URL")
        require(postgresUrl == null || postgresUrl.matches(Regex("jdbc:postgresql://127\\.0\\.0\\.1:[0-9]+/fixture")))
        val url = postgresUrl ?: "jdbc:h2:mem:catalog_${UUID.randomUUID()};MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;" +
            "DB_CLOSE_DELAY=-1;INIT=CREATE DOMAIN IF NOT EXISTS TIMESTAMPTZ AS TIMESTAMP WITH TIME ZONE"
        val username = if (postgresUrl == null) "sa" else "postgres"
        val password = if (postgresUrl == null) "" else "fixture-only"
        val existing = UUID.randomUUID()
        val createdLater = UUID.randomUUID()
        val converter = GroupRoleCatalogJsonConverter()

        fun flyway(target: String? = null): Flyway {
            val postgres = postgresUrl != null
            val config = Flyway.configure().dataSource(url, username, password)
                .locations(*if (postgres) arrayOf("classpath:db/migration", "classpath:db/migration-postgresql")
                    else arrayOf("classpath:db/migration"))
                .placeholders(mapOf(
                    "drop_event_availability_pk" to if (postgres) "DROP CONSTRAINT event_availability_pkey" else "DROP PRIMARY KEY",
                    "notification_preferences_json_type" to if (postgres) "JSONB" else "JSON",
                    "notification_preferences_json_default" to if (postgres) "'{}'::jsonb" else "JSON '{}'",
                    "draw_factor_config_json_type" to if (postgres) "JSONB" else "JSON",
                    "draw_policy_rule_json_type" to if (postgres) "JSONB" else "JSON",
                    "draw_policy_rules_json_type" to if (postgres) "JSONB" else "JSON",
                    "draw_policy_rules_json_default" to if (postgres) "'[]'::jsonb" else "JSON '[]'",
                    "draw_policies_season_idx_sql" to if (postgres)
                        "CREATE INDEX IF NOT EXISTS draw_policies_season_idx ON draw_policies (season_id) WHERE season_id IS NOT NULL"
                    else "CREATE INDEX IF NOT EXISTS draw_policies_season_idx ON draw_policies (season_id)",
                ))
            if (target != null) config.target(MigrationVersion.fromVersion(target))
            return config.load()
        }

        flyway("109").migrate()
        DriverManager.getConnection(url, username, password).use { db ->
            db.createStatement().use { sql ->
                sql.execute("INSERT INTO troupes (id, name, slug, created_at) VALUES ('$existing', 'Existing group', 'older-group', CURRENT_TIMESTAMP)")
                seedHistoricalReferences(sql)
                val tables = listOf(
                    "seasons", "users", "troupe_memberships", "season_participants", "event_participants",
                    "events", "event_availability", "event_compositions", "event_composition_slots",
                    "event_composition_declines", "audit_events", "event_draw_chance_snapshots",
                    "event_chance_baseline_events", "event_role_chance_baselines", "event_role_chance_baseline_entries",
                    "event_role_chance_reconstructions", "event_role_chance_reconstruction_entries",
                    "event_selection_origin_reconstructions",
                )
                val originalColumns = tables.associateWith { table ->
                    sql.executeQuery("SELECT * FROM $table WHERE 1 = 0").use { result ->
                        (1..result.metaData.columnCount).map { result.metaData.getColumnName(it) }.joinToString(",")
                    }
                }
                val before = tables.associateWith { rows(sql, "SELECT ${originalColumns.getValue(it)} FROM $it") }
                assertTrue(before.getValue("events").isNotEmpty())
                assertTrue(before.getValue("event_availability").isNotEmpty())
                assertTrue(before.getValue("event_composition_slots").isNotEmpty())
                assertTrue(before.getValue("audit_events").isNotEmpty())
                assertTrue(before.getValue("event_draw_chance_snapshots").isNotEmpty())

                flyway().migrate()
                for ((table, snapshot) in before) {
                    assertEquals(snapshot, rows(sql, "SELECT ${originalColumns.getValue(table)} FROM $table"), table)
                }
                sql.executeQuery("SELECT DISTINCT role_capacities, role_poll FROM events").use { result ->
                    assertTrue(result.next())
                    assertEquals("{}", result.getString(1), "V112 must preserve legacy events without capacity overrides")
                    assertEquals(false, result.getBoolean(2), "V112 must preserve legacy selections")
                    assertFalse(result.next())
                }
                sql.execute("INSERT INTO troupes (id, name, slug, created_at) VALUES ('$createdLater', 'Old writer group', 'old-writer-group', CURRENT_TIMESTAMP)")
                fun catalog(id: UUID): GroupRoleCatalog =
                    sql.executeQuery("SELECT role_catalog FROM troupes WHERE id = '$id'").use { rows ->
                        assertTrue(rows.next())
                        converter.convertToEntityAttribute(rows.getString(1))
                    }
                val defaults = GroupRoleCatalog.historicalDefaults()
                val groupIds = sql.executeQuery("SELECT id FROM troupes").use { result ->
                    buildList { while (result.next()) add(result.getObject(1, UUID::class.java)) }
                }
                groupIds.forEach { assertEquals(defaults, catalog(it)) }
                val typeConverter = com.hatcast.api.event.GroupEventTypeCatalogConverter()
                groupIds.forEach { id ->
                    sql.executeQuery("SELECT event_type_catalog FROM troupes WHERE id = '$id'").use { rows ->
                        assertTrue(rows.next())
                        assertEquals(com.hatcast.api.event.GroupEventTypeCatalog.historicalDefaults(),
                            typeConverter.convertToEntityAttribute(rows.getString(1)))
                    }
                }
                val player = defaults.resolve("player")!!
                val modified = GroupRoleCatalog(defaults.definitions + ("player" to player.copy(label = "Membre", archived = true)) +
                    ("workshop" to player.copy(label = "Atelier")))
                db.prepareStatement("UPDATE troupes SET role_catalog = ? WHERE id = ?").use { update ->
                    update.setString(1, converter.convertToDatabaseColumn(modified))
                    update.setObject(2, existing)
                    update.executeUpdate()
                }
                sql.execute("UPDATE troupes SET name = 'Renamed by old writer' WHERE id = '$existing'")
                assertEquals(modified, catalog(existing))
                assertTrue(catalog(existing).resolve("player")!!.archived)
                assertFalse(catalog(createdLater).resolve("player")!!.archived)
                assertNull(catalog(createdLater).resolve("workshop"))
                flyway().migrate()
                assertEquals(modified, catalog(existing), "a retry must preserve the catalog")
            }
        }
    }

    private fun rows(sql: Statement, query: String): Map<List<String?>, Int> =
        sql.executeQuery(query).use { result ->
            val columns = result.metaData.columnCount
            buildList {
                while (result.next()) add((1..columns).map { result.getString(it) })
            }.groupingBy { it }.eachCount()
        }

    private fun seedHistoricalReferences(sql: Statement) {
        val event = "c0000001-0000-4000-8000-000000000099"
        val participant = "f0000001-0000-4000-8000-000000000099"
        val user = "d0000001-0000-4000-8000-000000000099"
        val group = "a0000001-0000-4000-8000-000000000099"
        val season = "b0000001-0000-4000-8000-000000000099"
        assertEquals(1, sql.executeUpdate("UPDATE users SET preferred_role_keys = '[\"player\"]' WHERE id = '$user'"))
        sql.executeUpdate("UPDATE troupe_memberships SET preferred_role_keys = '[\"player\"]' WHERE user_id = '$user'")
        assertEquals(1, sql.executeUpdate("UPDATE event_availability SET role_keys = '[]' WHERE id = 'a2000001-0000-4000-8000-000000000099'"))
        sql.execute("""INSERT INTO audit_events (id, occurred_at, actor_user_id, action_type, troupe_id, season_id, event_id, after_json, created_at)
            VALUES ('${UUID.randomUUID()}', CURRENT_TIMESTAMP, '$user', 'EVENT_UPDATED', '$group', '$season', '$event', '{"roleKey":"player","label":"Comédien"}', CURRENT_TIMESTAMP)""")
        sql.execute("INSERT INTO event_draw_chance_snapshots (event_id, role_key, participant_id, chance_percent, required_count, candidate_count, snapshotted_at) VALUES ('$event', 'player', '$participant', 50, 3, 6, CURRENT_TIMESTAMP)")
        sql.execute("INSERT INTO event_chance_baseline_events VALUES ('$event')")
        sql.execute("INSERT INTO event_role_chance_baselines VALUES ('$event', 'player', CURRENT_TIMESTAMP)")
        sql.execute("INSERT INTO event_role_chance_baseline_entries VALUES ('$event', 'player', '$participant', 50)")
        sql.execute("INSERT INTO event_role_chance_reconstructions VALUES ('$event', 'mc', CURRENT_TIMESTAMP, 'evidence', 'assumptions', NULL)")
        sql.execute("INSERT INTO event_role_chance_reconstruction_entries VALUES ('$event', 'mc', '$participant', 30)")
        sql.execute("INSERT INTO event_selection_origin_reconstructions VALUES ('$event', 'player', 0, '$participant', 'manual', CURRENT_TIMESTAMP)")
    }
}
