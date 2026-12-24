package db.migration

import org.flywaydb.core.api.migration.BaseJavaMigration
import org.flywaydb.core.api.migration.Context

@Suppress("ClassName")
class V120__poll_management : BaseJavaMigration() {
    override fun migrate(context: Context) {
        val connection = context.connection
        val actionConstraint = connection.prepareStatement(
            """
            SELECT tc.constraint_name, cc.check_clause
            FROM information_schema.table_constraints tc
            JOIN information_schema.check_constraints cc
              ON cc.constraint_catalog = tc.constraint_catalog
             AND cc.constraint_schema = tc.constraint_schema
             AND cc.constraint_name = tc.constraint_name
            WHERE LOWER(tc.table_name) = 'poll_audit' AND tc.constraint_type = 'CHECK'
              AND LOWER(tc.table_schema) = LOWER(CURRENT_SCHEMA)
            """.trimIndent(),
        ).use { statement ->
            statement.executeQuery().use { rows ->
                val names = mutableListOf<String>()
                while (rows.next()) {
                    val clause = rows.getString("check_clause").uppercase()
                    if ("CREATED" in clause && "RESPONDED" in clause && "CLOSED" in clause) {
                        names.add(rows.getString("constraint_name"))
                    }
                }
                check(names.size == 1) { "Expected exactly one poll audit action constraint" }
                names.single()
            }
        }
        val quotedConstraint = "\"" + actionConstraint.replace("\"", "\"\"") + "\""
        connection.createStatement().use { statement ->
            statement.executeUpdate("ALTER TABLE polls ADD COLUMN revision BIGINT NOT NULL DEFAULT 0")
            statement.executeUpdate("ALTER TABLE poll_audit DROP CONSTRAINT $quotedConstraint")
            statement.executeUpdate(
                """ALTER TABLE poll_audit ADD CONSTRAINT poll_audit_action_allowed
                   CHECK (action IN ('CREATED', 'RESPONDED', 'CLOSED', 'UPDATED', 'REOPENED'))""",
            )
        }
    }
}
