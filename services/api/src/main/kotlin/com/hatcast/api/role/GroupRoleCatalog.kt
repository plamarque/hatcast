package com.hatcast.api.role

import com.fasterxml.jackson.annotation.JsonInclude
import com.hatcast.api.event.RoleKeys
import com.hatcast.api.event.RoleTemplates
import com.hatcast.api.user.MemberGender
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

fun normalizedWishLabel(label: String): String = java.text.Normalizer.normalize(label.trim().lowercase(java.util.Locale.ROOT), java.text.Normalizer.Form.NFD)
    .replace(Regex("\\p{M}+"), "")

fun requireUnambiguousWishLabels(labels: Collection<String>) {
    val normalized = labels.map(::normalizedWishLabel)
    val reserved = setOf("pas dispo", "pas disponible", "dispo", "disponible", "non renseigne", "non renseignee", "indispo", "indisponible")
    if (normalized.any { it in reserved } || normalized.distinct().size != normalized.size) {
        throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisis des libellés de souhaits distincts des réponses de disponibilité.")
    }
}

/** A role key is an identity within its owning group, independent of its labels. */
data class GroupRoleDefinition(
    val position: Int,
    val label: String,
    val masculineLabel: String,
    val feminineLabel: String,
    val pluralLabel: String,
    val masculinePluralLabel: String,
    val femininePluralLabel: String,
    val archived: Boolean = false,
    @get:JsonInclude(JsonInclude.Include.NON_NULL)
    val emoji: String? = null,
    @get:JsonInclude(JsonInclude.Include.NON_NULL)
    val wishEventId: UUID? = null,
)

/** Persisted snapshot owned by one group. Resolve even archived definitions for historical references. */
data class GroupRoleCatalog(val definitions: Map<String, GroupRoleDefinition>) {
    fun resolve(roleKey: String): GroupRoleDefinition? = definitions[roleKey]

    fun requireRole(roleKey: String): GroupRoleDefinition =
        resolve(roleKey) ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle inconnu dans ce groupe : $roleKey")

    fun forEvent(eventId: UUID? = null): GroupRoleCatalog =
        GroupRoleCatalog(definitions.filterValues { it.wishEventId == null || it.wishEventId == eventId })

    fun validateNeeds(requested: Map<String, Int>, previous: Map<String, Int> = emptyMap(), eventId: UUID? = null) {
        RoleTemplates.validate(requested)
        val available = forEvent(eventId)
        for ((key, count) in requested) {
            if (available.requireRole(key).archived && count > (previous[key] ?: 0)) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle archivé dans ce groupe : $key")
            }
        }
    }

    /** Global historical account preferences remain limited to the original roles. */
    fun requireHistoricalRole(roleKey: String): GroupRoleDefinition {
        return resolve(roleKey)?.takeIf { roleKey in RoleKeys.ALL }
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle inconnu dans ce groupe : $roleKey")
    }

    companion object {
        fun historicalDefaults(): GroupRoleCatalog = GroupRoleCatalog(
            RoleKeys.ALL.mapIndexed { position, key ->
                key to GroupRoleDefinition(
                    position = position,
                    label = RoleLabels.label(key),
                    masculineLabel = RoleLabels.label(key, MemberGender.MALE),
                    feminineLabel = RoleLabels.label(key, MemberGender.FEMALE),
                    pluralLabel = RoleLabels.label(key, plural = true),
                    masculinePluralLabel = RoleLabels.label(key, MemberGender.MALE, plural = true),
                    femininePluralLabel = RoleLabels.label(key, MemberGender.FEMALE, plural = true),
                )
            }.toMap(),
        )
    }
}
