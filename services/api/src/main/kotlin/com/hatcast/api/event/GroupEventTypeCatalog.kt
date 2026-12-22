package com.hatcast.api.event

import com.fasterxml.jackson.core.type.TypeReference
import com.fasterxml.jackson.module.kotlin.jacksonObjectMapper
import jakarta.persistence.AttributeConverter
import jakarta.persistence.Converter
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException

data class GroupEventTypeDefinition(
    val position: Int,
    val label: String,
    val roleSlots: Map<String, Int>,
    val archived: Boolean = false,
    val nature: String = "SHOW",
    @get:com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    val choiceCapacities: Map<String, Int>? = null,
)

data class GroupEventTypeCatalog(val definitions: Map<String, GroupEventTypeDefinition>) {
    fun requireType(key: String, existingKey: String? = null): GroupEventTypeDefinition {
        val definition = definitions[key]
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Type inconnu dans ce groupe : $key")
        if (definition.archived && key != existingKey) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Type archivé dans ce groupe : $key")
        }
        return definition
    }

    fun requireForNature(key: String, nature: String, existingKey: String? = null): GroupEventTypeDefinition {
        val definition = requireType(key, existingKey)
        val ordinaryCompatibility = definition.nature != "SHOW" && nature != "SHOW" &&
            (definition.nature == "EVENT" || nature == "EVENT")
        if (definition.nature != nature && !ordinaryCompatibility) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce type n’appartient pas à cette nature d’événement.")
        }
        return definition
    }

    fun defaultType(): String =
        definitions[EventTypes.DEFAULT_CREATE]?.takeUnless { it.archived || it.nature != "SHOW" }?.let { EventTypes.DEFAULT_CREATE }
            ?: definitions.entries.filter { !it.value.archived && it.value.nature == "SHOW" && it.key != "survey" }.minByOrNull { it.value.position }?.key
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Aucun type actif dans ce groupe.")

    companion object {
        fun historicalDefaults() = GroupEventTypeCatalog(
            listOf(
                "cabaret" to "Cabaret", "longform" to "Long Form", "freeform" to "Free Form",
                "match" to "Match", "catch" to "Catch", "deplacement" to "Déplacement",
                "survey" to "Simple sondage", "custom" to "Autre",
            ).mapIndexed { position, (key, label) ->
                key to GroupEventTypeDefinition(position, label, RoleTemplates.slotsFor(key).filterValues { it > 0 })
            }.toMap(),
        )
    }
}

@Converter
class GroupEventTypeCatalogConverter : AttributeConverter<GroupEventTypeCatalog, String> {
    private val mapper = jacksonObjectMapper()
    private val type = object : TypeReference<Map<String, GroupEventTypeDefinition>>() {}
    override fun convertToDatabaseColumn(attribute: GroupEventTypeCatalog): String =
        mapper.writeValueAsString(attribute.definitions)
    override fun convertToEntityAttribute(dbData: String): GroupEventTypeCatalog =
        GroupEventTypeCatalog(mapper.readValue(dbData, type))
}
