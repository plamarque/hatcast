package com.hatcast.api.event

import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.role.GroupRoleCatalogService
import com.hatcast.api.troupe.TroupeAccessService
import com.hatcast.api.troupe.TroupeRepository
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

data class EventTypeRequest(val label: String, val roleSlots: Map<String, Int>, val nature: String? = null)

@Service
class GroupEventTypeService(
    private val jdbc: JdbcTemplate,
    private val troupes: TroupeRepository,
    private val access: TroupeAccessService,
    private val roles: GroupRoleCatalogService,
    private val audit: AuditEventRecorder,
    private val events: EventRepository,
) {
    private val converter = GroupEventTypeCatalogConverter()

    @Transactional(readOnly = true)
    fun list(id: UUID, principal: SessionUserPrincipal): Map<String, GroupEventTypeDefinition> {
        access.requireActiveMember(principal, id)
        return troupes.findById(id).orElseThrow { notFound() }.eventTypeCatalog.definitions
    }

    @Transactional
    fun save(id: UUID, key: String?, request: EventTypeRequest?, principal: SessionUserPrincipal): Map<String, GroupEventTypeDefinition> {
        access.requireCanManageTroupe(principal, id)
        val roleCatalog = roles.lockCatalog(id)
        val catalog = jdbc.query("SELECT event_type_catalog FROM troupes WHERE id = ?",
            { rs, _ -> converter.convertToEntityAttribute(rs.getString(1)) }, id).singleOrNull() ?: throw notFound()
        val previous = key?.let { catalog.requireType(it, it) }
        val identity = key ?: UUID.randomUUID().toString().replace("-", "")
        val definition = if (request == null) {
            requireNotNull(previous).copy(archived = true)
        } else {
            val label = request.label.trim()
            if (label.isEmpty() || label.length > 128) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nom du type doit contenir de 1 à 128 caractères.")
            }
            val nature = request.nature ?: previous?.nature ?: "SHOW"
            if (nature !in setOf("SHOW", "ANNOUNCEMENT", "STAGE", "TRAINING")) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Nature d’événement inconnue.")
            }
            if (previous != null && previous.nature != nature &&
                (identity in EventTypes.ALLOWED || events.existsBySeason_Troupe_IdAndTemplateType(id, identity))
            ) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Ce type a déjà été utilisé. Crée un autre type pour cette nature.")
            }
            if (nature == "ANNOUNCEMENT" && request.roleSlots.values.any { it != 0 }) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Une annonce ne propose pas de rôles.")
            }
            roleCatalog.validateNeeds(request.roleSlots, previous?.roleSlots.orEmpty())
            GroupEventTypeDefinition(
                previous?.position ?: ((catalog.definitions.values.maxOfOrNull { it.position } ?: -1) + 1),
                label, request.roleSlots.filterValues { it > 0 }, previous?.archived ?: false, nature,
            )
        }
        if (previous == definition) return catalog.definitions
        val updated = GroupEventTypeCatalog(catalog.definitions + (identity to definition))
        jdbc.update("UPDATE troupes SET event_type_catalog = ? WHERE id = ?", converter.convertToDatabaseColumn(updated), id)
        audit.record(AuditRecordRequest(
            actionType = when {
                key == null -> AuditActionType.TROUPE_EVENT_TYPE_CREATED
                request == null -> AuditActionType.TROUPE_EVENT_TYPE_ARCHIVED
                else -> AuditActionType.TROUPE_EVENT_TYPE_UPDATED
            },
            actorUserId = principal.userId, troupeId = id,
            before = previous?.let { mapOf("typeKey" to identity, "definition" to it) },
            after = mapOf("typeKey" to identity, "definition" to definition),
        ))
        return updated.definitions
    }

    private fun notFound() = ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe inconnu")
}

@RestController
@RequestMapping("/v1/troupes/{troupeId}/event-types")
class GroupEventTypeController(private val service: GroupEventTypeService) {
    @GetMapping
    fun list(@PathVariable troupeId: UUID, @AuthenticationPrincipal principal: SessionUserPrincipal) =
        service.list(troupeId, principal)

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    fun create(@PathVariable troupeId: UUID, @RequestBody body: EventTypeRequest, @AuthenticationPrincipal principal: SessionUserPrincipal) =
        service.save(troupeId, null, body, principal)

    @PatchMapping("/{key}")
    fun update(@PathVariable troupeId: UUID, @PathVariable key: String, @RequestBody body: EventTypeRequest, @AuthenticationPrincipal principal: SessionUserPrincipal) =
        service.save(troupeId, key, body, principal)

    @PostMapping("/{key}/archive")
    fun archive(@PathVariable troupeId: UUID, @PathVariable key: String, @AuthenticationPrincipal principal: SessionUserPrincipal) =
        service.save(troupeId, key, null, principal)
}
