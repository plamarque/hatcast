package com.hatcast.api.calendar

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import org.mockito.kotlin.verify
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess
import org.springframework.http.MediaType
import org.springframework.mock.web.MockHttpSession
import org.springframework.web.client.RestClient
import org.springframework.web.util.UriComponentsBuilder
import java.util.Base64
import java.util.UUID

class GoogleCalendarOAuthTest {
    private val store = mock<GoogleCalendarGrantStore>()
    private val crypto = CalendarCrypto(Base64.getEncoder().encodeToString(ByteArray(32) { 1 }))
    private val oauth = GoogleCalendarOAuth("client", "secret", "https://example.test/v1/me/google-calendar/callback", store, crypto, RestClient.builder().build(), mock())

    @Test
    fun `successful consent persists the separately authorized Google account`() {
        val builder = RestClient.builder()
        val server = MockRestServiceServer.bindTo(builder).build()
        val flow = GoogleCalendarOAuth("client", "secret", "https://example.test/v1/me/google-calendar/callback", store, crypto, builder.build(), mock())
        val session = MockHttpSession()
        val user = UUID.randomUUID()
        whenever(store.saveIfCurrent(user, "refresh", "calendar@example.test", "other-google-account", 0L)).thenReturn(true)
        val state = UriComponentsBuilder.fromUriString(flow.start(session, user)).build().queryParams.getFirst("state")!!
        server.expect(requestTo("https://oauth2.googleapis.com/token")).andRespond(withSuccess("""{"access_token":"access","refresh_token":"refresh","scope":"openid https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.events.owned.readonly https://www.googleapis.com/auth/userinfo.email"}""", MediaType.APPLICATION_JSON))
        server.expect(requestTo("https://www.googleapis.com/oauth2/v3/userinfo")).andRespond(withSuccess("""{"sub":"other-google-account","email_verified":true,"email":"calendar@example.test"}""", MediaType.APPLICATION_JSON))
        assertTrue(flow.complete(session, user, state, "code"))
        verify(store).saveIfCurrent(user, "refresh", "calendar@example.test", "other-google-account", 0L)
        server.verify()
    }

    @Test
    fun `disconnect in another session prevents the outstanding callback from saving`() {
        val builder = RestClient.builder()
        val server = MockRestServiceServer.bindTo(builder).build()
        val flow = GoogleCalendarOAuth("client", "secret", "https://example.test/v1/me/google-calendar/callback", store, crypto, builder.build(), mock())
        val session = MockHttpSession()
        val user = UUID.randomUUID()
        whenever(store.oauthGeneration(user)).thenReturn(4L)
        whenever(store.saveIfCurrent(user, "refresh", "calendar@example.test", "google-sub", 4L)).thenReturn(false)
        val state = UriComponentsBuilder.fromUriString(flow.start(session, user)).build().queryParams.getFirst("state")!!
        server.expect(requestTo("https://oauth2.googleapis.com/token")).andRespond(withSuccess("""{"access_token":"access","refresh_token":"refresh","scope":"openid https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.events.owned.readonly https://www.googleapis.com/auth/userinfo.email"}""", MediaType.APPLICATION_JSON))
        server.expect(requestTo("https://www.googleapis.com/oauth2/v3/userinfo")).andRespond(withSuccess("""{"sub":"google-sub","email_verified":true,"email":"calendar@example.test"}""", MediaType.APPLICATION_JSON))
        assertFalse(flow.complete(session, user, state, "code"))
        verify(store).saveIfCurrent(user, "refresh", "calendar@example.test", "google-sub", 4L)
        server.verify()
    }

    @Test
    fun sharingRequiresExplicitAclScopeAndRejectsPartialConsent() {
        val builder = RestClient.builder()
        val server = MockRestServiceServer.bindTo(builder).build()
        val module = mock<TroupeCalendarModule>()
        val flow = GoogleCalendarOAuth("client", "secret", "https://example.test/callback", store, crypto, builder.build(), module)
        val session = MockHttpSession()
        val user = UUID.randomUUID()
        val target = CalendarWriterTarget(UUID.randomUUID(), 1L, "test", sharing = true)
        val url = flow.start(session, user, target)
        val query = UriComponentsBuilder.fromUriString(url).build().queryParams
        val scopes = java.net.URLDecoder.decode(query.getFirst("scope")!!, Charsets.UTF_8).split(" ")
        assertTrue("https://www.googleapis.com/auth/calendar.acls" in scopes)
        assertFalse("https://www.googleapis.com/auth/calendar" in scopes)
        server.expect(requestTo("https://oauth2.googleapis.com/token")).andRespond(withSuccess(
            """{"access_token":"access","refresh_token":"refresh","scope":"https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/userinfo.email"}""", MediaType.APPLICATION_JSON))
        assertFalse(flow.complete(session, user, query.getFirst("state"), "code"))
        org.mockito.kotlin.verifyNoInteractions(module)
        server.verify()
    }

    @Test
    fun writerConsentUsesOnlyAppCreatedCalendars() {
        val session = MockHttpSession()
        val user = UUID.randomUUID()
        val target = CalendarWriterTarget(UUID.randomUUID(), 1L, "test")
        val url = oauth.start(session, user, target)
        val scopes = java.net.URLDecoder.decode(url, Charsets.UTF_8)
        assertTrue(scopes.contains("calendar.app.created"))
        assertFalse(scopes.contains("calendar.acls"))
        assertFalse(scopes.contains("calendar.events.owned"))
        assertFalse(scopes.contains("calendar.freebusy"))
        org.mockito.kotlin.verifyNoInteractions(store)
    }

    @Test
    fun `authorization is bound to session user and state and is single use`() {
        val session = MockHttpSession()
        val user = UUID.randomUUID()
        val url = oauth.start(session, user)
        val query = UriComponentsBuilder.fromUriString(url).build().queryParams
        assertEquals("S256", query.getFirst("code_challenge_method"))
        val state = query.getFirst("state")!!
        assertFalse(oauth.complete(session, UUID.randomUUID(), state, "code"))
        assertFalse(oauth.complete(session, user, state, "code"))
        verify(store).oauthGeneration(user)
    }

    @Test
    fun `disconnect invalidates an outstanding callback`() {
        val session = MockHttpSession()
        val user = UUID.randomUUID()
        val state = UriComponentsBuilder.fromUriString(oauth.start(session, user)).build().queryParams.getFirst("state")!!
        oauth.clearSession(session)
        assertFalse(oauth.complete(session, user, state, "code"))
        verify(store).oauthGeneration(user)
    }

    @Test
    fun `cancellation clears state without saving credentials`() {
        val session = MockHttpSession()
        val user = UUID.randomUUID()
        val state = UriComponentsBuilder.fromUriString(oauth.start(session, user)).build().queryParams.getFirst("state")!!
        assertFalse(oauth.complete(session, user, state, null))
        assertFalse(oauth.complete(session, user, state, "code"))
        verify(store).oauthGeneration(user)
    }
}
