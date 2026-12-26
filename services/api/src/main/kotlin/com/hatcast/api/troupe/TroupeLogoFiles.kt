package com.hatcast.api.troupe

import com.hatcast.api.avatar.AvatarStorage
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository

/** Logo bytes share the database transaction with the troupe's logo reference. */
@Repository
class TroupeLogoFiles(
    private val jdbc: JdbcTemplate,
    private val legacyStorage: AvatarStorage,
) {
    fun store(key: String, bytes: ByteArray) {
        jdbc.update("INSERT INTO troupe_logo_files (storage_key, image_bytes) VALUES (?, ?)", key, bytes)
    }

    fun read(key: String): ByteArray? =
        jdbc.query("SELECT image_bytes FROM troupe_logo_files WHERE storage_key = ?", { row, _ -> row.getBytes(1) }, key)
            .firstOrNull() ?: legacyStorage.read(key)

    fun delete(key: String) {
        // Legacy files may still be needed by another instance during a rolling deployment.
        jdbc.update("DELETE FROM troupe_logo_files WHERE storage_key = ?", key)
    }
}
