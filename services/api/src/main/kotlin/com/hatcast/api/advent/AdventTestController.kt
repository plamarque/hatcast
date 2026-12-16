package com.hatcast.api.advent

import com.hatcast.api.auth.SessionUserPrincipal
import jakarta.servlet.http.HttpServletRequest
import com.hatcast.api.troupe.TroupeMembershipService
import org.springframework.core.env.Environment
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.stereotype.Component
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import java.time.Instant
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.Paths
import java.util.UUID
import java.util.Base64
import javax.sql.DataSource

/** Fictional, read-only preview: the actual database and profiles must both be isolated. */
@RestController
@RequestMapping("/v1/advent-test")
class AdventTestController(
    private val environment: Environment,
    private val dataSource: DataSource,
    private val memberships: TroupeMembershipService,
    private val offlineRoot: AdventOfflineRoot,
    private val cloudImages: AdventPreviewImages,
    private val answers: AdventTestAnswers,
) {
    @GetMapping("/doors/{day}")
    fun door(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest? = null): FictionalQuiz {
        val cloudPreview = authorize(principal, request)
        answers.requireContentReady()
        val quiz = answers.quiz(day) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val (image, isGeneric) = previewImage(quiz.portraitRef, cloudPreview)
        return FictionalQuiz(day, quiz.name, image, quiz.statements, isGeneric, answers.revealedStories(day))
    }

    @GetMapping("/session")
    fun session(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, Any> {
        authorize(principal, request)
        return mapOf("sessionId" to answers.session(), "transitionRequired" to answers.transitionRequired())
    }

    @PostMapping("/session/reset")
    @Transactional
    fun reset(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest) {
        val cloud = authorize(principal, request)
        val operator = if (cloud) "patrice.lamarque@gmail.com" else environment.getProperty("hatcast.advent-test.operator-email", "").trim().lowercase()
        if (operator.isEmpty() || principal.email?.trim()?.lowercase() != operator) throw ResponseStatusException(HttpStatus.FORBIDDEN)
        answers.reset(sessionHeader(request))
    }

    private fun sessionHeader(request: HttpServletRequest): UUID = try {
        UUID.fromString(request.getHeader("X-Advent-Test-Session") ?: "")
    } catch (_: IllegalArgumentException) { throw ResponseStatusException(HttpStatus.BAD_REQUEST) }

    @GetMapping("/doors/{day}/answer")
    @Transactional
    fun state(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AnswerState {
        val received = request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return answers.state(principal.userId, day, received)
    }

    @PostMapping("/doors/{day}/answer")
    @Transactional
    fun confirm(@PathVariable day: Int, @RequestBody body: ConfirmAnswer, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AnswerState {
        val received = request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return answers.confirmReserved(principal.userId, day, body.choice ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), body.attemptId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), received)
    }

    @PostMapping("/doors/{day}/answer/reserve")
    @Transactional
    fun reserve(@PathVariable day: Int, @RequestBody body: AnswerAttempt, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AnswerState {
        val received = request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return answers.reserve(principal.userId, day, body.attemptId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), body.generation ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), received)
    }

    @PostMapping("/doors/{day}/answer/reconcile")
    @Transactional
    fun reconcile(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AnswerState {
        val received = request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return answers.reconcile(principal.userId, day, received)
    }

    @PostMapping("/doors/{day}/answer/replay")
    @Transactional
    fun replay(@PathVariable day: Int, @RequestBody body: ReplayAnswer, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AnswerState {
        val received = request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return answers.replay(principal.userId, day, body.replayToken ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), received)
    }

    @GetMapping("/results/latest-unseen")
    @Transactional
    fun latestUnseen(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, AdventResult?> {
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return mapOf("result" to answers.latestUnseen(principal.userId, request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()))
    }

    @GetMapping("/doors/{day}/result")
    @Transactional
    fun result(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventResult {
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return answers.result(principal.userId, day, request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    @PostMapping("/doors/{day}/result/acknowledge")
    @Transactional
    fun acknowledge(@PathVariable day: Int, @RequestBody body: AcknowledgeResult, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest) {
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        answers.acknowledge(principal.userId, day, body.answerId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now())
    }

    @GetMapping("/ranking")
    @Transactional
    fun ranking(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventRankingResponse {
        val cloud = authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        val troupe = if (cloud) UUID.fromString("8712db65-f7f8-4ffe-8ecd-f0d36be3e123") else
            UUID.fromString(environment.getProperty("hatcast.advent-test.troupe-id")!!)
        val receipt = request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()
        val priority = answers.latestUnseen(principal.userId, receipt)
        if (priority != null) return AdventRankingResponse(priorityResult = priority)
        val excludedIds = try {
            environment.getProperty("hatcast.advent-test.excluded-user-ids", "")
                .split(',').map { UUID.fromString(it.trim()) }.toSet()
        } catch (_: IllegalArgumentException) { throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE) }
        return AdventRankingResponse(ranking = answers.testRanking(principal.userId, troupe, receipt, excludedIds))
    }

    @GetMapping("/clock")
    @Transactional
    fun clock(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, String> {
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return mapOf("date" to answers.clockDate(request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()).toString())
    }

    @PostMapping("/clock/next-day")
    @Transactional
    fun advanceDay(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, String> {
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return mapOf("date" to answers.advanceDay(request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()).toString())
    }

    @PostMapping("/clock/previous-day")
    @Transactional
    fun previousDay(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, String> {
        authorize(principal, request)
        answers.requireSession(sessionHeader(request))
        answers.requireContentReady()
        return mapOf("date" to answers.previousDay(request.getAttribute("hatcast.advent.received-at") as? Instant ?: Instant.now()).toString())
    }

    private fun authorize(principal: SessionUserPrincipal, request: HttpServletRequest?): Boolean {
        val profiles = environment.activeProfiles.toSet()
        val cloudPreview = profiles == setOf("cloud") &&
            environment.getProperty("K_SERVICE") == "hatcast-v2-dev" &&
            environment.getProperty("GOOGLE_CLOUD_PROJECT") == "impro-selector" && isDevelopmentDatabase()
        val offlinePreview = "offline" in profiles && profiles.all { it == "offline" || it == "dev" } &&
            environment.getProperty("hatcast.advent-test.enabled") == "true" && isOfflineDatabase()
        if (!cloudPreview && !offlinePreview) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val troupeId = if (cloudPreview) UUID.fromString("8712db65-f7f8-4ffe-8ecd-f0d36be3e123") else try {
            UUID.fromString(environment.getProperty("hatcast.advent-test.troupe-id") ?: "")
        } catch (_: IllegalArgumentException) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
        }
        memberships.requireActiveMemberMembership(principal.userId, troupeId)
        val allowedEmails = if (cloudPreview) setOf("patrice.lamarque@gmail.com", "brousseau.ant@gmail.com") else
            environment.getProperty("hatcast.advent-test.allowed-emails", "")
                .split(',').map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
        val email = principal.email?.trim()?.lowercase()
        if (email == null || email !in allowedEmails || (request?.getSession(false)?.getAttribute("hatcast.auth.verified-email") != true))
            throw ResponseStatusException(HttpStatus.FORBIDDEN)
        return cloudPreview
    }

    // The validated database reference is a single safe filename; never serve a request path.
    private fun previewImage(file: String?, cloudPreview: Boolean): Pair<String, Boolean> {
        if (cloudPreview && file != null) {
            val image = cloudImages.read(file)
            if (image != null) return ("data:image/png;base64," + Base64.getEncoder().encodeToString(image)) to false
        }
        val root = offlineRoot.worktreeRoot().resolve(".local/hatcast-avent-test")
        val localDir = root.parent
        val path = file?.let { root.resolve(it) }
        val hasLocalImage = path != null && !Files.isSymbolicLink(localDir) && !Files.isSymbolicLink(root) &&
            !Files.isSymbolicLink(path) && Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS) &&
            Files.size(path) <= 5_000_000
        val bytes = if (hasLocalImage) {
            Files.readAllBytes(path!!)
        } else {
            javaClass.getResourceAsStream("/advent/lutin-generique-net.png")!!.use { it.readBytes() }
        }
        return ("data:image/png;base64," + Base64.getEncoder().encodeToString(bytes)) to !hasLocalImage
    }

    private fun isDevelopmentDatabase(): Boolean = try {
        val url = dataSource.connection.use { it.metaData.url }
        val uri = java.net.URI(url.removePrefix("jdbc:"))
        url.startsWith("jdbc:postgresql://") && uri.host in setOf(
            "ep-weathered-fog-al1law06.c-3.eu-central-1.aws.neon.tech",
            "ep-weathered-fog-al1law06-pooler.c-3.eu-central-1.aws.neon.tech",
        )
    } catch (_: Exception) { false }

    private fun isOfflineDatabase(): Boolean = try {
        val actual = dataSource.connection.use { it.metaData.url }
        val prefix = "jdbc:h2:file:"
        if (!actual.startsWith(prefix)) false else {
            val actualPath = Paths.get(actual.removePrefix(prefix).substringBefore(';')).toAbsolutePath().normalize()
            val expected = offlineRoot.worktreeRoot().resolve(".local/hatcast-offline/hatcast")
                .toAbsolutePath().normalize()
            val worktreeRoot = expected.parent.parent.parent
            val localDir = worktreeRoot.resolve(".local")
            val offlineDir = localDir.resolve("hatcast-offline")
            val databaseFile = offlineDir.resolve("hatcast.mv.db")
            actualPath == expected &&
                !Files.isSymbolicLink(localDir) && !Files.isSymbolicLink(offlineDir) &&
                !Files.isSymbolicLink(databaseFile) &&
                Files.isRegularFile(databaseFile, LinkOption.NOFOLLOW_LINKS)
        }
    } catch (_: Exception) { false }
}

data class FictionalQuiz(val day: Int, val name: String, val portrait: String, val statements: List<String>, val genericElf: Boolean, val stories: List<String?>? = null, val ownElf: Boolean = false, val giftIllustration: String? = null, val bonus: Boolean = false, val portraitAwarded: Boolean = false, val avatarPortrait: String? = null)

/** Images remain in private development storage and are never exposed as public assets. */
@Component
class AdventPreviewImages {
    fun read(file: String): ByteArray? = try {
        val blob = com.google.cloud.storage.StorageOptions.getDefaultInstance().service
            .get("impro-selector-avent-preview-private", file)
        if (blob != null && blob.size <= 5_000_000) blob.getContent() else null
    } catch (_: Exception) { null }
}

/** Resolve the worktree from the API process directory; never configured by the request. */
@Component
class AdventOfflineRoot {
    fun worktreeRoot() = Paths.get(System.getProperty("user.dir"), "../..").toAbsolutePath().normalize()
}

data class AcknowledgeResult(val answerId: UUID?)

data class AdventRankingResponse(val ranking: AdventRanking? = null, val priorityResult: AdventResult? = null, val final: Boolean? = null)
