package com.hatcast.api.audit

import org.springframework.stereotype.Service
import java.time.Instant
import java.util.UUID

data class AuditRecordRequest(
    val actionType: AuditActionType,
    val actorUserId: UUID?,
    val subjectUserId: UUID? = null,
    val subjectSeasonParticipantId: UUID? = null,
    val subjectEventParticipantId: UUID? = null,
    val troupeId: UUID? = null,
    val seasonId: UUID? = null,
    val eventId: UUID? = null,
    val before: Map<String, Any?>? = null,
    val after: Map<String, Any?>? = null,
    val metadata: Map<String, Any?>? = null,
)

@Service
class AuditEventRecorder(
    private val auditEventRepository: AuditEventRepository,
    private val troupeRepository: com.hatcast.api.troupe.TroupeRepository,
) {
    private fun snapshotRoleLabels(request: AuditRecordRequest): Map<String, Any?>? {
        val troupeId = request.troupeId ?: return request.metadata
        if (request.eventId == null) return request.metadata
        val roleKeys = buildSet<String> {
            for (snapshot in listOfNotNull(request.before, request.after, request.metadata)) {
                (snapshot["roleKey"] as? String)?.let(::add)
                (snapshot["roleKeys"] as? Collection<*>)?.filterIsInstance<String>()?.let(::addAll)
                (snapshot["roleSlots"] as? Map<*, *>)?.keys?.filterIsInstance<String>()?.let(::addAll)
                (snapshot["assignmentsByRole"] as? Map<*, *>)?.keys?.filterIsInstance<String>()?.let(::addAll)
            }
        }
        if (roleKeys.isEmpty()) return request.metadata
        val catalog = troupeRepository.findById(troupeId).orElse(null)?.roleCatalog ?: return request.metadata
        val labels = roleKeys.mapNotNull { key -> catalog.resolve(key)?.let { key to it.label } }.toMap()
        if (labels.isEmpty()) return request.metadata
        return request.metadata.orEmpty() + ("roleLabels" to labels)
    }

    fun record(request: AuditRecordRequest) {
        // Ordering-sensitive consumers (for example the post-unlock composition
        // deletion diff) need more precision than a civil-time audit display.
        val now = Instant.now()
        auditEventRepository.save(
            AuditEventEntity(
                occurredAt = now,
                actorUserId = request.actorUserId,
                subjectUserId = request.subjectUserId,
                subjectSeasonParticipantId = request.subjectSeasonParticipantId,
                subjectEventParticipantId = request.subjectEventParticipantId,
                actionType = request.actionType,
                troupeId = request.troupeId,
                seasonId = request.seasonId,
                eventId = request.eventId,
                beforeJson = request.before,
                afterJson = request.after,
                metadataJson = snapshotRoleLabels(request),
                createdAt = now,
            ),
        )
    }
}
