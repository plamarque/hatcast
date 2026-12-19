package com.hatcast.api.role

import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.auth.SessionUserPrincipal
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
) {
    fun definition(position: Int, archived: Boolean = false): GroupRoleDefinition {
        val labels = listOf(label, masculineLabel, feminineLabel, pluralLabel, masculinePluralLabel, femininePluralLabel).map(String::trim)
        if (labels.any { it.isEmpty() || it.length > 128 }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Les libellés doivent contenir entre 1 et 128 caractères.")
        }
        return GroupRoleDefinition(position, labels[0], labels[1], labels[2], labels[3], labels[4], labels[5], archived)
    }
}

@Service
class GroupRoleCatalogService(
    private val jdbc: JdbcTemplate,
    private val troupeRepository: TroupeRepository,
    private val access: TroupeAccessService,
    private val audit: AuditEventRecorder,
    private val entityManager: jakarta.persistence.EntityManager,
) {
    private val converter = GroupRoleCatalogJsonConverter()

    @Transactional(readOnly = true)
    fun list(troupeId: UUID, principal: SessionUserPrincipal): Map<String, GroupRoleDefinition> {
        access.requireActiveMember(principal, troupeId)
        return troupeRepository.findById(troupeId).orElseThrow { notFound() }.roleCatalog.definitions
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
        val catalog = lockCatalog(troupeId)
        val position = (catalog.definitions.values.maxOfOrNull { it.position } ?: -1) + 1
        val key = "role_${position.toString().padStart(10, '0')}_${UUID.randomUUID().toString().replace("-", "")}"
        return save(troupeId, principal, catalog, key, request.definition(position), AuditActionType.TROUPE_ROLE_CREATED)
    }

    @Transactional
    fun rename(troupeId: UUID, key: String, request: GroupRoleLabelsRequest, principal: SessionUserPrincipal): Map<String, GroupRoleDefinition> {
        access.requireCanManageTroupe(principal, troupeId)
        val catalog = lockCatalog(troupeId)
        val previous = catalog.requireRole(key)
        return save(troupeId, principal, catalog, key, request.definition(previous.position, previous.archived), AuditActionType.TROUPE_ROLE_RENAMED)
    }

    @Transactional
    fun archive(troupeId: UUID, key: String, principal: SessionUserPrincipal): Map<String, GroupRoleDefinition> {
        access.requireCanManageTroupe(principal, troupeId)
        val catalog = lockCatalog(troupeId)
        val previous = catalog.requireRole(key)
        return save(troupeId, principal, catalog, key, previous.copy(archived = true), AuditActionType.TROUPE_ROLE_ARCHIVED)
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
