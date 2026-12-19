package com.hatcast.api.role

import com.hatcast.api.event.RoleKeys
import com.hatcast.api.event.RoleTemplates
import com.hatcast.api.user.MemberGender
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException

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
)

/** Persisted snapshot owned by one group. Resolve even archived definitions for historical references. */
data class GroupRoleCatalog(val definitions: Map<String, GroupRoleDefinition>) {
    fun resolve(roleKey: String): GroupRoleDefinition? = definitions[roleKey]

    /** Historical participation references remain valid even after the definition is archived. */
    fun requireHistoricalRole(roleKey: String): GroupRoleDefinition {
        return resolve(roleKey)?.takeIf { roleKey in RoleKeys.ALL }
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle inconnu dans ce groupe : $roleKey")
    }

    /**
     * Validate event needs after authorization, using the catalog of the event's season.
     * Until every participation consumer supports custom roles, the historical allowlist
     * remains mandatory, even if a custom definition already exists in storage.
     */
    fun validateHistoricalNeeds(
        requested: Map<String, Int>,
        previous: Map<String, Int> = emptyMap(),
    ) {
        RoleTemplates.validate(requested)
        for ((key, count) in requested) {
            val definition = requireHistoricalRole(key)
            if (definition.archived && count > (previous[key] ?: 0)) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle archivé dans ce groupe : $key")
            }
        }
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
