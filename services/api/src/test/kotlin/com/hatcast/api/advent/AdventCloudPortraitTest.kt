package com.hatcast.api.advent

import com.google.cloud.storage.Blob
import com.google.cloud.storage.Storage
import com.google.cloud.storage.StorageOptions
import org.mockito.Mockito.mockStatic
import com.hatcast.api.support.TestAuthSupport
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.TroupeMembershipService
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.doReturn
import org.mockito.kotlin.mock
import org.mockito.kotlin.spy
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.springframework.mock.env.MockEnvironment
import org.springframework.mock.web.MockHttpServletRequest
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.util.Base64
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import javax.imageio.ImageIO

class AdventCloudPortraitTest {
    @Test fun `cloud preview reads only the measured generation of the approved object`() {
        val env = MockEnvironment().apply { setActiveProfiles("cloud") }
        val storage = mock<Storage>()
        val options = mock<StorageOptions>()
        val blob = mock<Blob>()
        val bytes = "fictional".toByteArray()
        whenever(options.service).thenReturn(storage)
        whenever(storage.get("private-bucket", "previews/awards/2026-12-13T1937-paris-v2.html")).thenReturn(blob)
        whenever(blob.size).thenReturn(bytes.size.toLong(), bytes.size.toLong(), 5_000_001L)
        whenever(blob.getContent(Blob.BlobSourceOption.generationMatch())).thenReturn(bytes)
            .thenThrow(com.google.cloud.storage.StorageException(412, "Generation changed"))
        mockStatic(StorageOptions::class.java).use { defaults ->
            defaults.`when`<StorageOptions> { StorageOptions.getDefaultInstance() }.thenReturn(options)
            val reader = AdventMemberPortraitStorage(env)
            assertArrayEquals(bytes, reader.readAwardsPreview("private-bucket"))
            assertThrows(com.google.cloud.storage.StorageException::class.java) { reader.readAwardsPreview("private-bucket") }
            assertNull(reader.readAwardsPreview("private-bucket"))
            defaults.verify({ StorageOptions.getDefaultInstance() }, org.mockito.Mockito.times(1))
        }
    }

    @Test fun `race portrait work is bounded and permits are released on failure`() {
        val limiter = AdventRacePortraitLimiter()
        val entered = CountDownLatch(2)
        val release = CountDownLatch(1)
        val thirdEntered = CountDownLatch(1)
        val pool = Executors.newFixedThreadPool(3)
        try {
            val first = (1..2).map {
                pool.submit { limiter.run { entered.countDown(); check(release.await(5, TimeUnit.SECONDS)) } }
            }
            assertTrue(entered.await(5, TimeUnit.SECONDS))
            val third = pool.submit { limiter.run { thirdEntered.countDown() } }
            assertFalse(thirdEntered.await(200, TimeUnit.MILLISECONDS))
            release.countDown()
            first.forEach { it.get(5, TimeUnit.SECONDS) }
            third.get(5, TimeUnit.SECONDS)
            assertEquals(0L, thirdEntered.count)
            assertThrows(IllegalStateException::class.java) { limiter.run { error("fixture") } }
            assertEquals("ok", limiter.run { "ok" })
        } finally {
            release.countDown()
            pool.shutdownNow()
        }
    }

    @Test fun `local profiles cannot load private awards from cloud storage`() {
        for (profile in listOf("offline", "e2e", "dev", "test")) {
            val environment = MockEnvironment().apply { setActiveProfiles(profile) }
            assertNull(AdventMemberPortraitStorage(environment).readAwardsPreview("private-bucket"))
        }
    }

    @Test fun `prepared race thumbnail is tied to current avatar generation`() {
        val storage = mock<Storage>()
        val options = mock<StorageOptions>()
        val source = mock<Blob>()
        val thumbnail = mock<Blob>()
        val avatar = adventAvatarReference("example.png")
        val expected = "portraits/race-${avatar.removeSuffix(".png")}-123.png"
        val bytes = ByteArrayOutputStream().also {
            ImageIO.write(BufferedImage(32, 32, BufferedImage.TYPE_INT_ARGB), "png", it)
        }.toByteArray()
        whenever(options.service).thenReturn(storage)
        whenever(storage.get("private-bucket", "portraits/$avatar")).thenReturn(source)
        whenever(source.generation).thenReturn(123L, 124L)
        whenever(storage.get("private-bucket", expected)).thenReturn(thumbnail)
        whenever(thumbnail.size).thenReturn(bytes.size.toLong())
        whenever(thumbnail.getContent(Blob.BlobSourceOption.generationMatch())).thenReturn(bytes)
        mockStatic(StorageOptions::class.java).use { defaults ->
            defaults.`when`<StorageOptions> { StorageOptions.getDefaultInstance() }.thenReturn(options)
            val reader = AdventMemberPortraitStorage(MockEnvironment())
            assertArrayEquals(bytes, reader.readRaceThumbnail("private-bucket", avatar))
            assertNull(reader.readRaceThumbnail("private-bucket", avatar))
        }
    }

