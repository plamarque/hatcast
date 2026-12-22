package db.migration

import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import com.fasterxml.jackson.databind.node.ObjectNode
import org.flywaydb.core.api.migration.BaseJavaMigration
import org.flywaydb.core.api.migration.Context

/** Classify existing definitions by actual uses without changing any referenced identity. */
@Suppress("ClassName")
class V117__classify_group_choices : BaseJavaMigration() {
    private val mapper = ObjectMapper()

    override fun migrate(context: Context) {
        val connection = context.connection
        connection.prepareStatement("SELECT id, role_catalog, event_type_catalog FROM troupes").use { query ->
            query.executeQuery().use { rows ->
                while (rows.next()) {
                    val id = rows.getObject("id")
                    val roles = mapper.readTree(rows.getString("role_catalog")) as ObjectNode
                    val types = mapper.readTree(rows.getString("event_type_catalog"))
                    val shows = mutableSetOf<String>()
                    val choices = mutableSetOf<String>()
                    for (type in types) collect(type.path("nature").asText("SHOW"), type.path("roleSlots"), shows, choices)
                    connection.prepareStatement(
                        "SELECT e.event_nature, e.role_slots FROM events e JOIN seasons s ON s.id = e.season_id WHERE s.troupe_id = ?",
                    ).use { eventQuery ->
                        eventQuery.setObject(1, id)
                        eventQuery.executeQuery().use { events ->
                            while (events.next()) collect(events.getString(1), mapper.readTree(events.getString(2)), shows, choices)
                        }
                    }
                    connection.prepareStatement(
                        "SELECT before_json, after_json FROM audit_events WHERE troupe_id = ? AND action_type IN ('TROUPE_ROLE_CREATED', 'TROUPE_ROLE_RENAMED')",
                    ).use { auditQuery ->
                        auditQuery.setObject(1, id)
                        auditQuery.executeQuery().use { audits ->
                            while (audits.next()) {
                                for (column in 1..2) {
                                    val snapshot = audits.getString(column)?.let(mapper::readTree) ?: continue
                                    val key = snapshot.path("roleKey").asText()
                                    if (key.isNotBlank() && snapshot.path("definition").hasNonNull("wishEventId")) choices.add(key)
                                }
                            }
                        }
                    }
                    roles.fields().forEach { (key, node) ->
                        val role = node as ObjectNode
                        val scope = when {
                            role.hasNonNull("wishEventId") -> "CHOICE"
                            key in choices && key in shows -> "LEGACY_SHARED"
                            key in choices -> "CHOICE"
                            // Built-in identities are part of the existing show catalog, even if not yet offered.
                            key in com.hatcast.api.event.RoleKeys.ALL -> "LEGACY_SHARED"
                            else -> "SHOW"
                        }
                        role.put("scope", scope)
                    }
                    connection.prepareStatement("UPDATE troupes SET role_catalog = ? WHERE id = ?").use { update ->
                        update.setString(1, mapper.writeValueAsString(roles))
                        update.setObject(2, id)
                        update.executeUpdate()
                    }
                }
            }
        }
    }

    private fun collect(nature: String, needs: JsonNode, shows: MutableSet<String>, choices: MutableSet<String>) {
        val target = if (nature == "SHOW") shows else choices
        needs.fields().forEach { (key, count) -> if (count.asInt() > 0) target.add(key) }
    }
}
