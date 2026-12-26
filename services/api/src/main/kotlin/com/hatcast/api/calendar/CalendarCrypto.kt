package com.hatcast.api.calendar

import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/** AES-GCM: a fresh nonce is prepended to each authenticated ciphertext. */
@Component
class CalendarCrypto(@Value("\${hatcast.calendar.encryption-key:}") private val configuredKey: String) {
    private fun key(): SecretKeySpec {
        val bytes = try { Base64.getDecoder().decode(configuredKey) } catch (_: IllegalArgumentException) { ByteArray(0) }
        check(bytes.size == 32) { "Calendar encryption key must be a base64 encoded 256-bit key" }
        return SecretKeySpec(bytes, "AES")
    }

    fun isConfigured(): Boolean = try { key(); true } catch (_: Exception) { false }

    fun encrypt(value: String): String {
        val nonce = ByteArray(12).also { SecureRandom().nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key(), GCMParameterSpec(128, nonce))
        return Base64.getEncoder().encodeToString(nonce + cipher.doFinal(value.toByteArray(Charsets.UTF_8)))
    }

    fun decrypt(value: String): String {
        val bytes = Base64.getDecoder().decode(value)
        require(bytes.size > 28)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
        return String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8)
    }
}