    private fun memberService() = mock<TroupeMembershipService> {
        on { adventParticipationRole(any(), any()) } doReturn TroupeBaselineRole.MEMBER
    }

    @Test fun `historical portrait and door grant personal options only to the mapped member`() {
        val owner = TestAuthSupport.testPrincipal()
        val otherMember = TestAuthSupport.testPrincipal()
        val session = UUID.randomUUID()
        val env = MockEnvironment()
            .withProperty("hatcast.advent.troupe-id", UUID.randomUUID().toString())
            .withProperty("hatcast.advent.race-portraits", "${owner.userId}=elf.png")
            .withProperty("hatcast.advent.gift-illustrations", "elf.png=gift.png")
        val quiz = AdventQuiz("Fictional", "elf.png", listOf("A", "B", "C"), 0, null)
        val history = AdventHistoryRead(AdventHistory(quiz, null, 0))
        val game = spy(AdventMemberGame(mock(), mock(), mock(), env))
        org.mockito.Mockito.doReturn(true).`when`(game).moduleEnabled()
        doReturn(quiz).whenever(game).quiz(1, session)
        doReturn(history).whenever(game).history(owner.userId, 1, session)
        doReturn(history).whenever(game).history(otherMember.userId, 1, session)
        val storage = mock<AdventMemberPortraitStorage>()
        whenever(storage.read("impro-selector-avent-content-private", "portraits/elf.png")).thenReturn(byteArrayOf(1))
        whenever(storage.read("impro-selector-avent-content-private", "portraits/gift.png")).thenReturn(byteArrayOf(2))
        val controller = AdventMemberController(env, memberService(), game, mock(), mock(), mock(), storage, mock(), mock())
        val request = MockHttpServletRequest().apply { addHeader("X-Advent-Test-Session", session.toString()) }

        val ownerQuiz = requireNotNull(controller.history(1, owner, request).quiz)
        val otherQuiz = requireNotNull(controller.history(1, otherMember, request).quiz)
        assertTrue(ownerQuiz.ownElf)
        assertNotNull(ownerQuiz.giftIllustration)
        assertFalse(otherQuiz.ownElf)
        assertNull(otherQuiz.giftIllustration)
        assertFalse(otherQuiz.genericElf)
        assertEquals(ownerQuiz.portrait, otherQuiz.portrait)
        assertEquals(ownerQuiz, controller.door(1, owner, request))
        assertEquals(otherQuiz, controller.door(1, otherMember, request))
    }

    @Test fun `bonus elf download uses assigned gift and checks authorization before storage`() {
        val troupe = UUID.randomUUID()
        val principal = TestAuthSupport.testPrincipal()
        val memberships = memberService()
        val game = mock<AdventMemberGame>().also { whenever(it.moduleEnabled()).thenReturn(true) }
        val storage = mock<AdventMemberPortraitStorage>()
        val env = MockEnvironment().withProperty("hatcast.advent.troupe-id", troupe.toString())
            .withProperty("hatcast.advent.gift-illustrations", "elf.png=elf-with-gift.png")
        val controller = AdventMemberController(env, memberships, game, mock(), mock(), mock(), storage, mock(), mock())

        val denied = assertThrows(org.springframework.web.server.ResponseStatusException::class.java) {
            controller.downloadBonusElf(12, principal)
        }
        assertEquals(404, denied.statusCode.value())
        org.mockito.Mockito.verifyNoInteractions(storage)

        whenever(game.bonusElfDownload(principal.userId, 12)).thenReturn("elf.png")
        val bytes = byteArrayOf(1, 2, 3)
        whenever(storage.read("impro-selector-avent-content-private", "portraits/elf-with-gift.png")).thenReturn(bytes)
        val result = controller.downloadBonusElf(12, principal)

        org.mockito.Mockito.verify(memberships, org.mockito.Mockito.times(2)).adventParticipationRole(principal.userId, troupe)
        assertArrayEquals(bytes, result.body)
        assertEquals("mon-lutin.png", result.headers.contentDisposition.filename)
    }

