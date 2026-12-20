package com.hatcast.api.event.dto

import com.fasterxml.jackson.core.JsonParser
import com.fasterxml.jackson.core.JsonToken
import com.fasterxml.jackson.databind.DeserializationContext
import com.fasterxml.jackson.databind.JsonDeserializer
import com.fasterxml.jackson.databind.JsonMappingException
import com.fasterxml.jackson.databind.JsonNode
import com.hatcast.api.event.EventSchedule
import org.openapitools.jackson.nullable.JsonNullable
import java.time.Instant
import java.time.format.DateTimeParseException

/**
 * Distingue les trois cas pour un PATCH partiel : clé absente ([JsonNullable.undefined]),
 * `null` JSON explicite ([JsonNullable.of] null), valeur présente.
 */
class UpdateEventRequestDeserializer : JsonDeserializer<UpdateEventRequest>() {
    override fun deserialize(
        p: JsonParser,
        ctxt: DeserializationContext,
    ): UpdateEventRequest {
        val node: JsonNode = p.codec.readTree(p)
        if (!node.isObject) {
            throw JsonMappingException.from(p, "Corps JSON attendu : objet")
        }
        return UpdateEventRequest(
            eventTypeCatalogAware = node["eventTypeCatalogAware"]?.asBoolean() == true,
            participationMode = stringField(p, node, "participationMode"),
            title = stringField(p, node, "title"),
            startsAt = instantField(p, node, "startsAt"),
            schedule = when {
                !node.has("schedule") -> JsonNullable.undefined()
                node["schedule"].isNull -> JsonNullable.of(null)
                else -> JsonNullable.of(p.codec.treeToValue(node["schedule"], EventSchedule::class.java))
            },
            description = stringField(p, node, "description"),
            bookingUrl = stringField(p, node, "bookingUrl"),
            location = stringField(p, node, "location"),
            templateType = stringField(p, node, "templateType"),
            roleSlots = roleSlotsField(p, node, "roleSlots"),
            roleCapacities = roleSlotsField(p, node, "roleCapacities"),
            newWishes = node["newWishes"]?.let { value ->
                if (!value.isArray || value.any { !it.isObject }) throw JsonMappingException.from(p, "newWishes : tableau d’objets attendu")
                value.map { p.codec.treeToValue(it, NewWishOptionRequest::class.java) }
            }.orEmpty(),
            reusableWishKeys = node["reusableWishKeys"]?.let { value ->
                if (!value.isArray || value.any { !it.isTextual }) throw JsonMappingException.from(p, "reusableWishKeys : tableau de chaînes attendu")
                value.map { it.asText() }
            }.orEmpty(),
            renamedWishLabels = node["renamedWishLabels"]?.let { value ->
                if (!value.isObject || value.any { !it.isTextual }) throw JsonMappingException.from(p, "renamedWishLabels : objet de chaînes attendu")
                value.fields().asSequence().associate { it.key to it.value.asText() }
            }.orEmpty(),
            slug = stringField(p, node, "slug"),
            category = stringField(p, node, "category"),
        )
    }

    private fun roleSlotsField(
        p: JsonParser,
        node: JsonNode,
        name: String,
    ): JsonNullable<Map<String, Int>> {
        if (!node.has(name)) return JsonNullable.undefined()
        val v = node.get(name)
        if (v.isNull) return JsonNullable.of(null)
        if (!v.isObject) {
            throw JsonMappingException.from(p, "Champ « $name » : objet attendu")
        }
        val map = mutableMapOf<String, Int>()
        v.fields().forEachRemaining { (key, value) ->
            if (!value.isIntegralNumber || !value.canConvertToInt()) {
                throw JsonMappingException.from(p, "Champ « $name.$key » : entier attendu")
            }
            map[key] = value.asInt()
        }
        return JsonNullable.of(map)
    }

    private fun stringField(
        p: JsonParser,
        node: JsonNode,
        name: String,
    ): JsonNullable<String> {
        if (!node.has(name)) return JsonNullable.undefined()
        val v = node.get(name)
        if (v.isNull) return JsonNullable.of(null)
        if (!v.isTextual) {
            throw JsonMappingException.from(p, "Champ « $name » : chaîne attendue")
        }
        return JsonNullable.of(v.asText())
    }

    private fun instantField(
        p: JsonParser,
        node: JsonNode,
        name: String,
    ): JsonNullable<Instant> {
        if (!node.has(name)) return JsonNullable.undefined()
        val v = node.get(name)
        if (v.isNull) return JsonNullable.of(null)
        if (!v.isTextual) {
            throw JsonMappingException.from(p, "Champ « $name » : instant ISO-8601 attendu")
        }
        return try {
            JsonNullable.of(Instant.parse(v.asText()))
        } catch (_: DateTimeParseException) {
            throw JsonMappingException.from(p, "Champ « $name » : instant invalide")
        }
    }
}

/** JSON capacities are integers; Jackson's default numeric coercion would silently truncate decimal input. */
class StrictEventIntegerDeserializer : JsonDeserializer<Int>() {
    override fun deserialize(p: JsonParser, ctxt: DeserializationContext): Int {
        if (p.currentToken() != JsonToken.VALUE_NUMBER_INT) {
            throw JsonMappingException.from(p, "Entier attendu")
        }
        return p.intValue
    }
}
