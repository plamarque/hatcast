package com.hatcast.api.role

import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.event.RoleKeys
import com.hatcast.api.event.dto.NewWishOptionRequest
import com.hatcast.api.troupe.TroupeAccessService
import com.hatcast.api.troupe.TroupeRepository
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

/** Label variants stay together when creating or renaming a definition. */
data class GroupRoleLabelsRequest(
    val label: String,
    val masculineLabel: String = label,
    val feminineLabel: String = label,
    val pluralLabel: String = label,
    val masculinePluralLabel: String = pluralLabel,
    val femininePluralLabel: String = pluralLabel,
    val emoji: String? = null,
) {
    fun definition(position: Int, archived: Boolean = false, roleEmoji: String? = null): GroupRoleDefinition {
        val labels = listOf(label, masculineLabel, feminineLabel, pluralLabel, masculinePluralLabel, femininePluralLabel).map(String::trim)
        if (labels.any { it.isEmpty() || it.length > 128 }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Les libellés doivent contenir entre 1 et 128 caractères.")
        }
        return GroupRoleDefinition(position, labels[0], labels[1], labels[2], labels[3], labels[4], labels[5], archived, roleEmoji)
    }

    /** A single Unicode emoji grapheme, including flags and joined emoji sequences. */
    fun customEmoji(previous: String? = null): String {
        val value = emoji?.trim()?.takeIf(String::isNotEmpty) ?: previous ?: DEFAULT_CUSTOM_ROLE_EMOJI
        val hasEmoji = value.codePoints().anyMatch { it > 127 && Character.isEmoji(it) } || value.endsWith("\u20E3")
        if (value.length > 32 || !value.matches(Regex("\\X")) || !hasEmoji) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisis un seul emoji pour ce rôle.")
        }
        return value
    }

    companion object { const val DEFAULT_CUSTOM_ROLE_EMOJI = "🏷️" }
}

