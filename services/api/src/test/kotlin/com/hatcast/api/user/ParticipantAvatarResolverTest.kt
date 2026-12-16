package com.hatcast.api.user

import com.hatcast.api.event.EventEntity
import com.hatcast.api.participant.EventParticipantEntity
import com.hatcast.api.participant.EventParticipantRepository
import com.hatcast.api.participant.SeasonParticipantEntity
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.season.SeasonEntity
import com.hatcast.api.troupe.TroupeEntity
import com.hatcast.api.troupe.TroupeMembershipEntity
import com.hatcast.api.troupe.TroupeMembershipStatus
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.time.Instant
import java.util.UUID

class ParticipantAvatarResolverTest {
    @Test
    fun `resolves direct and indirect users while excluding another event`() {
        val seasons = mock<SeasonParticipantRepository>()
        val events = mock<EventParticipantRepository>()
        val users = mock<UserRepository>()
        val now = Instant.parse("2026-12-01T10:00:00Z")
        val direct = UserEntity(avatarUrl = "direct", avatarUpdatedAt = now)
        val indirect = UserEntity(avatarUrl = "indirect", avatarUpdatedAt = now)
        val noAvatar = UserEntity()
        val membership = TroupeMembershipEntity(troupe = mock<TroupeEntity>(), user = indirect,
            status = TroupeMembershipStatus.ACTIVE, displayName = "Indirect")
        val season = mock<SeasonEntity>()
        val seasonIndirect = SeasonParticipantEntity(season = season, displayName = "Indirect", troupeMembership = membership)
        val seasonDirect = SeasonParticipantEntity(season = season, displayName = "Direct", user = direct, troupeMembership = membership)
        val seasonNoAvatar = SeasonParticipantEntity(season = season, displayName = "No avatar", user = noAvatar)
        val eventId = UUID.randomUUID()
        val event = mock<EventEntity>()
        val otherEvent = mock<EventEntity>()
        whenever(event.id).thenReturn(eventId)
        whenever(otherEvent.id).thenReturn(UUID.randomUUID())
        val viaSeason = EventParticipantEntity(event = event, displayName = "Via season", seasonParticipant = seasonIndirect)
        val directEvent = EventParticipantEntity(event = event, displayName = "Direct event", user = direct, seasonParticipant = seasonIndirect)
        val foreign = EventParticipantEntity(event = otherEvent, displayName = "Foreign", user = direct)
        val ids = setOf(seasonIndirect.id, seasonDirect.id, seasonNoAvatar.id, viaSeason.id, directEvent.id, foreign.id)
        whenever(seasons.findAllById(any())).thenReturn(listOf(seasonIndirect, seasonDirect, seasonNoAvatar))
        whenever(events.findAllById(any())).thenReturn(listOf(viaSeason, directEvent, foreign))
        whenever(users.findAllById(any())).thenReturn(listOf(direct, indirect, noAvatar))
        val result = ParticipantAvatarResolver(seasons, events, users).resolveByParticipantIds(eventId, ids)
        fun url(user: UserEntity) = "/v1/users/${user.id}/avatar?v=${now.toEpochMilli()}"
        assertEquals(url(indirect), result[seasonIndirect.id])
        assertEquals(url(direct), result[seasonDirect.id])
        assertEquals(url(indirect), result[viaSeason.id])
        assertEquals(url(direct), result[directEvent.id])
        assertNull(result[seasonNoAvatar.id])
        assertNull(result[foreign.id])
    }
}
