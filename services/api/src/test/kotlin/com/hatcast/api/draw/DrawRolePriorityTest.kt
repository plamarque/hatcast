package com.hatcast.api.draw

import com.hatcast.api.event.RoleKeys
import com.hatcast.api.role.GroupRoleCatalog
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

class DrawRolePriorityTest {
    @Test
    fun `historical roles precede custom roles in stable catalog order unless reordered`() {
        val historical = GroupRoleCatalog.historicalDefaults()
        val role = historical.requireRole("player")
        val first = "role_0000000010_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        val tied = "role_0000000010_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
        val last = "role_0000000011_cccccccccccccccccccccccccccccccc"
        val catalog = GroupRoleCatalog(historical.definitions + mapOf(
            last to role.copy(position = 11),
            tied to role.copy(position = 10, archived = true),
            first to role.copy(position = 10),
        ))
        assertEquals(RoleKeys.PRIORITY_ORDER + listOf(first, tied, last), DrawRolePriority.resolve(catalog, emptyList()))
        assertEquals(listOf(tied, "player") + RoleKeys.PRIORITY_ORDER.filter { it != "player" } + listOf(first, last),
            DrawRolePriority.resolve(catalog, listOf(tied, "player")))
    }
}
