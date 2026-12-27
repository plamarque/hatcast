package com.hatcast.api.calendar

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import java.util.Base64

class CalendarCryptoTest {
    private val crypto = CalendarCrypto(Base64.getEncoder().encodeToString(ByteArray(32) { it.toByte() }))

    @Test
    fun `encrypts with a fresh nonce and authenticates ciphertext`() {
        val first = crypto.encrypt("sensitive-refresh-token")
        val second = crypto.encrypt("sensitive-refresh-token")
        assertNotEquals(first, second)
        assertFalse(first.contains("sensitive-refresh-token"))
        assertEquals("sensitive-refresh-token", crypto.decrypt(first))
        val tampered = Base64.getDecoder().decode(first).also { it[it.lastIndex] = (it.last().toInt() xor 1).toByte() }
        assertThrows(Exception::class.java) { crypto.decrypt(Base64.getEncoder().encodeToString(tampered)) }
    }

    @Test
    fun `refuses a missing or incorrectly sized key`() {
        assertThrows(IllegalStateException::class.java) { CalendarCrypto("").encrypt("token") }
        assertThrows(IllegalStateException::class.java) { CalendarCrypto("c2hvcnQ=").encrypt("token") }
    }
}
