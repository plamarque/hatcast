package com.hatcast.api.calendar

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.event.EventRepository
import com.hatcast.api.event.EventEntity
import com.hatcast.api.troupe.TroupeEntity
import com.hatcast.api.season.SeasonEntity
import java.time.Instant
import com.hatcast.api.troupe.TroupeMembershipService
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.mockito.kotlin.*
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DataSourceTransactionManager
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

class TroupeCalendarSyncTest {
    private val database = EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build()
    private val jdbc = JdbcTemplate(database)
    private val troupe = UUID.randomUUID()
    private val admin = UUID.randomUUID()
    private val member = SessionUserPrincipal(UUID.randomUUID(), "member", null, null)
    private val memberships = mock<TroupeMembershipService>()
    private val module = mock<TroupeCalendarModule>()
    private val grants = mock<GoogleCalendarGrantStore>()
    private val provider = mock<GoogleTroupeCalendar>()
    private val oauth = mock<GoogleCalendarOAuth>()
    private val crypto = mock<CalendarCrypto>()
    private val events = mock<EventRepository>()
    private val sync = TroupeCalendarSync(jdbc, module, memberships, grants, mock(), oauth, crypto, provider,
        events, DataSourceTransactionManager(database), "https://example.test")
    private val email = "member@example.test"

    init {
        jdbc.execute("CREATE TABLE troupes (id UUID PRIMARY KEY, name TEXT, google_calendar_enabled BOOLEAN)")
        jdbc.execute("CREATE TABLE troupe_memberships (troupe_id UUID, user_id UUID, status TEXT, baseline_role TEXT)")
        jdbc.execute("CREATE TABLE troupe_google_calendar_grants (troupe_id UUID, admin_user_id UUID, account_subject TEXT, encrypted_refresh_token TEXT)")
        ResourceDatabasePopulator(ClassPathResource("db/migration/V129__troupe_calendar_sharing.sql")).execute(database)
        jdbc.update("INSERT INTO troupes VALUES (?, 'Troupe', TRUE)", troupe)
        jdbc.update("INSERT INTO troupe_memberships VALUES (?, ?, 'ACTIVE', 'TROUPE_ADMIN'), (?, ?, 'ACTIVE', 'MEMBER')", troupe, admin, troupe, member.userId)
        jdbc.update("INSERT INTO troupe_google_calendar_grants VALUES (?, ?, 'owner', 'cipher', TRUE)", troupe, admin)
        jdbc.update("INSERT INTO troupe_calendar_sync (troupe_id, owner_subject, sync_state) VALUES (?, 'owner', 'new')", troupe)
        whenever(module.sharingEnabled).thenReturn(true)
        whenever(crypto.decrypt("cipher")).thenReturn("refresh")
        whenever(oauth.writerToken("refresh")).thenReturn("access")
        whenever(provider.create("access", "Troupe")).thenReturn("calendar")
        whenever(grants.find(member.userId)).thenReturn(CalendarGrant("personal", email, "member", false))
        whenever(memberships.isActiveMember(member.userId, troupe)).thenReturn(true)
    }

    @AfterEach fun cleanup() = database.shutdown()

    @Test
    fun `unknown creation is never blindly repeated`() {
        whenever(provider.create("access", "Troupe")).thenThrow(IllegalStateException())
        sync.synchronize(CalendarChanged(troupe))
        sync.synchronize(CalendarChanged(troupe))
        verify(provider, times(1)).create("access", "Troupe")
        assertEquals("creation-unknown", jdbc.queryForObject("SELECT sync_state FROM troupe_calendar_sync", String::class.java))
    }

    @Test
    fun `only active full members can follow and departure never restores a failed withdrawal`() {
        sync.synchronize(CalendarChanged(troupe))
        assertThrows(ResponseStatusException::class.java) { sync.follow(member, UUID.randomUUID(), true) }
        jdbc.update("UPDATE troupe_memberships SET baseline_role = 'EXTERNE' WHERE user_id = ?", member.userId)
        assertThrows(ResponseStatusException::class.java) { sync.follow(member, troupe, true) }
        jdbc.update("UPDATE troupe_memberships SET baseline_role = 'MEMBER' WHERE user_id = ?", member.userId)
        assertEquals("reader", sync.follow(member, troupe, true).state)
        doThrow(IllegalStateException()).doNothing().whenever(provider).reader("access", "calendar", email, false)
        jdbc.update("UPDATE troupe_memberships SET status = 'INACTIVE' WHERE user_id = ?", member.userId)
        sync.synchronize(CalendarChanged(troupe, departedUser = member.userId))
        assertEquals("pending", jdbc.queryForObject("SELECT sync_state FROM troupe_calendar_sync", String::class.java))
        assertTrue(sync.follows(member.userId).isEmpty())
        jdbc.update("UPDATE troupe_memberships SET status = 'ACTIVE' WHERE user_id = ?", member.userId)
        assertEquals("removal-pending", sync.follows(member.userId).single().state)
        sync.synchronize(CalendarChanged(troupe))
        assertEquals("available", sync.follows(member.userId).single().state)
        verify(provider, times(1)).reader("access", "calendar", email, true)
        verify(provider, times(2)).reader("access", "calendar", email, false)
    }

    @Test
    fun `reconciliation spans past and current seasons and rechecks publication on late changes`() {
        val group = TroupeEntity(troupe, "Troupe", "troupe")
        fun show(slug: String, date: String) = EventEntity(
            season = SeasonEntity(id = UUID.randomUUID(), troupe = group, slug = slug, title = slug),
            title = "Spectacle", slug = "spectacle", startsAt = Instant.parse(date), availabilityOpenedAt = Instant.EPOCH,
        )
        val old = show("ancienne", "2020-06-15T18:00:00Z")
        val current = show("actuelle", "2026-06-15T18:00:00Z")
        whenever(events.publishedForCalendar(troupe)).thenReturn(listOf(old, current))
        sync.synchronize(CalendarChanged(troupe))
        verify(provider).event(eq("access"), eq("calendar"), eq(old.id), any())
        verify(provider).event(eq("access"), eq("calendar"), eq(current.id), any())
        assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM troupe_calendar_events", Int::class.java))
        whenever(events.publishedForCalendar(troupe, old.id)).thenReturn(emptyList(), emptyList(), listOf(old))
        sync.synchronize(CalendarChanged(troupe, old.id))
        sync.synchronize(CalendarChanged(troupe, old.id))
        verify(provider, times(1)).event("access", "calendar", old.id, null)
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM troupe_calendar_events", Int::class.java))
        sync.synchronize(CalendarChanged(troupe, old.id))
        verify(provider, times(2)).event(eq("access"), eq("calendar"), eq(old.id), any())
        verify(provider, times(1)).create("access", "Troupe")
    }

    @Test
    fun `disabled sharing never calls Google`() {
        whenever(module.sharingEnabled).thenReturn(false)
        sync.synchronize(CalendarChanged(troupe))
        assertThrows(ResponseStatusException::class.java) { sync.follow(member, troupe, true) }
        verifyNoInteractions(provider)
    }
}
