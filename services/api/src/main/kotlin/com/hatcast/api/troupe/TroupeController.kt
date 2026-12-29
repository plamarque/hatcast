package com.hatcast.api.troupe

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.calendar.TroupeCalendarModule
import com.hatcast.api.calendar.CalendarModuleRequest
import com.hatcast.api.calendar.GoogleCalendarOAuth
import jakarta.servlet.http.HttpSession
import com.hatcast.api.troupe.dto.AddTroupeExterneRequest
import com.hatcast.api.troupe.dto.AddTroupeMemberRequest
import com.hatcast.api.troupe.dto.CreateTroupeRequest
import com.hatcast.api.troupe.dto.ConvertToExterneRequest
import com.hatcast.api.troupe.dto.MemberConversionContextDto
import com.hatcast.api.troupe.dto.MemberImportResultDto
import com.hatcast.api.troupe.dto.MembershipSummaryDto
import com.hatcast.api.troupe.dto.PagedTroupeMembersResponse
import com.hatcast.api.troupe.dto.TroupePortrait
import com.hatcast.api.troupe.dto.TroupeMemberAdminDto
import com.hatcast.api.troupe.dto.PublicTroupeDirectoryItemDto
import com.hatcast.api.troupe.dto.CategoryDeletePreviewDto
import com.hatcast.api.troupe.dto.CategoryDeleteResultDto
import com.hatcast.api.troupe.dto.CreateTroupeCategoryRequest
import com.hatcast.api.troupe.dto.TroupeCategoryDto
import com.hatcast.api.troupe.dto.UpdateTroupeCategoryLabelRequest
import com.hatcast.api.troupe.dto.TroupeListItemDto
import com.hatcast.api.troupe.dto.UpdateMyMembershipRequest
import com.hatcast.api.troupe.dto.UpdateTroupeMemberRequest
import com.hatcast.api.troupe.dto.UpdateTroupeRequest
import com.hatcast.api.user.UserImportService
import com.hatcast.api.user.dto.UserImportResultDto
import jakarta.validation.Valid
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.http.CacheControl
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile
import org.springframework.web.server.ResponseStatusException
import java.nio.charset.StandardCharsets
import java.util.UUID
import java.util.concurrent.TimeUnit

