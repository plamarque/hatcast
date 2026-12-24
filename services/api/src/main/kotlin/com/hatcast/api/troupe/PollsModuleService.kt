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

data class PollsModuleRequest(val enabled: Boolean? = null)
data class PollsModuleResponse(val enabled: Boolean)

@Service
class PollsModuleService(
    private val jdbc: JdbcTemplate,
    private val access: TroupeAccessService,
    private val audit: AuditEventRecorder,
) {
    /** Serializes consultation writes with module changes. */
    fun lockEnabled(id: UUID): Boolean = jdbc.query(
        "SELECT polls_enabled FROM troupes WHERE id = ? FOR UPDATE",
        { rs, _ -> rs.getBoolean(1) }, id,
    ).singleOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Association inconnue")

    fun requireEnabled(id: UUID, lock: Boolean = false) {
        val enabled = if (lock) lockEnabled(id) else jdbc.query(
            "SELECT polls_enabled FROM troupes WHERE id = ?",
            { rs, _ -> rs.getBoolean(1) }, id,
        ).singleOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Association inconnue")
        if (!enabled) throw ResponseStatusException(HttpStatus.FORBIDDEN, "Le module Sondages est désactivé pour cette association.")
    }

    @Transactional
    fun update(id: UUID, request: PollsModuleRequest, principal: SessionUserPrincipal): PollsModuleResponse {
        access.requireCanManageTroupe(principal, id)
        val enabled = request.enabled ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Renseigne l’état du module Sondages.")
        val before = lockEnabled(id)
        if (before != enabled) {
            jdbc.update("UPDATE troupes SET polls_enabled = ? WHERE id = ?", enabled, id)
            audit.record(AuditRecordRequest(
                actionType = AuditActionType.TROUPE_POLLS_MODULE_UPDATED,
                actorUserId = principal.userId, troupeId = id,
                before = mapOf("enabled" to before), after = mapOf("enabled" to enabled),
            ))
        }
        return PollsModuleResponse(enabled)
    }
}
