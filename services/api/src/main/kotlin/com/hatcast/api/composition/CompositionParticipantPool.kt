package com.hatcast.api.composition

import com.hatcast.api.availability.AvailabilityRoleRules
import com.hatcast.api.availability.AvailabilityStatusMapper
import com.hatcast.api.availability.EventAvailabilityIndex
import com.hatcast.api.availability.StoredAvailabilityStatus
import com.hatcast.api.participant.EventParticipantExclusionRepository
import com.hatcast.api.participant.EventParticipantRepository
import com.hatcast.api.participant.ParticipantStatus
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.text.sortedByFrenchDisplayName
import com.hatcast.api.troupe.TroupeMembershipStatus
import java.util.UUID

data class CompositionEligibleParticipant(
    val participantId: UUID,
    val userId: UUID?,
    val displayName: String,
    val source: CompositionParticipantSource,
)

object CompositionParticipantPool {
    fun loadEligibleParticipants(
        seasonId: UUID,
        eventId: UUID,
        seasonParticipantRepository: SeasonParticipantRepository,
        eventParticipantRepository: EventParticipantRepository,
        eventParticipantExclusionRepository: EventParticipantExclusionRepository,
        distinctUsers: Boolean = false,
    ): List<CompositionEligibleParticipant> {
        val seasonRows =
            seasonParticipantRepository
                .findActiveForSeasonWithAssociations(seasonId, ParticipantStatus.ACTIVE)
                .filter { row ->
                    row.troupeMembership == null ||
                        row.troupeMembership?.status == TroupeMembershipStatus.ACTIVE
                }
        val excluded =
            eventParticipantExclusionRepository
                .findByIdEventId(eventId)
                .map { it.id.seasonParticipantId }
                .toSet()
        val removedSeasonUserIds = seasonParticipantRepository.findRemovedUserIdsForSeason(seasonId).toSet()
        val byId = linkedMapOf<UUID, CompositionEligibleParticipant>()
        val seenUserIds = mutableSetOf<UUID>()
        val includedSeasonIds = mutableSetOf<UUID>()

        for (row in seasonRows) {
            if (row.id in excluded) {
                continue
            }
            includedSeasonIds.add(row.id)
            val user = row.user ?: row.troupeMembership?.user
            if (distinctUsers && user != null && user.id in seenUserIds) continue
            byId[row.id] =
                CompositionEligibleParticipant(
                    row.id,
                    user?.id,
                    row.displayName,
                    CompositionParticipantSource.SEASON,
                )
            user?.id?.let { seenUserIds.add(it) }
        }

        val eventRows =
            eventParticipantRepository.findActiveForEventWithAssociations(
                eventId,
                ParticipantStatus.ACTIVE,
            )
        for (row in eventRows) {
            val linkedSeasonId = row.seasonParticipant?.id
            if (linkedSeasonId != null && linkedSeasonId in includedSeasonIds) {
                continue
            }
            if (row.seasonParticipant?.status == ParticipantStatus.REMOVED) {
                continue
            }
            val userId = row.user?.id ?: if (distinctUsers) {
                row.seasonParticipant?.user?.id ?: row.seasonParticipant?.troupeMembership?.user?.id
            } else null
            if (userId != null && userId in seenUserIds) {
                continue
            }
            if (userId != null && userId in removedSeasonUserIds) {
                continue
            }
            byId[row.id] =
                CompositionEligibleParticipant(
                    row.id,
                    userId,
                    row.displayName,
                    CompositionParticipantSource.EVENT,
                )
            userId?.let { seenUserIds.add(it) }
        }

        return byId.values.sortedByFrenchDisplayName { it.displayName }
    }

    fun buildRolePool(
        eligible: List<CompositionEligibleParticipant>,
        availabilityIndex: EventAvailabilityIndex,
        roleKey: String,
        excluded: Set<UUID>,
    ): List<CompositionEligibleParticipant> =
        eligible.filter { row ->
            if (row.participantId in excluded) {
                return@filter false
            }
            val availability =
                availabilityIndex.forParticipant(row.participantId, row.userId)
                    ?: return@filter false
            if (availability.status != StoredAvailabilityStatus.AVAILABLE) {
                return@filter false
            }
            val apiStatus = AvailabilityStatusMapper.toApi(availability.status)
            AvailabilityRoleRules.isCandidateForRole(
                apiStatus,
                availability.roleKeys,
                roleKey,
            )
        }
}