@Service
class GroupRoleCatalogService(
    private val jdbc: JdbcTemplate,
    private val troupeRepository: TroupeRepository,
    private val access: TroupeAccessService,
    private val audit: AuditEventRecorder,
    private val entityManager: jakarta.persistence.EntityManager,
    private val spectaclesModuleService: com.hatcast.api.troupe.SpectaclesModuleService,
) {
    private val converter = GroupRoleCatalogJsonConverter()

    @Transactional(readOnly = true)
    fun list(troupeId: UUID, principal: SessionUserPrincipal): Map<String, GroupRoleDefinition> {
        access.requireActiveMember(principal, troupeId)
        return troupeRepository.findById(troupeId).orElseThrow { notFound() }.roleCatalog.forEvent().definitions
    }

    /** Read the latest catalog under the same row lock used by role administration. */
    fun lockCatalog(troupeId: UUID): GroupRoleCatalog = jdbc.query(
        "SELECT role_catalog FROM troupes WHERE id = ? FOR UPDATE",
        { rs, _ -> converter.convertToEntityAttribute(rs.getString(1)) },
        troupeId,
    ).singleOrNull() ?: throw notFound()

    /** The ORM instance may have been loaded before the owner row lock was acquired. */
    fun lockCatalogForEvent(troupe: com.hatcast.api.troupe.TroupeEntity): GroupRoleCatalog {
        lockCatalog(troupe.id)
        entityManager.refresh(troupe)
        return troupe.roleCatalog
    }

    @Transactional
    fun create(troupeId: UUID, request: GroupRoleLabelsRequest, principal: SessionUserPrincipal): Map<String, GroupRoleDefinition> {
        access.requireCanManageTroupe(principal, troupeId)
        spectaclesModuleService.requireEnabled(troupeId)
        val catalog = lockCatalog(troupeId)
        val position = (catalog.definitions.values.maxOfOrNull { it.position } ?: -1) + 1
        val key = "role_${position.toString().padStart(10, '0')}_${UUID.randomUUID().toString().replace("-", "")}"
        return save(troupeId, principal, catalog, key, request.definition(position, roleEmoji = request.customEmoji()).copy(scope = GroupRoleScope.SHOW), AuditActionType.TROUPE_ROLE_CREATED).filterValues { it.wishEventId == null }
    }

    @Transactional
    fun rename(troupeId: UUID, key: String, request: GroupRoleLabelsRequest, principal: SessionUserPrincipal): Map<String, GroupRoleDefinition> {
        access.requireCanManageTroupe(principal, troupeId)
        spectaclesModuleService.requireEnabled(troupeId)
        val catalog = lockCatalog(troupeId)
        val previous = catalog.showRoles().requireRole(key)
        val roleEmoji = if (RoleKeys.isCustom(key)) request.customEmoji(previous.emoji) else previous.emoji
        return save(troupeId, principal, catalog, key, request.definition(previous.position, previous.archived, roleEmoji).copy(scope = previous.scope), AuditActionType.TROUPE_ROLE_RENAMED).filterValues { it.wishEventId == null }
    }

    @Transactional
    fun archive(troupeId: UUID, key: String, principal: SessionUserPrincipal): Map<String, GroupRoleDefinition> {
        access.requireCanManageTroupe(principal, troupeId)
        spectaclesModuleService.requireEnabled(troupeId)
        val catalog = lockCatalog(troupeId)
        val previous = catalog.showRoles().requireRole(key)
        return save(troupeId, principal, catalog, key, previous.copy(archived = true), AuditActionType.TROUPE_ROLE_ARCHIVED).filterValues { it.wishEventId == null }
    }

    /** Called only by an authorized event mutation, within its transaction. */
    fun appendEventWishes(
        troupe: com.hatcast.api.troupe.TroupeEntity,
        eventId: UUID,
        wishes: List<NewWishOptionRequest?>,
        reusableKeys: List<String>,
        renamedLabels: Map<String, String>,
        principal: SessionUserPrincipal,
    ): Map<String, Int?> {
        if (wishes.isEmpty() && reusableKeys.isEmpty() && renamedLabels.isEmpty()) return emptyMap()
        if (wishes.size > 30 || wishes.any { it == null }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Vérifie les souhaits proposés.")
        }
        requireUnambiguousWishLabels(wishes.filterNotNull().map { it.label })
        var catalog = lockCatalogForEvent(troupe)
        for ((key, label) in renamedLabels) {
            val previous = catalog.requireRole(key)
            if (previous.wishEventId != eventId || previous.archived) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce souhait n’appartient pas à cet événement.")
            }
            requireUnambiguousWishLabels(listOf(label))
            val definition = GroupRoleLabelsRequest(label.trim()).definition(previous.position, roleEmoji = previous.emoji).copy(wishEventId = eventId, scope = GroupRoleScope.CHOICE)
            catalog = GroupRoleCatalog(save(troupe.id, principal, catalog, key, definition, AuditActionType.TROUPE_ROLE_RENAMED))
        }
        for (key in reusableKeys.distinct()) {
            val previous = catalog.requireRole(key)
            if (previous.wishEventId != eventId || previous.archived) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce souhait n’appartient pas à cet événement.")
            }
            catalog = GroupRoleCatalog(save(troupe.id, principal, catalog, key, previous.copy(wishEventId = null), AuditActionType.TROUPE_ROLE_RENAMED))
        }
        val additions = linkedMapOf<String, Int?>()
        for (wish in wishes.filterNotNull()) {
            if (wish.capacity != null && wish.capacity !in 1..RoleKeys.MAX_COUNT) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Capacité invalide.")
            }
            val position = (catalog.definitions.values.maxOfOrNull { it.position } ?: -1) + 1
            val request = GroupRoleLabelsRequest(wish.label.trim())
            val definition = request.definition(position, roleEmoji = request.customEmoji()).copy(wishEventId = eventId.takeUnless { wish.reusable }, scope = GroupRoleScope.CHOICE)
            val key = "role_${position.toString().padStart(10, '0')}_${UUID.randomUUID().toString().replace("-", "")}"
            catalog = GroupRoleCatalog(save(troupe.id, principal, catalog, key, definition, AuditActionType.TROUPE_ROLE_CREATED))
            additions[key] = wish.capacity
        }
        entityManager.refresh(troupe)
        return additions
    }

    /** New type choices are private to the group and receive a fresh identity, including homonyms in other offers. */
    fun appendTypeChoices(troupeId: UUID, choices: List<com.hatcast.api.event.NewTypeChoiceRequest>, principal: SessionUserPrincipal): Map<String, Int?> {
        if (choices.isEmpty()) return emptyMap()
        if (choices.size > 30) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Trop de choix.")
        access.requireCanManageTroupe(principal, troupeId)
        requireUnambiguousWishLabels(choices.map { it.label })
        var catalog = lockCatalog(troupeId)
        val additions = linkedMapOf<String, Int?>()
        for (choice in choices) {
            if (choice.capacity != null && choice.capacity !in 1..RoleKeys.MAX_COUNT) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Capacité invalide.")
            }
            val position = (catalog.definitions.values.maxOfOrNull { it.position } ?: -1) + 1
            val key = "role_${position.toString().padStart(10, '0')}_${UUID.randomUUID().toString().replace("-", "")}"
            val definition = GroupRoleLabelsRequest(choice.label).definition(position).copy(scope = GroupRoleScope.CHOICE)
            catalog = GroupRoleCatalog(save(troupeId, principal, catalog, key, definition, AuditActionType.TROUPE_ROLE_CREATED))
            additions[key] = choice.capacity
        }
        return additions
    }

    @Transactional
    fun updateChoice(troupeId: UUID, key: String, label: String?, principal: SessionUserPrincipal): Map<String, GroupRoleDefinition> {
        access.requireCanManageTroupe(principal, troupeId)
        val catalog = lockCatalog(troupeId)
        val previous = catalog.forEvent().requireRole(key)
        if (previous.scope != GroupRoleScope.CHOICE) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Choix inconnu.")
        val next = if (label == null) previous.copy(archived = true) else {
            requireUnambiguousWishLabels(listOf(label))
            val renamed = GroupRoleLabelsRequest(label).definition(previous.position, previous.archived, previous.emoji).copy(scope = previous.scope)
            if (previous.label != renamed.label) {
                val typeOffers = jdbc.query("SELECT event_type_catalog FROM troupes WHERE id = ?", { rs, _ ->
                    com.hatcast.api.event.GroupEventTypeCatalogConverter().convertToEntityAttribute(rs.getString(1)).definitions.values.map { it.roleSlots }
                }, troupeId).single()
                val eventOffers = jdbc.query("SELECT e.role_slots FROM events e JOIN seasons s ON s.id = e.season_id WHERE s.troupe_id = ?",
                    { rs, _ -> com.hatcast.api.event.RoleSlotsJsonConverter().convertToEntityAttribute(rs.getString(1)) }, troupeId)
                for (offer in typeOffers + eventOffers) {
                    if ((offer[key] ?: 0) > 0) {
                        requireUnambiguousWishLabels(offer.filterValues { it > 0 }.keys.map { if (it == key) renamed.label else catalog.requireRole(it).label })
                    }
                }
            }
            renamed
        }
        return save(troupeId, principal, catalog, key, next,
            if (label == null) AuditActionType.TROUPE_ROLE_ARCHIVED else AuditActionType.TROUPE_ROLE_RENAMED).filterValues { it.wishEventId == null }
    }

    private fun save(
        troupeId: UUID,
        principal: SessionUserPrincipal,
        catalog: GroupRoleCatalog,
        key: String,
        definition: GroupRoleDefinition,
        action: AuditActionType,
    ): Map<String, GroupRoleDefinition> {
        val before = catalog.resolve(key)
        if (before == definition) return catalog.definitions
        val updated = GroupRoleCatalog(catalog.definitions + (key to definition))
        jdbc.update("UPDATE troupes SET role_catalog = ? WHERE id = ?", converter.convertToDatabaseColumn(updated), troupeId)
        audit.record(AuditRecordRequest(
            actionType = action,
            actorUserId = principal.userId,
            troupeId = troupeId,
            before = before?.let { mapOf("roleKey" to key, "definition" to it) },
            after = mapOf("roleKey" to key, "definition" to definition),
        ))
        return updated.definitions
    }

    private fun notFound() = ResponseStatusException(HttpStatus.NOT_FOUND, "Troupe inconnue")
}
