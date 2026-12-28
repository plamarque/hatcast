package com.hatcast.api.advent

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.avatar.AvatarService
import java.awt.RenderingHints
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import javax.imageio.ImageIO
import kotlin.math.roundToInt
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.TroupeMembershipService
import com.hatcast.api.notification.UserPushSubscriptionService
import com.hatcast.api.notification.WebPushNotificationSender
import com.hatcast.api.notification.NotificationDeliveryStatus
import com.hatcast.api.notification.adventReminderPayload
import com.hatcast.api.notification.dto.RegisterPushSubscriptionRequest
import jakarta.validation.Valid
import org.springframework.core.env.Environment
import org.springframework.core.io.ByteArrayResource
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.*
import org.springframework.web.server.ResponseStatusException
import jakarta.servlet.http.HttpServletRequest
import java.nio.file.Files
import java.nio.file.LinkOption
import java.time.LocalDate
import java.util.Base64
import java.util.UUID
import java.security.MessageDigest
import java.util.concurrent.Semaphore

/** The member game exposes no simulated clock, reset or replay controls. */
@RestController
@RequestMapping("/v1/advent")
class AdventMemberController(
    private val environment: Environment,
    private val memberships: TroupeMembershipService,
    private val game: AdventMemberGame,
    private val editor: AdventQuizEditor,
    private val clock: AdventMemberClock,
    private val offlineRoot: AdventOfflineRoot,
    private val portraitStorage: AdventMemberPortraitStorage,
    private val pushSubscriptions: UserPushSubscriptionService,
    private val pushSender: WebPushNotificationSender,
    private val avatarService: AvatarService? = null,
) {
    private val racePortraitLimiter = AdventRacePortraitLimiter()
    private data class AdventAccess(val troupe: UUID, val guest: Boolean)

    data class ModuleSetting(val enabled: Boolean?)

    private fun configuredTroupe(): UUID? =
        runCatching { UUID.fromString(environment.getProperty("hatcast.advent.troupe-id", "")) }.getOrNull()

    private fun requireModuleAdmin(troupeId: UUID, principal: SessionUserPrincipal) {
        if (configuredTroupe() != troupeId) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        memberships.requireTroupeAdmin(principal.userId, troupeId)
    }

    @GetMapping("/module/{troupeId}")
    fun module(@PathVariable troupeId: UUID, @AuthenticationPrincipal principal: SessionUserPrincipal): ModuleSetting {
        requireModuleAdmin(troupeId, principal)
        return ModuleSetting(game.moduleEnabled())
    }

    @PutMapping("/module/{troupeId}")
    fun changeModule(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody body: ModuleSetting,
    ): ModuleSetting {
        requireModuleAdmin(troupeId, principal)
        game.setModuleEnabled(body.enabled ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST))
        return body
    }

    private fun authorize(principal: SessionUserPrincipal): AdventAccess {
        if (!game.moduleEnabled()) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val troupe = configuredTroupe() ?: throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        val role = memberships.adventParticipationRole(principal.userId, troupe)
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN)
        return AdventAccess(troupe, role == TroupeBaselineRole.EXTERNE)
    }
    private fun exclusions(): Set<UUID> = try {
        environment.getProperty("hatcast.advent.excluded-user-ids", "").split(',').map { UUID.fromString(it.trim()) }.toSet()
    } catch (_: IllegalArgumentException) { throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE) }

    private fun canControl(principal: SessionUserPrincipal, request: HttpServletRequest): Boolean {
        if (!clock.isolatedControlsAllowed()) return false
        val operators = try { exclusions() } catch (_: ResponseStatusException) { return false }
        if (operators.size != 2 || principal.userId !in operators) return false
        if (request.getSession(false)?.getAttribute("hatcast.auth.verified-email") != true) return false
        val profiles = environment.activeProfiles.toSet()
        val emails = if (profiles == setOf("cloud")) setOf("patrice.lamarque@gmail.com", "brousseau.ant@gmail.com") else
            environment.getProperty("hatcast.advent-test.allowed-emails", "").split(',').map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
        return emails.size == 2 && principal.email?.trim()?.lowercase() in emails && !authorize(principal).guest
    }

    /** Preview identity is separate from permission to operate the isolated test controls. */
    private fun canPreview(principal: SessionUserPrincipal, request: HttpServletRequest): Boolean {
        val operators = try { exclusions() } catch (_: ResponseStatusException) { return false }
        if (operators.size != 2 || principal.userId !in operators) return false
        if (request.getSession(false)?.getAttribute("hatcast.auth.verified-email") != true) return false
        val emails = environment.getProperty("hatcast.advent.preview-allowed-emails", "")
            .split(',').map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
        return emails.size == 2 && principal.email?.trim()?.lowercase() in emails && !authorize(principal).guest
    }

    // This capability is independent of preview/test mode and is checked for every operation.
    private fun canEdit(principal: SessionUserPrincipal, request: HttpServletRequest): Boolean = canPreview(principal, request)

    private fun requireEditor(principal: SessionUserPrincipal, request: HttpServletRequest) {
        authorize(principal)
        if (!canEdit(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    @GetMapping("/editor/days")
    fun editableQuizDays(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): Map<String, Any> {
        requireEditor(principal, request)
        val days = editor.editableDays(bonus)
        return mapOf("days" to days, "refreshAfterMs" to editor.refreshDelayMillis(days))
    }

    @GetMapping("/editor/{day}")
    fun editQuiz(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AdventQuizEditView {
        requireEditor(principal, request)
        return editor.read(day, bonus)
    }

    @PutMapping("/editor/{day}")
    fun saveQuiz(@PathVariable day: Int, @RequestBody body: AdventQuizEditRequest, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AdventQuizEditView {
        requireEditor(principal, request)
        return editor.save(day, body, bonus)
    }

    private fun activeMode(principal: SessionUserPrincipal, request: HttpServletRequest): Boolean {
        val requested = request.getHeader("X-Advent-Test-Mode") == "true"
        if (requested && !canControl(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return requested
    }

    private fun preview(principal: SessionUserPrincipal, request: HttpServletRequest): Boolean {
        val requested = request.getHeader("X-Advent-Preview") == "true"
        if (requested && (!canPreview(principal, request) || activeMode(principal, request) || request.getHeader("X-Advent-Simulated-Date") != null))
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return requested
    }

    private fun requireControl(principal: SessionUserPrincipal, request: HttpServletRequest): UUID {
        authorize(principal)
        if (!activeMode(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return try { UUID.fromString(request.getHeader("X-Advent-Test-Session")) } catch (_: Exception) { throw ResponseStatusException(HttpStatus.CONFLICT) }
    }

    private fun sessionFor(principal: SessionUserPrincipal, request: HttpServletRequest): UUID {
        activeMode(principal, request)
        return try { UUID.fromString(request.getHeader("X-Advent-Test-Session")) } catch (_: Exception) { throw ResponseStatusException(HttpStatus.CONFLICT) }
    }

    private fun simulated(principal: SessionUserPrincipal, request: HttpServletRequest): LocalDate? {
        val value = request.getHeader("X-Advent-Simulated-Date") ?: return null
        if (!activeMode(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val date = try { LocalDate.parse(value) } catch (_: Exception) { throw ResponseStatusException(HttpStatus.BAD_REQUEST) }
        if (date.isBefore(LocalDate.of(2026, 12, 1)) || date.isAfter(LocalDate.of(2027, 1, 15))) throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        return date
    }

    private fun requirePersonalContext(principal: SessionUserPrincipal, request: HttpServletRequest, membersOnly: Boolean = false): UUID {
        if (authorize(principal).guest && membersOnly) throw ResponseStatusException(HttpStatus.FORBIDDEN)
        if (request.getHeader("X-Advent-User") != principal.userId.toString()) throw ResponseStatusException(HttpStatus.CONFLICT)
        if (activeMode(principal, request) || request.getHeader("X-Advent-Simulated-Date") != null) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return sessionFor(principal, request)
    }

    @GetMapping("/entry")
    fun entry(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventMemberGame.EntryState {
        authorize(principal)
        return game.entry(principal.userId, null, simulated(principal, request))
    }

    @GetMapping("/reminder-preference")
    fun reminderPreference(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventReminderPreference {
        return AdventReminderPreference(game.reminderPreference(principal.userId, requirePersonalContext(principal, request)))
    }

    @PutMapping("/reminder-preference")
    fun setReminderPreference(@RequestBody body: AdventReminderPreferenceRequest, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventReminderPreference {
        return AdventReminderPreference(game.setReminderPreference(principal.userId, requirePersonalContext(principal, request), body.enabled, body.endpoint))
    }

    @PutMapping("/reminder-device")
    fun registerReminderDevice(@Valid @RequestBody body: RegisterPushSubscriptionRequest, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest) {
        game.reminderPreference(principal.userId, requirePersonalContext(principal, request))
        pushSubscriptions.registerAdventDevice(principal.userId, body, request.getHeader("User-Agent"))
    }

    @PostMapping("/reminder-device/status")
    fun reminderDeviceStatus(@RequestBody body: AdventReminderDevice, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, Boolean> {
        return mapOf("owned" to game.reminderDeviceOwned(principal.userId, requirePersonalContext(principal, request), body.endpoint))
    }

    @GetMapping("/personal-film")
    fun personalFilm(@AuthenticationPrincipal principal: SessionUserPrincipal,
                     request: HttpServletRequest): ResponseEntity<AdventMemberGame.PersonalFilm> {
        val session = requirePersonalContext(principal, request, membersOnly = true)
        if (preview(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val film = game.personalFilm(principal.userId, session) ?: return ResponseEntity.noContent().build()
        return ResponseEntity.ok(film)
    }

    @GetMapping("/personal-film/video", produces = ["video/mp4"])
    fun personalFilmVideo(@AuthenticationPrincipal principal: SessionUserPrincipal,
                          request: HttpServletRequest): ByteArrayResource {
        val session = requirePersonalContext(principal, request, membersOnly = true)
        if (preview(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return ByteArrayResource(game.personalFilmVideo(principal.userId, session))
    }

    private fun requireTestReminder(principal: SessionUserPrincipal, request: HttpServletRequest): Int {
        val session = requireControl(principal, request)
        if (request.getHeader("X-Advent-User") != principal.userId.toString()) throw ResponseStatusException(HttpStatus.CONFLICT)
        val date = simulated(principal, request) ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        if (date.year != 2026 || date.monthValue != 12 || date.dayOfMonth !in 1..24) throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        game.clockProjection(session, date)
        return date.dayOfMonth
    }

    @PutMapping("/test-reminder-device")
    fun registerTestReminderDevice(@Valid @RequestBody body: RegisterPushSubscriptionRequest, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest) {
        requireTestReminder(principal, request)
        pushSubscriptions.registerTestAdventDevice(principal.userId, body, request.getHeader("User-Agent"))
    }

    @PostMapping("/test-reminder")
    fun sendTestReminder(@Valid @RequestBody body: RegisterPushSubscriptionRequest, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, String> {
        val day = requireTestReminder(principal, request)
        val result = pushSender.sendTestAdventPush(principal.userId, body, adventReminderPayload(day, test = true))
        if (result.status != NotificationDeliveryStatus.SENT) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        return mapOf("status" to "accepted")
    }

    @GetMapping("/discovery")
    fun discovery(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventMemberGame.DiscoveryState {
        authorize(principal)
        return game.discovery(principal.userId, sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request))
    }

    @PostMapping("/discovery")
    fun discover(@RequestBody body: DiscoveryAttempt, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventCalendarResponse {
        authorize(principal)
        return game.discover(principal.userId, body.attemptId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request)) ?: throw ResponseStatusException(HttpStatus.CONFLICT)
    }

    @PostMapping("/entry/dismiss")
    fun dismiss(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest) {
        authorize(principal)
        game.dismiss(principal.userId, sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request))
    }

    private fun canPublishAwards(principal: SessionUserPrincipal, request: HttpServletRequest): Boolean =
        canPreview(principal, request) && principal.email?.trim()?.lowercase() == "patrice.lamarque@gmail.com"

    data class AwardsPublication(val published: Boolean, val filmId: UUID? = null)

    private fun requireFilmEditor(principal: SessionUserPrincipal, request: HttpServletRequest): UUID {
        authorize(principal)
        if (AdventParisTime.archived(clock.instant())) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        if (!canPublishAwards(principal, request) || preview(principal, request) || activeMode(principal, request) ||
            simulated(principal, request) != null) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return sessionFor(principal, request)
    }

    @PutMapping("/final-awards/film/{id}/{part}", consumes = ["application/octet-stream"])
    fun uploadFilm(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest,
                   @PathVariable id: UUID, @PathVariable part: Int, @RequestParam size: Int): Map<String, Any> {
        val session = requireFilmEditor(principal, request)
        val bytes = request.inputStream.readNBytes(FILM_BLOCK + 1)
        val film = game.uploadFilm(session, id, part, size, bytes)
        return if (film == null) mapOf("complete" to false) else mapOf("film" to film)
    }

    @PutMapping("/final-awards/film/{id}/previewed")
    fun previewedFilm(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest,
                      @PathVariable id: UUID): AdventMemberGame.Film =
        game.previewedFilm(requireFilmEditor(principal, request), id)

    @GetMapping("/final-awards/film/{id}", produces = ["video/mp4"])
    fun playFilm(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest,
                 response: jakarta.servlet.http.HttpServletResponse, @PathVariable id: UUID,
                 @RequestParam(defaultValue = "false") draft: Boolean,
                 @RequestParam(defaultValue = "false") download: Boolean) {
        authorize(principal)
        if (draft && !canPublishAwards(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val film = game.filmAccess(principal.userId, id, draft)
        val size = film.size.toLong()
        response.setHeader("Cache-Control", "private, no-store")
        response.setHeader("Accept-Ranges", "bytes")
        response.contentType = "video/mp4"
        if (download) response.setHeader("Content-Disposition", "attachment; filename=palmares-avent.mp4")
        val header = request.getHeader("Range")
        val range = if (header == null) null else try {
            org.springframework.http.HttpRange.parseRanges(header).single()
        } catch (_: RuntimeException) {
            response.setHeader("Content-Range", "bytes */$size")
            response.status = 416
            return
        }
        var position = range?.getRangeStart(size) ?: 0L
        val end = range?.getRangeEnd(size) ?: size - 1
        if (position > end || position >= size) {
            response.setHeader("Content-Range", "bytes */$size")
            response.status = 416
            return
        }
        if (range != null) {
            response.status = 206
            response.setHeader("Content-Range", "bytes $position-$end/$size")
        }
        // Cloud Run requires streaming for large HTTP/1 responses.
        if (end - position + 1 <= 8L * FILM_BLOCK) response.setContentLengthLong(end - position + 1)
        else response.flushBuffer()
        while (position <= end) {
            val block = game.filmBlock(id, (position / FILM_BLOCK).toInt())
            val offset = (position % FILM_BLOCK).toInt()
            val length = minOf(block.size - offset, (end - position + 1).toInt())
            response.outputStream.write(block, offset, length)
            position += length
        }
    }

    @PutMapping("/final-awards/publication")
    fun publishAwards(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest,
                      @RequestBody body: AwardsPublication): AwardsPublication {
        return AwardsPublication(game.publishAwards(requireFilmEditor(principal, request), body.published, body.filmId))
    }

    @GetMapping("/session")
    fun session(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, Any> {
        val access = authorize(principal)
        val capability = canControl(principal, request)
        simulated(principal, request)
        val editor = canPublishAwards(principal, request) && !AdventParisTime.archived(clock.instant())
        val published = game.awardsPublished()
        val film = if ((editor || published) && AdventParisTime.gameOpen(clock.instant())) game.film() else null
        return mapOf("testControls" to capability, "productionPreview" to canPreview(principal, request), "quizEditing" to canEdit(principal, request), "sessionId" to game.session(),
            "awardsPublished" to published, "canPublishAwards" to editor,
            "film" to (film ?: emptyMap<String, Any>()),
            "participationMode" to if (access.guest) "guest" else "member")
    }

    @GetMapping("/awards-preview")
    fun awardsPreview(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): ResponseEntity<ByteArray> {
        authorize(principal)
        if (!preview(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        if (request.getHeader("X-Advent-User") != principal.userId.toString()) throw ResponseStatusException(HttpStatus.CONFLICT)
        if (game.latestUnseen(principal.userId, sessionFor(principal, request), preview = true) != null)
            throw ResponseStatusException(HttpStatus.PRECONDITION_FAILED)
        val bytes = try { portraitStorage.readAwardsPreview(privateBucket()) }
            catch (_: Exception) { null } ?: throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        if (bytes.isEmpty()) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
            .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
            .header("X-Content-Type-Options", "nosniff")
            .body(bytes)
    }

    @GetMapping("/preview-capability")
    fun previewCapability(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, Boolean> {
        authorize(principal)
        return mapOf("productionPreview" to canPreview(principal, request))
    }

    @GetMapping("/entry/replay")
    fun prepareOpeningReplay(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventMemberGame.OpeningReplayPreparation {
        val session = requireControl(principal, request)
        if (request.getHeader("X-Advent-User") != principal.userId.toString()) throw ResponseStatusException(HttpStatus.CONFLICT)
        return game.prepareOpeningReplay(session)
    }

    @PostMapping("/entry/replay")
    fun replayOpening(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestBody body: OpeningReplayRequest) {
        val session = requireControl(principal, request)
        if (request.getHeader("X-Advent-User") != principal.userId.toString()) throw ResponseStatusException(HttpStatus.CONFLICT)
        game.replayOpening(principal.userId, session, body.date ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST))
    }

    @PostMapping("/session/reset")
    fun reset(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest) {
        val session = requireControl(principal, request)
        simulated(principal, request)
        game.reset(session)
    }

    @PostMapping("/doors/{day}/answer/replay")
    fun replay(@PathVariable day: Int, @RequestBody body: ReplayAnswer, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AnswerState {
        authorize(principal)
        val isPreview = preview(principal, request)
        if (isPreview && body.close) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val implicitFuture = !isPreview && canControl(principal, request) && !body.close && day in 1..24 && LocalDate.of(2026, 12, day).isAfter(game.today(sessionFor(principal, request), simulated(principal, request)))
        val session = if (isPreview || implicitFuture) sessionFor(principal, request) else requireControl(principal, request)
        return game.replay(principal.userId, day, body.replayToken ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), session, simulated(principal, request), body.close, isPreview, canControl(principal, request), bonus)
    }

    @GetMapping("/clock")
    fun date(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventMemberGame.ClockProjection {
        authorize(principal)
        return game.clockProjection(sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request))
    }

    @GetMapping("/christmas-matching")
    fun christmasMatching(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): ChristmasMatchingView {
        authorize(principal)
        val isPreview = preview(principal, request)
        return game.christmasMatching(principal.userId, sessionFor(principal, request),
            simulated(principal, request), isPreview)
    }

    @PostMapping("/christmas-matching")
    fun confirmChristmasMatching(@RequestBody body: ChristmasMatchingRequest, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): ChristmasMatchingView {
        authorize(principal)
        val isPreview = preview(principal, request)
        return game.confirmChristmasMatching(principal.userId, sessionFor(principal, request),
            simulated(principal, request), body.pairs, isPreview)
    }

    @GetMapping("/christmas-matching/portraits/{portrait}", produces = ["image/png"])
    fun christmasMatchingPortrait(@PathVariable portrait: UUID, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): ByteArray {
        authorize(principal)
        val isPreview = preview(principal, request)
        val ref = game.christmasMatchingPortrait(principal.userId, sessionFor(principal, request),
            simulated(principal, request), portrait, isPreview) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return avatarBytes(ref)?.let { runCatching { scaleAvatar(it) }.getOrNull() }
            ?: portraitBytes(ref) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    @GetMapping("/doors/{day}")
    fun door(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): FictionalQuiz {
        val access = authorize(principal)
        val quiz = (if (bonus) game.quiz(day, sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request), bonus = true, user = principal.userId)
            else game.quiz(day, sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request))) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return quizContent(day, quiz, principal, bonus, access.guest)
    }

    @GetMapping("/doors/{day}/answer")
    fun state(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AnswerState {
        authorize(principal)
        return game.state(principal.userId, day, activeMode(principal, request), sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request), bonus = bonus)
    }

    @PostMapping("/doors/{day}/answer")
    fun confirm(@PathVariable day: Int, @RequestBody body: MemberAnswer, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AnswerState {
        authorize(principal)
        return game.confirm(principal.userId, day, body.choice ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), body.attemptId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), activeMode(principal, request), sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request), bonus = bonus)
    }

    @PostMapping("/doors/{day}/answer/reconcile")
    fun reconcile(@PathVariable day: Int, @RequestBody(required = false) body: LateAccess?, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AnswerState {
        authorize(principal)
        return game.reconcile(principal.userId, day, activeMode(principal, request), sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request), lateAccess = body?.late == true, bonus = bonus)
    }

    @PostMapping("/doors/{day}/answer/reserve")
    fun reserve(@PathVariable day: Int, @RequestBody body: AnswerAttempt, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AnswerState {
        authorize(principal)
        return game.reserve(principal.userId, day, body.attemptId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), body.generation ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), activeMode(principal, request), sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request), bonus = bonus)
    }

    @GetMapping("/results/latest-unseen")
    fun latest(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): Map<String, AdventResult?> {
        authorize(principal)
        return mapOf("result" to game.latestUnseen(principal.userId, sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request)))
    }

    @GetMapping("/doors/{day}/result")
    fun result(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AdventResult {
        authorize(principal)
        return game.result(principal.userId, day, sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request), bonus = bonus) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    @GetMapping("/doors/{day}/result/votes")
    fun voteTotals(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AdventVoteTotals {
        val troupe = authorize(principal).troupe
        return game.voteTotals(principal.userId, troupe, day, sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), bonus = bonus)
    }

    @PostMapping("/doors/{day}/result/acknowledge")
    fun acknowledge(@PathVariable day: Int, @RequestBody body: AcknowledgeResult, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false) {
        authorize(principal)
        game.acknowledge(principal.userId, day, body.answerId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST), sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request), bonus = bonus)
    }

    @GetMapping("/calendar")
    fun calendar(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventCalendarResponse {
        authorize(principal)
        return game.calendar(principal.userId, sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request))
    }

    @GetMapping("/doors/{day}/history")
    fun history(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest, @RequestParam(defaultValue = "false") bonus: Boolean = false): AdventHistoryResponse {
        val access = authorize(principal)
        val read = game.history(principal.userId, day, sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), testFuture = canControl(principal, request), bonus = bonus)
        if (read.priorityResult != null) return AdventHistoryResponse(priorityResult = read.priorityResult)
        val history = read.history ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val quiz = history.quiz
        return AdventHistoryResponse(quizContent(day, quiz, principal, bonus, access.guest), history.falseChoice, history.result)
    }

    @GetMapping("/ranking")
    fun ranking(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): AdventRankingResponse {
        val access = authorize(principal)
        return game.ranking(principal.userId, access.troupe, exclusions(), activeMode(principal, request),
            sessionFor(principal, request), simulated(principal, request), preview = preview(principal, request), guest = access.guest)
    }

    @GetMapping("/final-awards")
    fun finalAwards(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): FinalAwardsResponse {
        val access = authorize(principal)
        if (preview(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return game.finalAwards(principal.userId, access.troupe, exclusions(), sessionFor(principal, request),
            simulated(principal, request), access.guest)
    }

    @GetMapping("/final-awards/portrait/{day}", produces = ["image/png"])
    fun finalAwardPortrait(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): ByteArray {
        authorize(principal)
        if (preview(principal, request)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val ref = game.finalAwardPortrait(principal.userId, day, sessionFor(principal, request),
            simulated(principal, request)) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return avatarBytes(ref)?.let { runCatching { scaleAvatar(it) }.getOrNull() }
            ?: portraitBytes(ref) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    @GetMapping("/calendar/portrait/{day}", produces = ["image/png"])
    fun calendarPortrait(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestParam(defaultValue = "false") bonus: Boolean = false): ByteArray {
        return racePortraitLimiter.run {
            authorize(principal)
            val ref = game.calendarPortrait(day, bonus) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
            preparedRacePortrait(ref)
                ?: avatarBytes(ref)?.let(::adventRaceThumbnail)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        }
    }

    @GetMapping("/ranking/portrait/{rider}", produces = ["image/png"])
    fun racePortrait(@PathVariable rider: UUID, @AuthenticationPrincipal principal: SessionUserPrincipal): ByteArray {
        val troupe = authorize(principal).troupe
        val ref = game.racePortrait(troupe, rider, exclusions()) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return racePortraitLimiter.run {
            preparedRacePortrait(ref)
                ?: avatarBytes(ref)?.let { runCatching { scaleAvatar(it) }.getOrNull() }
                ?: portraitBytes(ref)?.let(::adventRaceThumbnail) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        }
    }

    @GetMapping("/doors/{day}/bonus-elf-download", produces = ["image/png"])
    fun downloadBonusElf(@PathVariable day: Int, @AuthenticationPrincipal principal: SessionUserPrincipal): ResponseEntity<ByteArray> {
        authorize(principal)
        val ref = game.bonusElfDownload(principal.userId, day) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val bytes = giftIllustrationBytes(ref) ?: portraitBytes(ref) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG)
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=mon-lutin.png").body(bytes)
    }

    @PostMapping("/doors/{day}/portrait")
    fun adoptPortrait(
        @PathVariable day: Int,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        request: HttpServletRequest,
        @RequestParam(defaultValue = "false") bonus: Boolean = false,
    ): AdventPortraitReward {
        if (authorize(principal).guest) throw ResponseStatusException(HttpStatus.FORBIDDEN)
        val session = sessionFor(principal, request)
        val preview = preview(principal, request)
        if (activeMode(principal, request) || preview) {
            val quiz = game.quiz(day, session, simulated(principal, request), preview, canControl(principal, request), bonus, principal.userId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
            val content = quizContent(day, quiz, principal, bonus)
            if (!content.ownElf || content.genericElf) throw ResponseStatusException(HttpStatus.NOT_FOUND)
            return AdventPortraitReward(ADVENT_PORTRAIT_POINTS, simulated = true)
        }

        val avatars = avatarService ?: throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        val points = game.adoptPortrait(principal.userId, day, session, bonus) { ref ->
            val bytes = profilePortrait(ref) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
            avatars.uploadAvatar(principal.userId, bytes, MediaType.IMAGE_PNG_VALUE)
        }
        return AdventPortraitReward(points)
    }

    internal fun recoverProfilePortrait(user: com.hatcast.api.user.UserEntity): ByteArray? {
        val key = user.avatarUrl ?: return null
        val updated = user.avatarUpdatedAt ?: return null
        if (!key.startsWith("avatars/${user.id}/") || !key.endsWith(".png")) return null
        val ref = game.recoverablePortrait(user.id, key, updated) ?: return null
        return profilePortrait(ref)
    }

    private fun profilePortrait(ref: String): ByteArray? =
        avatarBytes(ref)?.let { runCatching { scaleAvatar(it) }.getOrNull() }
            ?: portraitBytes(ref)?.let(::cropPortrait)

    private fun cropPortrait(bytes: ByteArray): ByteArray {
        val image = bytes.inputStream().use(ImageIO::read)
            ?: throw ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY)
        val side = (minOf(image.width, image.height) * 0.7).roundToInt().coerceAtLeast(1)
        val x = ((image.width - side) / 2.0).roundToInt()
        val y = ((image.height - side) * 0.15).roundToInt()
        val size = minOf(side, 384)
        val avatar = BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB)
        val graphics = avatar.createGraphics()
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR)
            graphics.drawImage(image, 0, 0, size, size, x, y, x + side, y + side, null)
        } finally {
            graphics.dispose()
        }
        return ByteArrayOutputStream().use {
            ImageIO.write(avatar, "png", it)
            it.toByteArray()
        }
    }

    private fun scaleAvatar(bytes: ByteArray): ByteArray {
        val image = bytes.inputStream().use(ImageIO::read) ?: throw ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY)
        val scaled = BufferedImage(384, 384, BufferedImage.TYPE_INT_ARGB)
        val graphics = scaled.createGraphics()
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR)
            graphics.drawImage(image, 0, 0, 384, 384, null)
        } finally { graphics.dispose() }
        return ByteArrayOutputStream().use { ImageIO.write(scaled, "png", it); it.toByteArray() }
    }

    private fun quizContent(day: Int, quiz: AdventQuiz, principal: SessionUserPrincipal, bonus: Boolean, guest: Boolean = false): FictionalQuiz {
        val (portrait, generic) = image(quiz.portraitRef)
        val offline = "offline" in environment.activeProfiles
        if (offline && day == 1 && quiz.portraitRef == null &&
            quiz.name == if (bonus) "Lutin bonus fictif" else "Lutin fictif 1") {
            val own = !guest && !bonus && principal.email == "patrice@seed.improbots.test"
            val demoPortrait = if (bonus) "/advent/elf-celebration-v1.webp" else "/advent/welcome-elf-v1.webp"
            return FictionalQuiz(day, quiz.name, demoPortrait, quiz.statements, false, quiz.stories,
                ownElf = own, giftIllustration = demoPortrait.takeIf { own }, bonus = bonus)
        }

        // Gift illustrations can be supplied separately. Ownership uses the mapping
        // already provisioned for the Advent sleighs, including unranked members.
        val own = !guest && game.ownsElfPortrait(principal.userId, quiz.portraitRef)
        val gift = quiz.portraitRef?.takeIf { own }?.let(::giftIllustrationBytes)
            ?.let { "data:image/png;base64," + Base64.getEncoder().encodeToString(it) }
        val avatar = quiz.portraitRef?.let(::avatarBytes)?.let { runCatching { scaleAvatar(it) }.getOrNull() }
            ?.let { "data:image/png;base64," + Base64.getEncoder().encodeToString(it) }
        return FictionalQuiz(day, quiz.name, portrait, quiz.statements, generic, quiz.stories, own, gift, bonus, own && game.portraitAwarded(principal.userId), avatar)
    }

    private fun giftIllustrationBytes(portraitRef: String): ByteArray? {
        val giftRef = environment.getProperty("hatcast.advent.gift-illustrations", "").split(',')
            .map { it.trim().split('=', limit = 2) }
            .singleOrNull { it.size == 2 && it[0] == portraitRef }?.get(1)
        return giftRef?.takeIf { it.matches(Regex("[A-Za-z0-9_-]{1,251}[.]png")) }?.let(::portraitBytes)
    }

    private fun privateBucket(): String {
        val bucket = environment.getProperty("hatcast.advent.private-portrait-bucket", "impro-selector-avent-content-private").trim()
        if (!bucket.matches(Regex("[a-z0-9][a-z0-9._-]{1,221}[a-z0-9]"))) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        return bucket
    }

    private fun portraitBytes(ref: String): ByteArray? {
        val objectName = adventPortraitObject(ref)
        val profiles = environment.activeProfiles.toSet()
        return if ("offline" in profiles || "snapshot" in profiles) {
            val local = offlineRoot.worktreeRoot().resolve(".local")
            val directory = local.resolve("hatcast-avent-test")
            val path = directory.resolve(ref)
            if (!Files.isSymbolicLink(local) && !Files.isSymbolicLink(directory) && !Files.isSymbolicLink(path) &&
                Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS) && Files.size(path) <= 5_000_000) Files.readAllBytes(path) else null
        } else {
            val bucket = privateBucket()
            try {
                portraitStorage.read(bucket, objectName)
            } catch (_: Exception) { null }
        }
    }

    private fun avatarBytes(ref: String): ByteArray? {
        return portraitBytes(adventAvatarReference(ref))
    }

    private fun preparedRacePortrait(ref: String): ByteArray? {
        if (environment.activeProfiles.any { it == "offline" || it == "snapshot" }) return null
        return try { portraitStorage.readRaceThumbnail(privateBucket(), adventAvatarReference(ref)) }
        catch (_: Exception) { null }
    }

    private fun image(ref: String?): Pair<String, Boolean> {
        val bytes = ref?.let(::portraitBytes)
        val content = bytes ?: javaClass.getResourceAsStream("/advent/lutin-generique-net.png")!!.use { it.readBytes() }
        return ("data:image/png;base64," + Base64.getEncoder().encodeToString(content)) to (bytes == null)
    }
}

internal class AdventRacePortraitLimiter {
    private val permits = Semaphore(2, true)

    fun <T> run(block: () -> T): T {
        permits.acquire()
        try { return block() } finally { permits.release() }
    }
}
data class MemberAnswer(val choice: Int?, val attemptId: UUID?)

data class AdventReminderPreference(val enabled: Boolean)
data class AdventReminderPreferenceRequest(val enabled: Boolean, val endpoint: String? = null)
data class AdventReminderDevice(val endpoint: String)

data class AdventHistoryResponse(val quiz: FictionalQuiz? = null, val falseChoice: Int? = null, val result: AdventResult? = null, val priorityResult: AdventResult? = null)

data class LateAccess(val late: Boolean = false)

data class DiscoveryAttempt(val attemptId: UUID?)

// Database references remain filenames; never allow a path into the catalogue.
internal fun adventPortraitObject(ref: String): String {
    if (ref.length > 255 || !ref.matches(Regex("[A-Za-z0-9_-]+\\.png"))) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
    return "portraits/$ref"
}

internal fun adventAvatarReference(ref: String): String {
    adventPortraitObject(ref)
    val digest = MessageDigest.getInstance("SHA-256").digest(ref.toByteArray(Charsets.UTF_8))
        .joinToString("") { "%02x".format(it) }
    return "avatar-$digest.png"
}

internal const val AWARDS_PREVIEW_OBJECT = "previews/awards/2026-12-13T1937-paris-v2.html"

@org.springframework.stereotype.Component
class AdventMemberPortraitStorage(private val environment: Environment) {
    private val storage by lazy { com.google.cloud.storage.StorageOptions.getDefaultInstance().service }
    fun readAwardsPreview(bucket: String): ByteArray? {
        if (environment.activeProfiles.toSet() != setOf("cloud")) return null
        return read(bucket, AWARDS_PREVIEW_OBJECT)
    }

    fun read(bucket: String, objectName: String): ByteArray? {
        val blob = storage.get(bucket, objectName)
        return if (blob != null && blob.size <= 5_000_000) blob.getContent(com.google.cloud.storage.Blob.BlobSourceOption.generationMatch()) else null
    }

    fun readRaceThumbnail(bucket: String, avatarRef: String): ByteArray? {
        if (!avatarRef.matches(Regex("avatar-[0-9a-f]{64}\\.png"))) return null
        val source = storage.get(bucket, adventPortraitObject(avatarRef)) ?: return null
        val generation = source.generation ?: return null
        val thumbnail = storage.get(bucket, adventPortraitObject("race-${avatarRef.removeSuffix(".png")}-$generation.png")) ?: return null
        if (thumbnail.size > 1_000_000) return null
        val bytes = thumbnail.getContent(com.google.cloud.storage.Blob.BlobSourceOption.generationMatch())
        if (bytes.size < 24 || !bytes.copyOfRange(0, 8).contentEquals(byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10))) return null
        val header = java.nio.ByteBuffer.wrap(bytes, 16, 8)
        val width = header.int; val height = header.int
        return bytes.takeIf { width in 1..384 && height in 1..384 }
    }
}

data class OpeningReplayRequest(val date: LocalDate? = null)

data class AdventPortraitReward(val points: Int, val simulated: Boolean = false)