    @Test fun `race returns a smaller transparent PNG for an authorized rider`() {
        val troupe = UUID.randomUUID()
        val rider = UUID.randomUUID()
        val excluded = setOf(UUID.randomUUID(), UUID.randomUUID())
        val principal = TestAuthSupport.testPrincipal()
        val memberships = memberService()
        val game = mock<AdventMemberGame>().also { whenever(it.moduleEnabled()).thenReturn(true) }
        val storage = mock<AdventMemberPortraitStorage>()
        val source = BufferedImage(1200, 800, BufferedImage.TYPE_INT_ARGB)
        val original = ByteArrayOutputStream()
        ImageIO.write(source, "png", original)
        whenever(game.racePortrait(troupe, rider, excluded)).thenReturn("example.png")
        whenever(storage.read("private-bucket", "portraits/example.png")).thenReturn(original.toByteArray())
        val env = MockEnvironment()
            .withProperty("hatcast.advent.troupe-id", troupe.toString())
            .withProperty("hatcast.advent.excluded-user-ids", excluded.joinToString(","))
            .withProperty("hatcast.advent.private-portrait-bucket", "private-bucket")
        val controller = AdventMemberController(env, memberships, game, mock(), mock(), mock(), storage, mock(), mock())

        val bytes = controller.racePortrait(rider, principal)
        val thumbnail = ImageIO.read(bytes.inputStream())

        verify(memberships).adventParticipationRole(principal.userId, troupe)
        assertEquals(192, thumbnail.width)
        assertEquals(128, thumbnail.height)
        assertTrue(bytes.size < original.size())
        assertEquals(0, thumbnail.getRGB(0, 0) ushr 24)
    }

    @Test fun `race uses the dedicated avatar only after checking rider eligibility`() {
        val troupe = UUID.randomUUID()
        val rider = UUID.randomUUID()
        val excluded = setOf(UUID.randomUUID(), UUID.randomUUID())
        val principal = TestAuthSupport.testPrincipal()
        val memberships = memberService()
        val game = mock<AdventMemberGame>().also { whenever(it.moduleEnabled()).thenReturn(true) }
        val storage = mock<AdventMemberPortraitStorage>()
        val image = BufferedImage(32, 32, BufferedImage.TYPE_INT_ARGB)
        image.setRGB(16, 16, 0xffff0000.toInt())
        val bytes = ByteArrayOutputStream().also { ImageIO.write(image, "png", it) }.toByteArray()
        whenever(game.racePortrait(troupe, rider, excluded)).thenReturn("example.png")
        whenever(storage.read("private-bucket", "portraits/${adventAvatarReference("example.png")}")).thenReturn(bytes)
        val env = MockEnvironment().withProperty("hatcast.advent.troupe-id", troupe.toString())
            .withProperty("hatcast.advent.excluded-user-ids", excluded.joinToString(","))
            .withProperty("hatcast.advent.private-portrait-bucket", "private-bucket")
        val controller = AdventMemberController(env, memberships, game, mock(), mock(), mock(), storage, mock(), mock())

        val result = ImageIO.read(controller.racePortrait(rider, principal).inputStream())
        assertEquals(384, result.width)
        assertEquals(0, result.getRGB(0, 0) ushr 24)
        verify(game).racePortrait(troupe, rider, excluded)
        verify(storage, org.mockito.Mockito.never()).read("private-bucket", "portraits/example.png")
    }

    @Test fun `calendar uses the square thumbnail and never loads the full length portrait`() {
        val game = mock<AdventMemberGame>().also { whenever(it.moduleEnabled()).thenReturn(true) }
        val storage = mock<AdventMemberPortraitStorage>()
        val env = MockEnvironment()
            .withProperty("hatcast.advent.troupe-id", UUID.randomUUID().toString())
            .withProperty("hatcast.advent.private-portrait-bucket", "private-bucket")
        val controller = AdventMemberController(env, memberService(), game, mock(), mock(), mock(), storage, mock(), mock())
        val member = TestAuthSupport.testPrincipal()
        val avatar = adventAvatarReference("elf.png")
        val thumbnail = byteArrayOf(1, 2, 3)
        whenever(game.calendarPortrait(1)).thenReturn("elf.png")
        whenever(storage.readRaceThumbnail("private-bucket", avatar)).thenReturn(thumbnail, null)
        assertArrayEquals(thumbnail, controller.calendarPortrait(1, member))
        assertThrows(org.springframework.web.server.ResponseStatusException::class.java) {
            controller.calendarPortrait(1, member)
        }
        verify(storage).read("private-bucket", "portraits/$avatar")
        verify(storage, org.mockito.Mockito.never()).read("private-bucket", "portraits/elf.png")
    }

