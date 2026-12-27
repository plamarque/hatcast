package com.hatcast.api.calendar

import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient
import org.springframework.web.client.RestClientResponseException
import org.springframework.web.util.UriComponentsBuilder
import java.net.URI
import java.util.UUID

@Component
class GoogleTroupeCalendar(@Qualifier("calendarRestClient") private val client: RestClient) {
    private val base = "https://www.googleapis.com/calendar/v3/calendars"

    private fun uri(vararg segments: String): URI =
        UriComponentsBuilder.fromUriString(base).pathSegment(*segments).build().encode().toUri()

    internal fun create(token: String, name: String): String {
        val body = client.post().uri(base).headers { it.setBearerAuth(token) }
            .body(mapOf("summary" to "HatCast · $name", "timeZone" to "Europe/Paris"))
            .retrieve().body(Map::class.java)
        return (body?.get("id") as? String)?.takeIf { it.isNotBlank() && it != "primary" } ?: error("Agenda non identifié")
    }

    private fun get(token: String, url: URI): Map<*, *>? = try {
        client.get().uri(url).headers { it.setBearerAuth(token) }.retrieve().body(Map::class.java)
            ?: error("Réponse Google vide")
    } catch (ex: RestClientResponseException) {
        if (ex.statusCode != HttpStatus.NOT_FOUND) throw ex
        null
    }

    internal fun reader(token: String, calendar: String, email: String, wanted: Boolean) {
        val rule = uri(calendar, "acl", "user:$email")
        val existing = get(token, rule)
        if (existing != null) {
            val scope = existing["scope"] as? Map<*, *>
            check(scope?.get("type") == "user" && scope["value"] == email && existing["role"] == "reader")
            if (!wanted) {
                client.delete().uri(rule).headers { it.setBearerAuth(token) }.retrieve().toBodilessEntity()
                check(get(token, rule) == null)
            }
        } else if (wanted) {
            val created = client.post().uri(uri(calendar, "acl")).headers { it.setBearerAuth(token) }
                .body(mapOf("role" to "reader", "scope" to mapOf("type" to "user", "value" to email)))
                .retrieve().body(Map::class.java)
            check(created?.get("role") == "reader" && (created["scope"] as? Map<*, *>)?.get("value") == email)
        }
    }

    internal fun event(token: String, calendar: String, id: UUID, projection: Map<String, Any>?) {
        val key = id.toString().replace("-", "")
        val url = uri(calendar, "events", key)
        val current = get(token, url)
        if (current != null) {
            check(current["id"] == key)
            val properties = current["extendedProperties"] as? Map<*, *>
            check((properties?.get("private") as? Map<*, *>)?.get("hatcastEvent") == id.toString())
        }
        if (projection == null) {
            if (current != null) {
                val etag = current["etag"] as? String ?: error("Version Google inconnue")
                client.delete().uri(url).header("If-Match", etag).headers { it.setBearerAuth(token) }
                    .retrieve().toBodilessEntity()
            }
            return
        }
        val payload = projection + ("extendedProperties" to mapOf("private" to mapOf("hatcastEvent" to id.toString())))
        val request = if (current == null) client.post().uri(uri(calendar, "events")) else {
            val etag = current["etag"] as? String ?: error("Version Google inconnue")
            client.put().uri(url).header("If-Match", etag)
        }
        val saved = request.headers { it.setBearerAuth(token) }.body(payload).retrieve().body(Map::class.java)
        check(saved?.get("id") == key)
    }
}
