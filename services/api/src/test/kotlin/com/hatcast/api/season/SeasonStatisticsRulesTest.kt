package com.hatcast.api.season

import com.hatcast.api.composition.EventCompositionDeclineEntity
import com.hatcast.api.composition.EventCompositionSlotEntity
import com.hatcast.api.composition.assignedParticipantId
import com.hatcast.api.composition.SlotParticipationStatus
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.RoleTemplates
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.util.UUID

class SeasonStatisticsRulesTest {
    private fun event(
        templateType: String,
        category: String? = null,
        roleSlots: Map<String, Int> = mapOf("player" to 6),
    ): EventEntity {
        val entity = mock<EventEntity>()
        whenever(entity.templateType).thenReturn(templateType)
        whenever(entity.category).thenReturn(category)
        whenever(entity.roleSlots).thenReturn(roleSlots)
        return entity
    }

    @Test
    fun `wildcard and multiple assignments or withdrawals count once per event and once per role`() {
        val participantId = UUID.randomUUID()
        val custom = "role_0000000009_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        val event = event("custom", roleSlots = mapOf("player" to 2, custom to 1, "mc" to 0))
        fun slot(role: String, status: SlotParticipationStatus) = EventCompositionSlotEntity(
            eventId = UUID.randomUUID(), roleKey = role, slotIndex = 0,
            seasonParticipantId = participantId, participationStatus = status,
        )
        val roleCounts = listOf("player", custom, "mc").associateWith { StatCountBucket() }
        val total = StatCountBucket()
        SeasonStatisticsRules.accumulateRoleCounts(roleCounts, total, event, participantId,
            available = true, requestedRoles = emptyList(), validated = true,
            slots = listOf(slot("player", SlotParticipationStatus.CONFIRMED), slot(custom, SlotParticipationStatus.CONFIRMED)),
            declines = emptyList())
        assertEquals(StatCountBucket(1, 1, 0), roleCounts.getValue("player"))
        assertEquals(StatCountBucket(1, 1, 0), roleCounts.getValue(custom))
        assertEquals(StatCountBucket(), roleCounts.getValue("mc"))
        assertEquals(StatCountBucket(1, 1, 0), total)
        // A second event, with two withdrawals, increments the overall withdrawal only once.
        SeasonStatisticsRules.accumulateRoleCounts(roleCounts, total, event, participantId,
            available = true, requestedRoles = emptyList(), validated = true,
            slots = listOf(slot("player", SlotParticipationStatus.DECLINED), slot(custom, SlotParticipationStatus.DECLINED)),
            declines = emptyList())
        assertEquals(StatCountBucket(1, 2, 1), roleCounts.getValue("player"))
        assertEquals(StatCountBucket(1, 2, 1), roleCounts.getValue(custom))
        assertEquals(StatCountBucket(), roleCounts.getValue("mc"))
        assertEquals(StatCountBucket(1, 2, 1), total)
    }

    @Test
    fun `withdrawn slot does not suppress another assigned slot of the same role`() {
        val participantId = UUID.randomUUID()
        val eventId = UUID.randomUUID()
        val roles = mapOf("player" to StatCountBucket())
        val total = StatCountBucket()
        SeasonStatisticsRules.accumulateRoleCounts(roles, total, event("custom", roleSlots = mapOf("player" to 2)),
            participantId, true, emptyList(), true,
            listOf(EventCompositionSlotEntity(eventId = eventId, roleKey = "player", slotIndex = 1,
                seasonParticipantId = participantId, participationStatus = SlotParticipationStatus.CONFIRMED)),
            listOf(EventCompositionDeclineEntity(eventId = eventId, roleKey = "player", slotIndex = 0,
                seasonParticipantId = participantId, eventParticipantId = null, declinedByUserId = participantId, declinedAt = java.time.Instant.now(), note = null)))
        assertEquals(StatCountBucket(1,1,1), roles.getValue("player"))
        assertEquals(StatCountBucket(1,1,1), total)
    }

    @Test
    fun `stat percent uses max effective dispos and selections`() {
        assertEquals(29, SeasonStatisticsRules.statPercent(2, 7, 0))
        assertEquals(100, SeasonStatisticsRules.statPercent(3, 2, 0))
        assertNull(SeasonStatisticsRules.statPercent(0, 0, 0))
    }