    @Test fun `race serves a prepared thumbnail after authorization without reading original`() {
        val troupe = UUID.randomUUID()
        val rider = UUID.randomUUID()
        val excluded = setOf(UUID.randomUUID(), UUID.randomUUID())
        val game = mock<AdventMemberGame>().also { whenever(it.moduleEnabled()).thenReturn(true) }
        val storage = mock<AdventMemberPortraitStorage>()
        val bytes = byteArrayOf(1, 2, 3)
        whenever(game.racePortrait(troupe, rider, excluded)).thenReturn("example.png")
        whenever(storage.readRaceThumbnail("private-bucket", adventAvatarReference("example.png"))).thenReturn(bytes)
        val env = MockEnvironment().withProperty("hatcast.advent.troupe-id", troupe.toString())
            .withProperty("hatcast.advent.excluded-user-ids", excluded.joinToString(","))
            .withProperty("hatcast.advent.private-portrait-bucket", "private-bucket")
        val controller = AdventMemberController(env, memberService(), game, mock(), mock(), mock(), storage, mock(), mock())
        assertArrayEquals(bytes, controller.racePortrait(rider, TestAuthSupport.testPrincipal()))
        verify(game).racePortrait(troupe, rider, excluded)
        verify(storage, org.mockito.Mockito.never()).read(any(), any())
    }

    @Test fun `authorized door reads prefixed cloud object and returns its bytes`() {
        val troupe = UUID.randomUUID()
        val session = UUID.randomUUID()
        val memberships = memberService()
        val game = mock<AdventMemberGame>().also { whenever(it.moduleEnabled()).thenReturn(true) }
        val storage = mock<AdventMemberPortraitStorage>()
        val bytes = byteArrayOf(1, 2, 3)
        whenever(storage.read("private-bucket", "portraits/example.png")).thenReturn(bytes)
        whenever(game.quiz(1, session)).thenReturn(AdventQuiz("Fictional", "example.png", listOf("A", "B", "C"), 0, null))
        val env = MockEnvironment().withProperty("hatcast.advent.troupe-id", troupe.toString()).withProperty("hatcast.advent.private-portrait-bucket", "private-bucket")
        val controller = AdventMemberController(env, memberships, game, mock(), mock(), mock(), storage, mock(), mock())
        val principal = TestAuthSupport.testPrincipal()
        val request = MockHttpServletRequest().apply { addHeader("X-Advent-Test-Session", session.toString()) }
        val result = controller.door(1, principal, request)
        verify(memberships).adventParticipationRole(principal.userId, troupe)
        verify(storage).read("private-bucket", "portraits/example.png")
        assertFalse(result.genericElf)
        assertArrayEquals(bytes, Base64.getDecoder().decode(result.portrait.substringAfter(',')))
    }
    @Test fun `authorized door uses shared bucket by default`() {
        val troupe = UUID.randomUUID()
        val session = UUID.randomUUID()
        val game = mock<AdventMemberGame>().also { whenever(it.moduleEnabled()).thenReturn(true) }
        val storage = mock<AdventMemberPortraitStorage>()
        whenever(storage.read("impro-selector-avent-content-private", "portraits/example.png")).thenReturn(byteArrayOf(1))
        whenever(game.quiz(1, session)).thenReturn(AdventQuiz("Fictional", "example.png", listOf("A", "B", "C"), 0, null))
        val env = MockEnvironment().withProperty("hatcast.advent.troupe-id", troupe.toString())
        val controller = AdventMemberController(env, memberService(), game, mock(), mock(), mock(), storage, mock(), mock())
        val request = MockHttpServletRequest().apply { addHeader("X-Advent-Test-Session", session.toString()) }
        assertFalse(controller.door(1, TestAuthSupport.testPrincipal(), request).genericElf)
        verify(storage).read("impro-selector-avent-content-private", "portraits/example.png")
    }

    @Test fun `missing mapped portrait falls back without losing owner access`() {
        val troupe = UUID.randomUUID()
        val session = UUID.randomUUID()
        val principal = TestAuthSupport.testPrincipal()
        val game = mock<AdventMemberGame>().also { whenever(it.moduleEnabled()).thenReturn(true) }
        whenever(game.quiz(1, session)).thenReturn(AdventQuiz("Fictional", "missing.png", listOf("A", "B", "C"), 0, null))
        whenever(game.ownsElfPortrait(principal.userId, "missing.png")).thenReturn(true)
        val env = MockEnvironment().withProperty("hatcast.advent.troupe-id", troupe.toString())
        val controller = AdventMemberController(env, memberService(), game, mock(), mock(), mock(), mock(), mock(), mock())
        val request = MockHttpServletRequest().apply { addHeader("X-Advent-Test-Session", session.toString()) }

        val result = controller.door(1, principal, request)

        assertTrue(result.genericElf)
        assertTrue(result.ownElf)
        assertTrue(result.portrait.startsWith("data:image/png;base64,"))
        assertNull(result.giftIllustration)
    }

}