@RestController
@RequestMapping("/v1/troupes")
class TroupeController(
    private val membershipService: TroupeMembershipService,
    private val membershipLifecycleService: TroupeMembershipLifecycleService,
    private val troupeService: TroupeService,
    private val userImportService: UserImportService,
    private val troupeCategoryService: TroupeCategoryService,
    private val troupeAccess: TroupeAccessService,
    private val troupeLogoService: TroupeLogoService,
    private val publicTroupeService: PublicTroupeService,
    private val roleCatalogService: com.hatcast.api.role.GroupRoleCatalogService,
    private val spectaclesModuleService: SpectaclesModuleService,
    private val pollsModuleService: PollsModuleService,
    private val calendarModule: TroupeCalendarModule,
    private val calendarSync: com.hatcast.api.calendar.TroupeCalendarSync,
    private val calendarOAuth: GoogleCalendarOAuth,
) {
    /** Troupe(s) où l'utilisateur courant a une adhésion active. */
    @GetMapping
    fun listMyTroupes(
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): List<TroupeListItemDto> = membershipService.listActiveTroupesForUser(principal.userId)

    /** Contexte hub par slug pour membre ou invité lié (externe / participation). */
    @GetMapping("/by-slug/{slug}/context")
    fun resolveContextBySlug(
        @PathVariable slug: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeListItemDto = membershipService.resolveContextBySlug(slug, principal)

    /** Annuaire élargi pour Découvrir (session requise) : public + troupe Démo + autres troupes pour admin plateforme. */
    @GetMapping("/discover")
    fun listDiscoverTroupes(
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): List<PublicTroupeDirectoryItemDto> = publicTroupeService.listDiscoverForViewer(principal)

    /**
     * Crée une troupe et place l'utilisateur courant en administrateur actif (MIG-0).
     * Slug dérivé automatiquement du nom ; toute session authentifiée peut créer une troupe.
     */
    @PostMapping
    fun createTroupe(
        @Valid @RequestBody body: CreateTroupeRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): ResponseEntity<TroupeListItemDto> =
        ResponseEntity.status(HttpStatus.CREATED).body(troupeService.create(body, principal))

    /** Met à jour le nom affiché de la troupe (admin troupe ou plateforme). Le slug reste inchangé. */
    @PatchMapping("/{troupeId}")
    fun updateTroupe(
        @PathVariable troupeId: UUID,
        @Valid @RequestBody body: UpdateTroupeRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeListItemDto = troupeService.update(troupeId, body, principal)

    @PutMapping("/{troupeId}/spectacles-module")
    fun updateSpectaclesModule(
        @PathVariable troupeId: UUID,
        @RequestBody body: SpectaclesModuleRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): SpectaclesModuleResponse = spectaclesModuleService.update(troupeId, body, principal)

    @PutMapping("/{troupeId}/google-calendar-module")
    fun updateCalendarModule(
        @PathVariable troupeId: UUID,
        @RequestBody body: CalendarModuleRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ) = calendarModule.update(troupeId, principal, body.enabled)

    @GetMapping("/{troupeId}/google-calendar-module")
    fun calendarModuleStatus(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ) = calendarModule.status(troupeId, principal)

    @PostMapping("/{troupeId}/google-calendar-module/retry")
    fun retryCalendar(@PathVariable troupeId: UUID, @AuthenticationPrincipal principal: SessionUserPrincipal) =
        calendarSync.retry(principal, troupeId)

    @PostMapping("/{troupeId}/google-calendar-module/connect")
    fun authorizeCalendarWriter(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        session: HttpSession,
    ) = synchronized(session) {
        mapOf("url" to calendarOAuth.start(session, principal.userId, calendarModule.writerTarget(troupeId, principal)))
    }

    @PutMapping("/{troupeId}/polls-module")
    fun updatePollsModule(
        @PathVariable troupeId: UUID,
        @RequestBody body: PollsModuleRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): PollsModuleResponse = pollsModuleService.update(troupeId, body, principal)

    /** Logo bytes for active troupe members (includes troupes hidden from public directory). */
    @GetMapping("/{troupeId}/logo")
    fun getLogo(
        @org.springframework.web.bind.annotation.RequestParam(defaultValue = "light") theme: LogoTheme,
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): ResponseEntity<ByteArray> {
        troupeAccess.requireActiveMember(principal, troupeId)
        val content =
            troupeLogoService.readTroupeLogo(troupeId, theme == LogoTheme.dark)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return ResponseEntity
            .ok()
            .contentType(content.second)
            .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePrivate())
            .body(content.first)
    }

    @PostMapping("/{troupeId}/logo", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun uploadLogo(
        @org.springframework.web.bind.annotation.RequestParam(defaultValue = "light") theme: LogoTheme,
        @PathVariable troupeId: UUID,
        @RequestParam("file") file: MultipartFile,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeListItemDto {
        if (file.isEmpty) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Format non pris en charge.")
        }
        troupeAccess.requireCanManageTroupe(principal, troupeId)
        val troupe = troupeLogoService.uploadLogo(troupeId, file.bytes, file.contentType, theme == LogoTheme.dark)
        return membershipService.buildTroupeListItemForViewer(principal, troupe)
    }

    @DeleteMapping("/{troupeId}/logo")
    fun deleteLogo(
        @org.springframework.web.bind.annotation.RequestParam(defaultValue = "light") theme: LogoTheme,
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeListItemDto {
        troupeAccess.requireCanManageTroupe(principal, troupeId)
        val troupe = troupeLogoService.deleteLogo(troupeId, theme == LogoTheme.dark)
        return membershipService.buildTroupeListItemForViewer(principal, troupe)
    }

    /**
     * Rejoindre (ou réactiver) l'adhésion courante lorsque la troupe a `join_policy = OPEN`.
     * Les troupes démo inscrivent aussi le membre sur la saison active (roster).
     */
    @PostMapping("/{troupeId}/memberships/me")
    fun joinTroupe(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): MembershipSummaryDto {
        val membership = membershipService.selfJoin(principal.userId, troupeId)
        return MembershipSummaryDto.from(membership)
    }

    @GetMapping("/{troupeId}/roles")
    fun listRoles(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ) = roleCatalogService.list(troupeId, principal)

    @PostMapping("/{troupeId}/roles")
    fun createRole(
        @PathVariable troupeId: UUID,
        @RequestBody body: com.hatcast.api.role.GroupRoleLabelsRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ) = ResponseEntity.status(HttpStatus.CREATED).body(roleCatalogService.create(troupeId, body, principal))

    @PatchMapping("/{troupeId}/roles/{roleKey}")
    fun renameRole(
        @PathVariable troupeId: UUID,
        @PathVariable roleKey: String,
        @RequestBody body: com.hatcast.api.role.GroupRoleLabelsRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ) = roleCatalogService.rename(troupeId, roleKey, body, principal)

    @PostMapping("/{troupeId}/roles/{roleKey}/archive")
    fun archiveRole(
        @PathVariable troupeId: UUID,
        @PathVariable roleKey: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ) = roleCatalogService.archive(troupeId, roleKey, principal)

    @PatchMapping("/{troupeId}/choices/{key}")
    fun renameChoice(@PathVariable troupeId: UUID, @PathVariable key: String,
        @RequestBody body: com.hatcast.api.event.NewTypeChoiceRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal) = roleCatalogService.updateChoice(troupeId, key, body.label, principal)

    @PostMapping("/{troupeId}/choices/{key}/archive")
    fun archiveChoice(@PathVariable troupeId: UUID, @PathVariable key: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal) = roleCatalogService.updateChoice(troupeId, key, null, principal)

    @GetMapping("/{troupeId}/categories")
    fun listCategories(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): List<TroupeCategoryDto> = troupeCategoryService.listForTroupe(troupeId, principal)

    @PostMapping("/{troupeId}/categories")
    fun createCategory(
        @PathVariable troupeId: UUID,
        @Valid @RequestBody body: CreateTroupeCategoryRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): ResponseEntity<TroupeCategoryDto> =
        ResponseEntity
            .status(HttpStatus.CREATED)
            .body(troupeCategoryService.createCategory(troupeId, body, principal))

    @PatchMapping("/{troupeId}/categories/{slug}")
    fun updateCategoryLabel(
        @PathVariable troupeId: UUID,
        @PathVariable slug: String,
        @Valid @RequestBody body: UpdateTroupeCategoryLabelRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeCategoryDto = troupeCategoryService.updateLabel(troupeId, slug, body, principal)

    @GetMapping("/{troupeId}/categories/{slug}/delete-preview")
    fun categoryDeletePreview(
        @PathVariable troupeId: UUID,
        @PathVariable slug: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): CategoryDeletePreviewDto = troupeCategoryService.deletePreview(troupeId, slug, principal)

    @DeleteMapping("/{troupeId}/categories/{slug}")
    fun deleteCategory(
        @PathVariable troupeId: UUID,
        @PathVariable slug: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): CategoryDeleteResultDto = troupeCategoryService.deleteCategory(troupeId, slug, principal)

    @GetMapping("/{troupeId}/memberships/me")
    fun getMyMembership(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): MembershipSummaryDto {
        val membership =
            membershipService.getActiveMembershipForUser(principal.userId, troupeId)
                ?: throw ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Adhésion introuvable.",
                )
        return MembershipSummaryDto.from(membership)
    }

    @PatchMapping("/{troupeId}/memberships/me")
    @Deprecated("Use PATCH /v1/me/preferences.")
    fun updateMyMembership(
        @PathVariable troupeId: UUID,
        @Valid @RequestBody body: UpdateMyMembershipRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): MembershipSummaryDto =
        membershipService.updateMyMembership(principal.userId, troupeId, body)

    @GetMapping("/{troupeId}/portraits")
    fun listPortraits(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): List<TroupePortrait> = membershipService.listPortraits(troupeId, principal)

    @GetMapping("/{troupeId}/members")
    fun listMembers(
        @PathVariable troupeId: UUID,
        @RequestParam(defaultValue = "0") page: Int,
        @RequestParam(defaultValue = "25") size: Int,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): PagedTroupeMembersResponse = membershipService.listMembersForAdmin(troupeId, page, size, principal)

    @PostMapping("/{troupeId}/members")
    fun addMember(
        @PathVariable troupeId: UUID,
        @Valid @RequestBody body: AddTroupeMemberRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeMemberAdminDto = membershipService.addMemberByEmail(troupeId, body, principal)

    @PostMapping("/{troupeId}/externes")
    fun addExterne(
        @PathVariable troupeId: UUID,
        @Valid @RequestBody body: AddTroupeExterneRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeMemberAdminDto = membershipService.addExterne(troupeId, body, principal)

    @PatchMapping("/{troupeId}/members/{membershipId}")
    fun updateMember(
        @PathVariable troupeId: UUID,
        @PathVariable membershipId: UUID,
        @RequestBody body: UpdateTroupeMemberRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeMemberAdminDto = membershipService.updateMember(troupeId, membershipId, body, principal)

    @GetMapping("/{troupeId}/members/{membershipId}/conversion-context")
    fun getMemberConversionContext(
        @PathVariable troupeId: UUID,
        @PathVariable membershipId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): MemberConversionContextDto =
        membershipLifecycleService.getConversionContext(troupeId, membershipId, principal)

    @PostMapping("/{troupeId}/members/{membershipId}/convert-to-externe")
    fun convertMemberToExterne(
        @PathVariable troupeId: UUID,
        @PathVariable membershipId: UUID,
        @Valid @RequestBody body: ConvertToExterneRequest,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeMemberAdminDto =
        membershipLifecycleService.convertToExterne(troupeId, membershipId, body, principal)

    @PostMapping("/{troupeId}/members/{membershipId}/convert-to-member")
    fun convertExterneToMember(
        @PathVariable troupeId: UUID,
        @PathVariable membershipId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): TroupeMemberAdminDto =
        membershipLifecycleService.convertToMember(troupeId, membershipId, principal)

    @DeleteMapping("/{troupeId}/members/{membershipId}")
    fun deactivateMember(
        @PathVariable troupeId: UUID,
        @PathVariable membershipId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ) {
        membershipService.deactivateMember(troupeId, membershipId, principal)
    }

    @GetMapping("/{troupeId}/members/export", produces = ["text/csv"])
    fun exportMembers(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): ResponseEntity<ByteArray> {
        val csv = membershipService.exportActiveMembersCsv(troupeId, principal)
        return ResponseEntity
            .ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"troupe-members-$troupeId.csv\"")
            .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
            .body(csv.toByteArray(StandardCharsets.UTF_8))
    }

    @PostMapping("/{troupeId}/members/import", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun importMembers(
        @PathVariable troupeId: UUID,
        @RequestParam("file") file: MultipartFile,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): MemberImportResultDto {
        if (file.isEmpty) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le fichier CSV est vide.")
        }
        val content = file.bytes.toString(StandardCharsets.UTF_8)
        return membershipService.importMembersCsv(troupeId, content, principal)
    }

    @PostMapping("/{troupeId}/users/import", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun importUsers(
        @PathVariable troupeId: UUID,
        @RequestParam("file") file: MultipartFile,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): UserImportResultDto {
        if (file.isEmpty) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le fichier CSV est vide.")
        }
        val content = file.bytes.toString(StandardCharsets.UTF_8)
        return userImportService.importUsersCsv(troupeId, content, principal)
    }
}
