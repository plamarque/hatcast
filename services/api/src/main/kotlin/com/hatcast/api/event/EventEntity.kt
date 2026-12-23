package com.hatcast.api.event

import com.hatcast.api.season.SeasonEntity
import jakarta.persistence.Column
import jakarta.persistence.Convert
import jakarta.persistence.Entity
import jakarta.persistence.FetchType
import jakarta.persistence.Id
import jakarta.persistence.JoinColumn
import jakarta.persistence.ManyToOne
import jakarta.persistence.Table
import org.hibernate.annotations.DynamicUpdate
import org.hibernate.annotations.JdbcType
import org.hibernate.type.descriptor.jdbc.LocalDateJdbcType
import org.hibernate.type.descriptor.jdbc.LocalTimeJdbcType
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.util.UUID

@Entity
@DynamicUpdate
@Table(name = "events")
class EventEntity(
    @Id
    val id: UUID = UUID.randomUUID(),
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "season_id", nullable = false)
    val season: SeasonEntity,
    @Column(nullable = false, length = 255)
    var title: String,
    @Column(nullable = false, length = 128)
    var slug: String,
    @Column(columnDefinition = "TEXT")
    var description: String? = null,

    @Column(name = "booking_url", columnDefinition = "TEXT")
    var bookingUrl: String? = null,
    @Column(length = 512)
    var location: String? = null,
    @Column(name = "starts_at", nullable = false)
    var startsAt: Instant,
    @Column(nullable = false)
    var archived: Boolean = false,
    @Column(name = "template_type", nullable = false, length = 32)
    var templateType: String = EventTypes.DEFAULT_LEGACY,
    @Convert(converter = RoleSlotsJsonConverter::class)
    @Column(name = "role_slots", nullable = false, length = 4096)
    var roleSlots: Map<String, Int> = RoleTemplates.emptySlots(),
    /** Optional capacity per offered role for stage/training wishes (zero or absent = unlimited). */
    @Convert(converter = RoleSlotsJsonConverter::class)
    @Column(name = "role_capacities", nullable = false, length = 4096)
    var roleCapacities: Map<String, Int> = emptyMap(),
    @Column(name = "role_poll", nullable = false)
    var rolePoll: Boolean = false,
    @Column(name = "manual_selection", nullable = false)
    var manualSelection: Boolean = false,
    /** Global capacity for manual selection from simple availability. */
    @Column(name = "simple_team_capacity")
    var simpleTeamCapacity: Int? = null,
    @Column(name = "created_at", nullable = false)
    val createdAt: Instant = Instant.now(),
    @Column(name = "updated_at", nullable = false)
    var updatedAt: Instant = Instant.now(),
    /** Catégorie spectacle ; NULL = principal. */
    @Column(name = "category", length = 64)
    var category: String? = null,
    /** Legacy publication marker. Information mode never opens availability. */
    @Column(name = "availability_opened_at")
    var availabilityOpenedAt: Instant? = null,
    @Column(name = "public_title", length = 255)
    var publicTitle: String? = null,
    @Column(name = "public_description", columnDefinition = "TEXT")
    var publicDescription: String? = null,
    @Column(name = "public_location", length = 512)
    var publicLocation: String? = null,
    @Column(name = "public_starts_at")
    var publicStartsAt: Instant? = null,
    @Column(name = "public_ends_at")
    var publicEndsAt: Instant? = null,
    /** Historical events are shows with selection and draw enabled. */
    @Column(name = "event_nature", nullable = false, length = 32)
    var eventNature: String = "SHOW",
    @Column(name = "participation_mode", nullable = false, length = 32)
    var participationMode: String = "SELECTION",
    @Column(name = "draw_enabled", nullable = false)
    var drawEnabled: Boolean = true,
    @JdbcType(LocalDateJdbcType::class)
    @Column(name = "schedule_start_date")
    var scheduleStartDate: LocalDate? = null,
    @JdbcType(LocalTimeJdbcType::class)
    @Column(name = "schedule_start_time")
    var scheduleStartTime: LocalTime? = null,
    @JdbcType(LocalDateJdbcType::class)
    @Column(name = "schedule_end_date")
    var scheduleEndDate: LocalDate? = null,
    @JdbcType(LocalTimeJdbcType::class)
    @Column(name = "schedule_end_time")
    var scheduleEndTime: LocalTime? = null,
)
