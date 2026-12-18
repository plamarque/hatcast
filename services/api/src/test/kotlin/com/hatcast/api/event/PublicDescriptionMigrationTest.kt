package com.hatcast.api.event

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import java.sql.DriverManager

class PublicDescriptionMigrationTest {
    @Test
    fun `migration keeps the published text and saves the previous event description`() {
        DriverManager.getConnection("jdbc:h2:mem:public_description_migration;DB_CLOSE_DELAY=-1").use { db ->
            db.createStatement().use { sql ->
                sql.execute("CREATE TABLE events (id INT, description TEXT, public_description TEXT, public_title TEXT)")
                sql.execute("INSERT INTO events VALUES (1, 'Texte interne', 'Texte diffusé', 'Titre'), (2, 'Texte privé', NULL, NULL)")
                val migration = checkNotNull(javaClass.getResource("/db/migration/V106__unify_public_event_description.sql")).readText()
                sql.execute(migration)
                sql.executeQuery("SELECT description, public_description FROM events ORDER BY id").use { rows ->
                    rows.next()
                    assertEquals("Texte diffusé", rows.getString(1))
                    assertEquals("Texte interne", rows.getString(2))
                    rows.next()
                    assertEquals("Texte privé", rows.getString(1))
                    assertEquals(null, rows.getString(2))
                }
            }
        }
    }
}
