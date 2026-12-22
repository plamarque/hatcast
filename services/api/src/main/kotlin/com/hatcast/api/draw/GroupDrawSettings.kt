package com.hatcast.api.draw

import com.fasterxml.jackson.module.kotlin.jacksonObjectMapper
import com.fasterxml.jackson.module.kotlin.readValue
import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.event.RoleKeys
import com.hatcast.api.role.GroupRoleCatalog
import com.hatcast.api.role.GroupRoleCatalogService
import com.hatcast.api.troupe.TroupeAccessService
import com.hatcast.api.troupe.TroupeEntity
import com.hatcast.api.troupe.TroupeRepository
import jakarta.persistence.EntityManager
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

/** A configured priority is a prefix; newly added roles follow the catalog's stable order. */
object DrawRolePriority {
    private val mapper = jacksonObjectMapper()

    fun decode(value: String): List<String> = mapper.readValue(value)
    fun encode(keys: List<String>): String = mapper.writeValueAsString(keys)

    fun resolve(catalog: GroupRoleCatalog, configured: List<String>): List<String> {
        val definitions = catalog.forEvent().definitions
        val defaults = RoleKeys.PRIORITY_ORDER.filter { it in definitions } +
            definitions.entries.filter { it.key !in RoleKeys.ALL }
                .sortedWith(compareBy({ it.value.position }, { it.key })).map { it.key }
        return (configured.filter { it in definitions } + defaults).distinct()
    }

    fun forEvent(troupe: TroupeEntity, offered: List<String>): List<String> =
        (resolve(troupe.roleCatalog, decode(troupe.drawRolePriority)) + offered)
            .distinct().filter { it in offered }
}

data class DrawSettingsRequest(val enabledByDefault: Boolean?, val rolePriority: List<String>)
data class DrawPriorityRole(val key: String, val label: String, val archived: Boolean)
data class DrawSettingsResponse(val enabledByDefault: Boolean, val roles: List<DrawPriorityRole>)

@Service
class GroupDrawSettingsService(
    private val troupes: TroupeRepository,
    private val access: TroupeAccessService,
    private val roles: GroupRoleCatalogService,
    private val jdbc: JdbcTemplate,
    private val entityManager: EntityManager,
    private val audit: AuditEventRecorder,
    private val spectaclesModuleService: com.hatcast.api.troupe.SpectaclesModuleService,
) {
    @Transactional(readOnly = true)
    fun get(id: UUID, principal: SessionUserPrincipal): DrawSettingsResponse {
        access.requireCanManageTroupe(principal, id)
        return response(load(id))
    }

    @Transactional
    fun update(id: UUID, request: DrawSettingsRequest, principal: SessionUserPrincipal): DrawSettingsResponse {
        access.requireCanManageTroupe(principal, id)
        spectaclesModuleService.requireEnabled(id)
        val enabledByDefault = request.enabledByDefault
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Renseigne le défaut de tirage.")
        val catalog = roles.lockCatalog(id).showRoles()
        val troupe = load(id)
        entityManager.refresh(troupe)
        if (request.rolePriority.distinct() != request.rolePriority ||
            request.rolePriority.any { it !in catalog.definitions }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Ordre des rôles invalide pour ce groupe.")
        }
        val before = response(troupe)
        val priority = DrawRolePriority.resolve(catalog, request.rolePriority)
        val after = DrawSettingsResponse(enabledByDefault, priority.map { key ->
            val role = catalog.requireRole(key)
            DrawPriorityRole(key, role.label, role.archived)
        })
        if (before != after) {
            jdbc.update("UPDATE troupes SET draw_enabled_default = ?, draw_role_priority = ? WHERE id = ?",
                enabledByDefault, DrawRolePriority.encode(priority), id)
            audit.record(AuditRecordRequest(
                actionType = AuditActionType.TROUPE_DRAW_SETTINGS_UPDATED,
                actorUserId = principal.userId, troupeId = id,
                before = mapOf("enabledByDefault" to before.enabledByDefault, "rolePriority" to before.roles.map { it.key }),
                after = mapOf("enabledByDefault" to after.enabledByDefault, "rolePriority" to after.roles.map { it.key }),
            ))
        }
        return after
    }

    private fun load(id: UUID): TroupeEntity = troupes.findById(id).orElseThrow {
        ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe inconnu")
    }

    private fun response(troupe: TroupeEntity): DrawSettingsResponse =
        DrawSettingsResponse(troupe.drawEnabledDefault,
            DrawRolePriority.resolve(troupe.roleCatalog.showRoles(), DrawRolePriority.decode(troupe.drawRolePriority)).map { key ->
                val role = troupe.roleCatalog.requireRole(key)
                DrawPriorityRole(key, role.label, role.archived)
            })
}

@RestController
@RequestMapping("/v1/troupes/{troupeId}/draw-settings")
class GroupDrawSettingsController(private val service: GroupDrawSettingsService) {
    @GetMapping
    fun get(@PathVariable troupeId: UUID, @AuthenticationPrincipal principal: SessionUserPrincipal) =
        service.get(troupeId, principal)

    @PutMapping
    fun update(@PathVariable troupeId: UUID, @RequestBody request: DrawSettingsRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal) = service.update(troupeId, request, principal)
}