    @Test
    fun `effective dispos subtracts declines`() {
        assertEquals(5, SeasonStatisticsRules.effectiveDispos(7, 2))
        assertEquals(0, SeasonStatisticsRules.effectiveDispos(1, 3))
    }

    @Test
    fun `format stat export value matches V1 pattern`() {
        assertEquals("2/7 (29%)", SeasonStatisticsRules.formatStatExportValue(2, 7, 0))
        assertEquals("", SeasonStatisticsRules.formatStatExportValue(0, 0, 0))
        assertEquals("3", SeasonStatisticsRules.formatStatExportValue(3, 0, 0))
    }

    @Test
    fun `event matches column routes by format regardless of category`() {
        val localMatch = event("match")
        val awayMatch = event("match", category = "deplacements")
        val legacyDepl = event("deplacement")
        assertTrue(SeasonStatisticsRules.eventMatchesColumn(localMatch, "jeuMatch"))
        assertTrue(SeasonStatisticsRules.eventMatchesColumn(awayMatch, "jeuMatch"))
        assertFalse(SeasonStatisticsRules.eventMatchesColumn(legacyDepl, "jeuMatch"))
        assertTrue(SeasonStatisticsRules.eventMatchesColumn(legacyDepl, "jeuAutre"))
    }

    @Test
    fun `selection column for player uses format not deplacement band`() {
        assertEquals("jeuMatch", SeasonStatisticsRules.selectionColumnForRole(event("match"), "player"))
        assertEquals(
            "jeuMatch",
            SeasonStatisticsRules.selectionColumnForRole(event("match", category = "deplacements"), "player"),
        )
        assertEquals("jeuAutre", SeasonStatisticsRules.selectionColumnForRole(event("deplacement"), "player"))
        assertEquals("mc", SeasonStatisticsRules.selectionColumnForRole(event("deplacement"), "mc"))
    }

    @Test
    fun `column keys exclude deplacement band`() {
        assertFalse(SeasonStatisticsRules.COLUMN_KEYS.contains("deplacementJeu"))
        assertFalse(SeasonStatisticsRules.COLUMN_KEYS.contains("totalDeplacement"))
    }

    @Test
    fun `stat tooltip mentions declines when present`() {
        assertEquals("Aucune dispo dans cette catégorie", SeasonStatisticsRules.statTooltip(0, 0, 0))
        assertTrue(SeasonStatisticsRules.statTooltip(1, 4, 2).contains("désistement"))
    }

    @Test
    fun `month summary counts participations dispos and declines per validated event`() {
        val participantId = UUID.randomUUID()
        val bucket = StatCountBucket()
        val ev =
            event(
                "match",
                roleSlots = RoleTemplates.normalize(mapOf("player" to 6, "mc" to 1)),
            )
        val slot =
            mock<EventCompositionSlotEntity>().also {
                whenever(it.assignedParticipantId()).thenReturn(participantId)
                whenever(it.roleKey).thenReturn("player")
                whenever(it.participationStatus).thenReturn(SlotParticipationStatus.CONFIRMED)
            }
        val decline = mock<EventCompositionDeclineEntity>().also {
            whenever(it.seasonParticipantId).thenReturn(participantId)
            whenever(it.eventParticipantId).thenReturn(null)
            whenever(it.roleKey).thenReturn("mc")
        }

        SeasonStatisticsRules.accumulateMonthEventSummary(
            bucket = bucket,
            validated = true,
            participantId = participantId,
            slots = listOf(slot),
            declines = listOf(decline),
            event = ev,
            availableRoleKeys = listOf("player", "mc"),
        )

        assertEquals(1, bucket.selections)
        assertEquals(1, bucket.dispos)
        assertEquals(1, bucket.declines)
    }

    @Test
    fun `month summary skips non validated events`() {
        val bucket = StatCountBucket()
        SeasonStatisticsRules.accumulateMonthEventSummary(
            bucket = bucket,
            validated = false,
            participantId = UUID.randomUUID(),
            slots = emptyList(),
            declines = emptyList(),
            event = event("match"),
            availableRoleKeys = listOf("player"),
        )
        assertEquals(0, bucket.selections)
        assertEquals(0, bucket.dispos)
        assertEquals(0, bucket.declines)
    }
}
