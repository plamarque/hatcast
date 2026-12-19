package com.hatcast.api.role

import com.fasterxml.jackson.core.type.TypeReference
import com.fasterxml.jackson.module.kotlin.jacksonObjectMapper
import jakarta.persistence.AttributeConverter
import jakarta.persistence.Converter

@Converter
class GroupRoleCatalogJsonConverter : AttributeConverter<GroupRoleCatalog, String> {
    private val mapper = jacksonObjectMapper()
    private val typeRef = object : TypeReference<Map<String, GroupRoleDefinition>>() {}

    override fun convertToDatabaseColumn(attribute: GroupRoleCatalog): String =
        mapper.writeValueAsString(attribute.definitions)

    override fun convertToEntityAttribute(dbData: String): GroupRoleCatalog =
        GroupRoleCatalog(mapper.readValue(dbData, typeRef))
}
