package com.hatcast.api.calendar

import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.*
import org.springframework.test.web.client.response.MockRestResponseCreators.*
import org.springframework.web.client.RestClient
import org.springframework.web.client.RestClientResponseException
import java.util.UUID

class GoogleTroupeCalendarTest {
    private val builder = RestClient.builder()
    private val server = MockRestServiceServer.bindTo(builder).build()
    private val google = GoogleTroupeCalendar(builder.build())
    private val base = "https://www.googleapis.com/calendar/v3/calendars/shared"
    private val event = UUID.fromString("12345678-1234-1234-1234-123456789abc")
    private val key = "12345678123412341234123456789abc"
    private val current = """{"id":"$key","etag":"v1","extendedProperties":{"private":{"hatcastEvent":"$event"}}}"""
    private val reader = """{"role":"reader","scope":{"type":"user","value":"member@example.test"}}"""
    private val rule = "$base/acl/user:member@example.test"

    @Test
    fun `creation uses a single private calendar with no guest list`() {
        server.expect(requestTo("https://www.googleapis.com/calendar/v3/calendars"))
            .andExpect(method(HttpMethod.POST)).andExpect(jsonPath("$.summary").value("HatCast · Troupe"))
            .andRespond(withSuccess("""{"id":"shared"}""", MediaType.APPLICATION_JSON))
        server.expect(requestTo("$base/events/$key")).andRespond(withResourceNotFound())
        server.expect(requestTo("$base/events")).andExpect(method(HttpMethod.POST))
            .andExpect(jsonPath("$.attendees").doesNotExist())
            .andExpect(jsonPath("$.extendedProperties.private.hatcastEvent").value(event.toString()))
            .andRespond(withSuccess(current, MediaType.APPLICATION_JSON))
        val calendar = google.create("token", "Troupe")
        google.event("token", calendar, event, mapOf("id" to key, "summary" to "Spectacle"))
        server.verify()
    }

    @Test
    fun `retries update a known event and an archive removes it`() {
        server.expect(requestTo("$base/events/$key")).andRespond(withSuccess(current, MediaType.APPLICATION_JSON))
        server.expect(requestTo("$base/events/$key")).andExpect(method(HttpMethod.PUT)).andExpect(header("If-Match", "v1"))
            .andRespond(withSuccess(current, MediaType.APPLICATION_JSON))
        server.expect(requestTo("$base/events/$key")).andRespond(withSuccess(current, MediaType.APPLICATION_JSON))
        server.expect(requestTo("$base/events/$key")).andExpect(method(HttpMethod.DELETE)).andExpect(header("If-Match", "v1")).andRespond(withNoContent())
        google.event("token", "shared", event, mapOf("id" to key, "summary" to "Nouvelle affiche"))
        google.event("token", "shared", event, null)
        server.verify()
    }

    @Test
    fun `reader grant is specific and withdrawal must be confirmed`() {
        server.expect(requestTo(rule)).andRespond(withResourceNotFound())
        server.expect(requestTo("$base/acl")).andExpect(method(HttpMethod.POST))
            .andExpect(jsonPath("$.role").value("reader")).andExpect(jsonPath("$.scope.type").value("user"))
            .andExpect(jsonPath("$.scope.value").value("member@example.test"))
            .andRespond(withSuccess(reader, MediaType.APPLICATION_JSON))
        server.expect(requestTo(rule)).andRespond(withSuccess(reader, MediaType.APPLICATION_JSON))
        server.expect(requestTo(rule)).andExpect(method(HttpMethod.DELETE)).andRespond(withNoContent())
        server.expect(requestTo(rule)).andRespond(withSuccess(reader, MediaType.APPLICATION_JSON))
        google.reader("token", "shared", "member@example.test", true)
        assertThrows(IllegalStateException::class.java) { google.reader("token", "shared", "member@example.test", false) }
        server.verify()
    }

    @Test
    fun `forbidden read never implies a missing event or grant`() {
        server.expect(requestTo("$base/events/$key")).andRespond(withStatus(HttpStatus.FORBIDDEN))
        server.expect(requestTo(rule)).andRespond(withStatus(HttpStatus.FORBIDDEN))
        assertThrows(RestClientResponseException::class.java) { google.event("token", "shared", event, mapOf("id" to key)) }
        assertThrows(RestClientResponseException::class.java) { google.reader("token", "shared", "member@example.test", false) }
        server.verify()
    }
}
