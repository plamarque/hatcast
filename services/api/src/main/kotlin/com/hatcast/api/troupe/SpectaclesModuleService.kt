package com.hatcast.api.troupe

import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.auth.SessionUserPrincipal
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

enum class GroupCreationProfile { ASSOCIATION, SHOW_TROUPE }

data class SpectaclesModuleRequest(val enabled: Boolean? = null)
data class SpectaclesModuleResponse(val enabled: Boolean)

@Service
class SpectaclesModuleService(
    private val jdbc: JdbcTemplate,
    private val access: TroupeAccessService,
    private val audit: AuditEventRecorder,
) {
    /** Serializes creation and specialized catalog writes with module changes. */
    fun lockEnabled(id: UUID): Boolean = jdbc.query(
        "SELECT spectacles_enabled FROM troupes WHERE id = ? FOR UPDATE",
        { rs, _ -> rs.getBoolean(1) }, id,
    ).singleOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Association inconnue")

    fun requireEnabled(id: UUID) {
        if (!lockEnabled(id)) throw ResponseStatusException(HttpStatus.FORBIDDEN, "Le module Spectacles est désactivé.")
    }

    @Transactional
    fun update(id: UUID, request: SpectaclesModuleRequest, principal: SessionUserPrincipal): SpectaclesModuleResponse {
        access.requireCanManageTroupe(principal, id)
        val enabled = request.enabled ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Renseigne l’état du module Spectacles.")
        val before = lockEnabled(id)
        if (before != enabled) {
            jdbc.update("UPDATE troupes SET spectacles_enabled = ? WHERE id = ?", enabled, id)
            audit.record(AuditRecordRequest(
                actionType = AuditActionType.TROUPE_SPECTACLES_MODULE_UPDATED,
                actorUserId = principal.userId, troupeId = id,
                before = mapOf("enabled" to before), after = mapOf("enabled" to enabled),
            ))
        }
        return SpectaclesModuleResponse(enabled)
    }
}
