package com.hatcast.api.calendar

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import java.util.UUID

/** Calendar writes serialize independently of HatCast availability and participation decisions. */
@Component
class CalendarUserLock(private val jdbc: JdbcTemplate) {
    fun acquire(userId: UUID) {
        var rows = jdbc.query("SELECT user_id FROM google_calendar_locks WHERE user_id = ? FOR UPDATE", { row, _ -> row.getObject(1) }, userId)
        if (rows.isEmpty()) {
            // Only first use takes the user lock; grant creation provisions this row before I/O.
            jdbc.queryForObject("SELECT id FROM users WHERE id = ? FOR UPDATE", UUID::class.java, userId)
            rows = jdbc.query("SELECT user_id FROM google_calendar_locks WHERE user_id = ? FOR UPDATE", { row, _ -> row.getObject(1) }, userId)
            if (rows.isEmpty()) {
                jdbc.update("INSERT INTO google_calendar_locks (user_id) VALUES (?)", userId)
            }
        }
    }
}
