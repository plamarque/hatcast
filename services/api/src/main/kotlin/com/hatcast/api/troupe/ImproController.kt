package com.hatcast.api.troupe

import com.fasterxml.jackson.databind.ObjectMapper
import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.auth.SessionUserPrincipal
import org.springframework.core.io.ClassPathResource
import org.springframework.http.CacheControl
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

data class ImproModuleRequest(val enabled: Boolean? = null)

@RestController
@RequestMapping("/v1/troupes/{troupeId}")
class ImproController(
    private val memberships: TroupeMembershipService,
    private val jdbc: JdbcTemplate,
    private val audit: AuditEventRecorder,
    mapper: ObjectMapper,
) {
    private val catalogue = ClassPathResource("impro-catalogue.json").inputStream.use { mapper.readTree(it) }

    @GetMapping("/impro-catalogue")
    fun catalogue(@PathVariable troupeId: UUID, @AuthenticationPrincipal principal: SessionUserPrincipal): ResponseEntity<*> {
        memberships.requireActiveMemberMembership(principal.userId, troupeId)
        if (!enabled(troupeId, lock = false)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Départs d’impro est désactivé pour cette troupe.")
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(catalogue)
    }

    @PutMapping("/impro-module")
    @Transactional
    fun update(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody request: ImproModuleRequest,
    ): Map<String, Boolean> {
        memberships.requireTroupeAdmin(principal.userId, troupeId)
        val enabled = request.enabled ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Renseigne l’état du module.")
        val before = enabled(troupeId, lock = true)
        if (before != enabled) {
            jdbc.update("UPDATE troupes SET impro_enabled = ? WHERE id = ?", enabled, troupeId)
            audit.record(AuditRecordRequest(
                actionType = AuditActionType.TROUPE_IMPRO_MODULE_UPDATED,
                actorUserId = principal.userId, troupeId = troupeId,
                before = mapOf("enabled" to before), after = mapOf("enabled" to enabled),
            ))
        }
        return mapOf("enabled" to enabled)
    }

    private fun enabled(id: UUID, lock: Boolean): Boolean {
        val sql = "SELECT impro_enabled FROM troupes WHERE id = ?" + if (lock) " FOR UPDATE" else ""
        return jdbc.query(sql, { rs, _ -> rs.getBoolean(1) }, id).singleOrNull()
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Troupe inconnue")
    }
}
