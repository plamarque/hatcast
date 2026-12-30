import { ParticipantApiService } from '../../core/participants/participant-api.service'
import { EventApiService } from '../../core/events/event-api.service'
import { themedLogo } from '../../core/troupes/themed-logo'
import { BreakpointObserver } from '@angular/cdk/layout'
import { Component, TemplateRef, computed, effect, inject, OnDestroy, OnInit, signal } from '@angular/core'
import { MatBottomSheet, MatBottomSheetModule } from '@angular/material/bottom-sheet'
import { MatButtonModule } from '@angular/material/button'
import { MatDialog, MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar'
import { MatTabsModule } from '@angular/material/tabs'
import { MatTooltipModule } from '@angular/material/tooltip'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { distinctUntilChanged, map } from 'rxjs/operators'
import { Subscription } from 'rxjs'
import { toSignal } from '@angular/core/rxjs-interop'

import { AuthApiService, type UserSummary } from '../../core/auth/auth-api.service'
import { MePreferencesApiService } from '../../core/account/me-preferences-api.service'
import type { MemberGender } from '../../core/account/member-gender'
import { AvailabilityApiService } from '../../core/availability/availability-api.service'
import { eventPublicThumbnailPath } from '../../shared/public-thumbnail/public-thumbnail-panel'
import type { AvailabilityStatus } from '../../core/availability/availability-status'
import { CompositionApiService } from '../../core/composition/composition-api.service'
import { canEditSeasonEvents } from '../../core/permissions/organizer-permissions'
import { OrganizerApiService, type MySeasonPermissions } from '../../core/permissions/organizer-api.service'
import { TroupeTabs } from '../../shared/troupe-tabs'
import { normalizeRoleSlots } from '../../core/events/event-types'
import { openAgendaAvailabilityDialog } from '../../shared/availability/open-agenda-availability-dialog'
import { openAgendaParticipationDialog } from '../../shared/composition/open-agenda-participation-dialog'
import { DEMO_TROUPE_SLUG } from '../../core/troupes/demo-troupe.constants'
import { rememberCurrentUrlForPostLogin } from '../../core/navigation/auth-redirect.helper'
import {
  clearLastVisitedSeasonSlug,
  getLastVisitedSeasonSlugForTroupe,
  rememberLastVisitedSeasonSlug,
} from '../../core/navigation/last-visited-season-storage'
import { canOpenSeason, selectMemberSeason } from '../../core/navigation/member-troupe-selection'
import { rememberLastVisitedTroupeSlug } from '../../core/navigation/last-visited-troupe-storage'
import {
  saisonAdminAuditPath,
  saisonAdminParticipantsPath,
  saisonEventCreatePath,
  saisonEventPath,
  saisonWorkspacePath,
  troupeAdminMembresPath,
  troupesListPath,
} from '../../core/navigation/troupe-routes'
import {
  type SeasonResponse,
  SeasonApiService,
} from '../../core/seasons/season-api.service'
import {
  SeasonStatisticsApiService,
  type ParticipantStatisticsRow,
  type StatisticsEvent,
} from '../../core/seasons/season-statistics-api.service'
import { type EventResponse } from '../../core/events/event-api.service'
import { MemberProfileService } from '../../core/member-profile/member-profile.service'
import { type TroupeListItem, type TroupePortrait, TroupeApiService } from '../../core/troupes/troupe-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import {
  ScopeAdminMenu,
  type ScopeAdminMenuItem,
} from '../../shared/scope-admin-menu/scope-admin-menu'
import { UserAvatarComponent } from '../../shared/user-avatar/user-avatar'
import {
  SeasonFormDialog,
  type SeasonFormDialogData,
} from '../seasons-list/season-form-dialog'
import {
  AGENDA_TIME_ZONE,
  groupEventsByMonth,
  type EventWithDateParts,
} from '../season-home/season-events.utils'
import { ConfirmDialog, type ConfirmDialogData } from '../seasons-list/confirm-dialog'
import { SeasonAgenda } from '../season-home/season-agenda'
import {
  applyAvailabilityUpdateToAgendaEvent,
  applyParticipationUpdateToAgendaEvent,
  participantFocusFromEvent,
} from '../season-home/season-participant-focus'
import { SeasonArchives } from './season-archives'
import { TroupeEditDialog, type TroupeEditDialogData } from './troupe-edit-dialog'
import {
  buildSeasonHubMonthlyChart,
  seasonHubChartBlockModifierClass,
  seasonHubChartBlockTooltip,
  seasonHubChartMonthLabel,
  type SeasonHubChartBlock,
} from './season-hub-mini-chart.utils'
import {
  TroupeHubSeasonSwitcherSheet,
  type TroupeHubSeasonSwitcherSheetData,
} from './troupe-hub-season-switcher-sheet'

const SEASONS_PAGE_SIZE = 50
const MOBILE_BREAKPOINT = '(max-width: 480px)'
const TEASER_EVENT_CAP = 3

/** Exported for unit tests (story 17.42 — default season resolution). */
export function pickDefaultSeason(
  activeSeasons: SeasonResponse[],
  troupeId: string,
): SeasonResponse | null {
  return selectMemberSeason(activeSeasons, getLastVisitedSeasonSlugForTroupe(troupeId))
}

@Component({
  selector: 'app-troupe-hub',
  imports: [
    MatBottomSheetModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTooltipModule,
    MatTabsModule,
    SeasonArchives,
    RouterLink,
    ScopeAdminMenu,
    TroupeTabs,
    SeasonAgenda,
    UserAvatarComponent,
  ],
  templateUrl: './troupe-hub.html',
  styleUrl: './troupe-hub.scss',
})
export class TroupeHub implements OnInit, OnDestroy {
  protected readonly themedLogo = themedLogo
  private readonly auth = inject(AuthApiService)
  private readonly troupeContext = inject(TroupeContextService)
  private readonly troupeApi = inject(TroupeApiService)
  private readonly seasonApi = inject(SeasonApiService)
  private readonly statsApi = inject(SeasonStatisticsApiService)
  private readonly memberProfile = inject(MemberProfileService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly snack = inject(MatSnackBar)
  private readonly dialog = inject(MatDialog)
  private readonly bottomSheet = inject(MatBottomSheet)
  private readonly breakpoint = inject(BreakpointObserver)
  private readonly availabilityApi = inject(AvailabilityApiService)
  private readonly compositionApi = inject(CompositionApiService)
  private readonly mePreferencesApi = inject(MePreferencesApiService)

  private slugSubscription?: Subscription
  private readonly dialogSubscriptions = new Subscription()
  private slugRequestId = 0
  private seasonDashboardRequestId = 0

  protected readonly slug = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('slug') ?? '')),
    { initialValue: '' },
  )

  protected readonly isMobileLayout = toSignal(
    this.breakpoint.observe(MOBILE_BREAKPOINT).pipe(map((state) => state.matches)),
    { initialValue: this.breakpoint.isMatched(MOBILE_BREAKPOINT) },
  )

  protected readonly sessionUser = signal<UserSummary | null>(null)
  protected readonly viewerGender = signal<MemberGender | undefined>(undefined)
  protected readonly myDisplayName = computed(() =>
    this.troupeContext.currentUserDisplayLabel(this.sessionUser()),
  )

  protected readonly loadingSession = signal(true)
  protected readonly loadingSeasons = signal(false)
  protected readonly seasonsLoadError = signal(false)
  protected readonly troupe = signal<TroupeListItem | null>(null)
  protected readonly notFound = signal(false)
  protected readonly accessDenied = signal(false)
  protected readonly accessCheckError = signal(false)
  protected readonly isDemoTroupe = computed(
    () => this.slug() === DEMO_TROUPE_SLUG || this.troupe()?.isDemo === true,
  )
  protected readonly allSeasons = signal<SeasonResponse[]>([])
  protected readonly platformAdmin = signal(false)
  protected readonly hubLogoLoadFailed = signal(false)
  protected readonly selectedSeasonId = signal<string | null>(null)
  protected readonly loadingDashboard = signal(false)
  protected readonly statsLoadError = signal(false)
  protected readonly workspaceLoadError = signal(false)
  protected readonly statsRows = signal<ParticipantStatisticsRow[]>([])
  protected readonly statsEvents = signal<StatisticsEvent[]>([])
  protected readonly statsMonthKeys = signal<string[]>([])
  protected readonly validatedCompositionsCount = computed(() =>
    this.statsEvents().filter(event => event.compositionValidated ?? (event.teamStatusBadge?.tone === 'confirmed')).length,
  )
  protected readonly eventPublicThumbnailPath = eventPublicThumbnailPath
  protected readonly teaserEvents = signal<EventWithDateParts<EventResponse>[]>([])
  protected readonly categoryLabels = signal<Record<string, string>>({})

  protected readonly isTroupeAdmin = computed(
    () => this.troupe()?.membership.baselineRole === 'TROUPE_ADMIN',
  )

  protected readonly canManageTroupe = computed(
    () => this.isTroupeAdmin() || this.platformAdmin(),
  )

  protected readonly isGuestViewer = computed(
    () => this.troupe()?.membership.baselineRole === 'EXTERNE',
  )

  protected readonly activeSeasons = computed(() =>
    this.allSeasons().filter(canOpenSeason),
  )


  protected readonly selectedSeason = computed(() => {
    const id = this.selectedSeasonId()
    if (!id) {
      return null
    }
    return this.allSeasons().find((season) => season.id === id) ?? null
  })


  protected readonly showSeasonSwitcher = computed(() => this.activeSeasons().length > 1)

  protected readonly seasonMonthlyChart = computed(() => {
    if (this.loadingDashboard() || this.statsLoadError()) {
      return null
    }
    return buildSeasonHubMonthlyChart(
      this.statsEvents(),
      this.statsRows(),
      this.statsMonthKeys(),
    )
  })

  protected readonly showSeasonMiniChart = computed(() => this.seasonMonthlyChart() !== null)

  protected readonly teaserMonthGroups = computed(() =>
    groupEventsByMonth(this.teaserEvents().slice(0, TEASER_EVENT_CAP)),
  )

  protected readonly showTroupesBackLink = computed(
    () => this.troupeContext.activeTroupes().length >= 2,
  )

  protected readonly canEditAvailability = computed(() => {
    const troupe = this.troupe()
    const season = this.selectedSeason()
    if (!troupe || !season) {
      return false
    }
    return (
      troupe.membership.status === 'ACTIVE' && troupe.id === season.troupeId
    )
  })

  protected readonly troupeAdminMembresPath = troupeAdminMembresPath
  protected readonly saisonEventCreatePath = saisonEventCreatePath
  protected readonly saisonEventPath = saisonEventPath
  protected readonly saisonAdminParticipantsPath = saisonAdminParticipantsPath
  private readonly requestedSeason = toSignal(this.route.queryParamMap.pipe(map(params => params.get('saison'))))
  protected readonly showSeason = computed(() => this.activeSeasons().find(season => season.slug === this.requestedSeason()))
  private readonly showDate = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: AGENDA_TIME_ZONE,
  })
  protected formatShowDate(startsAt: string): string {
    return this.showDate.format(new Date(startsAt))
  }

  protected readonly showsBySeason = signal(new Map<string, EventResponse[] | null>())
  private readonly loadingShows = new Set<string>()
  protected readonly participantCounts = signal(new Map<string, number | null>())

  private async loadParticipantCount(season: SeasonResponse): Promise<void> {
    const requestId = this.slugRequestId
    this.participantCounts.update(values => new Map(values).set(season.id, null))
    const result = await this.participantApi.listSeasonParticipants(season.id)
    if (this.isCurrentSlugRequest(requestId) && result.ok && result.data) {
      const count = result.data.length
      this.participantCounts.update(values => new Map(values).set(season.id, count))
    }
  }

  protected canManageOrganizers(season: SeasonResponse): boolean {
    return this.seasonPermissions(season)?.canManageSeasonOrganizers === true
  }

  protected canManageParticipants(season: SeasonResponse): boolean {
    const permissions = this.seasonPermissions(season)
    return this.platformAdmin() || !!permissions?.canManageSeasonParticipants
  }

  private async loadShows(season: SeasonResponse): Promise<void> {
    const requestId = this.slugRequestId
    this.loadingShows.add(season.id)
    const shows: EventResponse[] = []
    for (let page = 0, pages = 1; page < pages; page++) {
      const result = await this.eventApi.listEvents(season.id, page, 50, 'all')
      if (!this.isCurrentSlugRequest(requestId)) return
      if (!result.ok || !result.data) {
        this.showsBySeason.update(values => new Map(values).set(season.id, null))
        this.loadingShows.delete(season.id)
        return
      }
      shows.push(...result.data.content.filter(event => !event.archived && (event.eventNature ?? 'SHOW') === 'SHOW'))
      pages = result.data.totalPages
    }
    this.showsBySeason.update(values => new Map(values).set(season.id, shows))
    this.loadingShows.delete(season.id)
  }
  private readonly eventApi = inject(EventApiService)
  private readonly participantApi = inject(ParticipantApiService)
  private readonly organizerApi = inject(OrganizerApiService)
  private readonly requestedTab = toSignal(this.route.queryParamMap.pipe(map(params => params.get('onglet'))))
  private readonly requestedView = toSignal(this.route.queryParamMap.pipe(map(params => params.get('vue'))))
  protected readonly viewingArchives = computed(() => this.canManageTroupe() && this.requestedView() === 'archives')
  protected readonly tab = computed(() => {
    const current = this.requestedTab()
    if (current === 'spectacles') return current
    if (current === 'membres' && this.showMembers()) return current
    return 'troupe'
  })
  protected readonly showMembers = computed(() => !this.isGuestViewer() || this.platformAdmin())
  protected readonly portraits = signal<TroupePortrait[] | null>(null)
  protected readonly portraitsError = signal(false)
  private portraitsLoading = false
  private readonly permissionsBySeason = signal(new Map<string, MySeasonPermissions>())
  private readonly loadingPermissions = new Set<string>()

  private async loadPortraits(troupeId: string): Promise<void> {
    const requestId = this.slugRequestId
    this.portraitsLoading = true
    const result = await this.troupeApi.listPortraits(troupeId)
    if (!this.isCurrentSlugRequest(requestId)) return
    this.portraitsLoading = false
    this.portraits.set(result.data ?? null)
    this.portraitsError.set(!result.ok)
  }

  private async loadPermissions(season: SeasonResponse): Promise<void> {
    const requestId = this.slugRequestId
    this.loadingPermissions.add(season.id)
    const result = await this.organizerApi.mySeasonPermissions(season.id)
    if (!this.isCurrentSlugRequest(requestId)) return
    this.loadingPermissions.delete(season.id)
    const permissions = result.data
    if (permissions) {
      this.permissionsBySeason.update(values => new Map(values).set(season.id, permissions))
    }
  }

  protected canCreateShow(season: SeasonResponse): boolean {
    return this.troupe()?.spectaclesEnabled !== false &&
      canEditSeasonEvents(this.seasonPermissions(season), { platformAdmin: this.platformAdmin() })
  }

  private seasonPermissions(season: SeasonResponse): MySeasonPermissions | null {
    return this.permissionsBySeason().get(season.id) ?? null
  }

  protected readonly troupesListLink = troupesListPath()

  constructor() {
    effect(() => {
      themedLogo(this.troupe())
      this.hubLogoLoadFailed.set(false)
    })
    effect(() => {
      const troupe = this.troupe()
      if (!troupe) return
      if (this.tab() === 'membres' && !this.portraitsLoading && !this.portraits() && !this.portraitsError()) {
        void this.loadPortraits(troupe.id)
      }
      if (this.tab() === 'spectacles' && !this.viewingArchives()) {
        for (const season of this.activeSeasons()) {
          if (this.canManageParticipants(season) && !this.participantCounts().has(season.id)) {
            void this.loadParticipantCount(season)
          }
          if (!this.showsBySeason().has(season.id) && !this.loadingShows.has(season.id)) {
            void this.loadShows(season)
          }
          if (season.id === this.selectedSeasonId() && this.loadingDashboard()) continue
          if (!this.seasonPermissions(season) && !this.loadingPermissions.has(season.id)) {
            void this.loadPermissions(season)
          }
        }
      }
    })
  }

  protected showHubLogo(troupe: TroupeListItem): boolean {
    return !!themedLogo(troupe) && !this.hubLogoLoadFailed()
  }

  protected onHubLogoError(): void {
    this.hubLogoLoadFailed.set(true)
  }

  async ngOnInit(): Promise<void> {
    const session = await this.auth.ensureHatcastSession()
    if (!session.ok || !session.data) {
      rememberCurrentUrlForPostLogin(this.router)
      await this.router.navigate(['/connexion'], { replaceUrl: true })
      return
    }
    this.loadingSession.set(false)
    this.platformAdmin.set(session.data.platformAdmin === true)
    this.sessionUser.set(session.data.user)
    void this.loadViewerGender()

    const loaded = await this.troupeContext.load(undefined, { force: true })
    if (!loaded) {
      this.notFound.set(true)
      return
    }

    this.slugSubscription = this.route.paramMap
      .pipe(
        map((p) => p.get('slug') ?? ''),
        distinctUntilChanged(),
      )
      .subscribe((slug) => {
        void this.applySlug(slug)
      })
  }

  ngOnDestroy(): void {
    this.slugSubscription?.unsubscribe()
    this.dialogSubscriptions.unsubscribe()
  }

  private async applySlug(slug: string): Promise<void> {
    const requestId = ++this.slugRequestId
    this.notFound.set(false)
    this.accessDenied.set(false)
    this.accessCheckError.set(false)
    this.troupe.set(null)
    this.portraitsLoading = false
    this.portraits.set(null)
    this.portraitsError.set(false)
    this.permissionsBySeason.set(new Map())
    this.loadingPermissions.clear()
    this.loadingShows.clear()
    this.showsBySeason.set(new Map())
    this.participantCounts.set(new Map())
    this.allSeasons.set([])
    this.selectedSeasonId.set(null)
    this.loadingSeasons.set(false)
    this.resetDashboardState()
    if (!slug) {
      this.troupe.set(null)
      this.allSeasons.set([])
      this.notFound.set(true)
      return
    }

    const match = await this.troupeContext.resolveTroupeBySlug(slug)
    if (!this.isCurrentSlugRequest(requestId)) {
      return
    }
    if (match) {
      this.troupeContext.selectTroupe(match.id)
      this.troupe.set(match)
      rememberLastVisitedTroupeSlug(match.slug)
      await this.loadSeasons(match.id, requestId)
      return
    }

    const publicResult = await this.troupeApi.listPublicTroupes()
    if (!this.isCurrentSlugRequest(requestId)) {
      return
    }
    if (!publicResult.ok) {
      this.troupe.set(null)
      this.allSeasons.set([])
      this.accessCheckError.set(true)
      return
    }
    const isPublicSlug =
      (publicResult.data ?? []).some((item) => item.slug === slug)
    if (isPublicSlug) {
      this.troupe.set(null)
      this.allSeasons.set([])
      this.accessDenied.set(true)
      return
    }

    this.troupe.set(null)
    this.allSeasons.set([])
    this.notFound.set(true)
  }

  private isCurrentSlugRequest(requestId: number): boolean {
    return requestId === this.slugRequestId
  }

  protected openSeasonSwitcher(): void {
    const seasons = this.activeSeasons()
    const selected = this.selectedSeason()
    if (seasons.length <= 1) {
      return
    }
    if (this.breakpoint.isMatched(MOBILE_BREAKPOINT)) {
      const ref = this.bottomSheet.open<
        TroupeHubSeasonSwitcherSheet,
        TroupeHubSeasonSwitcherSheetData,
        SeasonResponse | undefined
      >(TroupeHubSeasonSwitcherSheet, {
        data: {
          seasons,
          selectedSeasonId: selected?.id ?? null,
        },
      })
      this.dialogSubscriptions.add(
        ref.afterDismissed().subscribe((picked) => {
          if (picked) {
            this.selectSeason(picked)
          }
        }),
      )
      return
    }
  }

  protected selectSeason(season: SeasonResponse): void {
    if (season.id === this.selectedSeasonId()) {
      return
    }
    const troupe = this.troupe()
    if (troupe) {
      rememberLastVisitedSeasonSlug(season.slug, troupe.id)
    }
    this.clearDashboardContent()
    this.selectedSeasonId.set(season.id)
    void this.loadSeasonDashboard(season.id, this.slugRequestId)
  }


  protected seasonAdminItems(season: SeasonResponse): ScopeAdminMenuItem[] {
    const troupe = this.troupe()
    const permissions = this.seasonPermissions(season)
    if (!troupe || !permissions) return []
    const admin = this.platformAdmin()
    const items: ScopeAdminMenuItem[] = []
    const { slug } = troupe
    if (admin || permissions.canManageSeasons) {
      items.push({ label: 'Modifier', icon: 'edit', action: () => this.editSeason(season) })
      items.push({ label: 'Archiver', icon: 'archive', action: () => this.confirmArchive(season) })
    }
    if (canEditSeasonEvents(permissions, { platformAdmin: admin })) {
      const routerLink = saisonEventCreatePath(slug, season.slug)
      items.push({ label: 'Nouvel événement', icon: 'add', routerLink, queryParams: { kind: 'EVENT' } })
    }

    if (admin || permissions.canViewAuditSeason) {
      items.push({ label: "Journal d'audit", icon: 'history', routerLink: saisonAdminAuditPath(slug, season.slug) })
    }
    return items
  }

  protected onSeasonReactivated(season: SeasonResponse): void {
    if (season.troupeId !== this.troupe()?.id) return
    this.allSeasons.update(items => [season, ...items.filter(item => item.id !== season.id)])
    void this.loadSeasons(season.troupeId, this.slugRequestId)
  }

  private confirmArchive(season: SeasonResponse): void {
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: 'Archiver la saison',
        message: `Archiver « ${season.title} » ? Elle disparaîtra des vues membres. Tu pourras la réactiver dans Spectacles > Archives.`,
        confirmLabel: 'Archiver',
      },
    })
    this.dialogSubscriptions.add(ref.afterClosed().subscribe(confirmed => {
      if (confirmed && this.troupe()?.id === season.troupeId) {
        void this.archiveSeason(season)
      }
    }))
  }

  private async archiveSeason(season: SeasonResponse): Promise<void> {
    const requestId = this.slugRequestId
    const result = await this.seasonApi.archiveSeason(season.id)
    if (!this.isCurrentSlugRequest(requestId)) return
    if (!result.ok || !result.data?.archived) {
      this.snack.open('Archivage impossible.', 'OK', { duration: 5000 })
      return
    }
    this.allSeasons.update(seasons => seasons.filter(item => item.id !== season.id))
    this.snack.open('Saison archivée.', 'OK', { duration: 4000 })
    await this.loadSeasons(season.troupeId, requestId)
  }

  private editSeason(season: SeasonResponse): void {
    const ref = this.dialog.open<SeasonFormDialog, SeasonFormDialogData, SeasonResponse>(SeasonFormDialog, {
      data: { mode: 'edit', troupeId: season.troupeId, season },
      width: 'min(100vw - 2rem, 28rem)',
    })
    this.dialogSubscriptions.add(ref.afterClosed().subscribe(updated => {
      if (!updated || this.troupe()?.id !== season.troupeId) return
      this.allSeasons.update(seasons => seasons.map(item => item.id === updated.id ? updated : item))
      if (this.selectedSeasonId() === updated.id) {
        rememberLastVisitedSeasonSlug(updated.slug, updated.troupeId)
        void this.loadSeasonDashboard(updated.id, this.slugRequestId)
      }
      this.snack.open('Saison mise à jour.', 'OK', { duration: 4000 })
    }))
  }

  protected seasonWorkspaceLink(season: SeasonResponse): string[] {
    const troupeSlug = this.slug()
    return saisonWorkspacePath(troupeSlug, season.slug)
  }

  protected openTeaserEvent(eventSlug: string): void {
    const troupeSlug = this.slug()
    const season = this.selectedSeason()
    if (!troupeSlug || !season) {
      return
    }
    void this.router.navigate(saisonEventPath(troupeSlug, season.slug, eventSlug))
  }

  protected openChartEvent(eventSlug: string): void {
    if (!eventSlug.trim()) {
      return
    }
    this.openTeaserEvent(eventSlug)
  }

  protected chartMonthLabel(monthKey: string): string {
    return seasonHubChartMonthLabel(monthKey)
  }

  protected chartBlockTooltip(block: SeasonHubChartBlock): string {
    return seasonHubChartBlockTooltip(
      `${block.eventTitle} · ${new Date(block.startsAt).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}`,
      block.participationCount,
      block.statusLabel,
    )
  }

  protected chartBlockModifierClass(block: SeasonHubChartBlock): string {
    return seasonHubChartBlockModifierClass(block.statusTone)
  }

  protected chartBlockAriaLabel(block: SeasonHubChartBlock): string {
    return this.chartBlockTooltip(block)
  }

  protected onChartBlockKeydown(event: KeyboardEvent, eventSlug: string): void {
    if (event.key === ' ') {
      event.preventDefault()
      this.openChartEvent(eventSlug)
    }
  }

  protected async openTeaserAvailability(payload: {
    eventId: string
    status: AvailabilityStatus
  }): Promise<void> {
    const season = this.selectedSeason()
    const troupe = this.troupe()
    const ev = this.teaserEvents().find((event) => event.id === payload.eventId)
    if (!season || !troupe || !ev || ev.participationMode === 'INFORMATION' || !this.canEditAvailability()) {
      return
    }
    const result = await openAgendaAvailabilityDialog(this.dialog, this.availabilityApi, {
      seasonId: season.id,
      eventId: ev.id,
      eventTitle: ev.title,
      eventStartsAt: ev.startsAt,
      startTimeKnown: !ev.schedule || ev.schedule.startTime != null,
      subjectDisplayName: this.myDisplayName(),
      troupeId: troupe.id,
      roleSlots: normalizeRoleSlots(ev.roleSlots),
      roleCatalog: ev.roleCatalog,
      templateType: ev.templateType,
      participationMode: ev.participationMode,
      eventNature: ev.eventNature,
      rolePoll: ev.rolePoll,
      fallbackStatus: payload.status,
      availabilityOpenedAt: ev.availabilityOpenedAt ?? null,
    })
    if (!result) {
      return
    }
    this.teaserEvents.update((events) =>
      events.map((event) =>
        event.id === ev.id ? applyAvailabilityUpdateToAgendaEvent(event, result.status, result.availabilityCounts) : event,
      ),
    )
  }

  protected async openTeaserParticipation(payload: { eventId: string }): Promise<void> {
    const season = this.selectedSeason()
    const ev = this.teaserEvents().find((event) => event.id === payload.eventId)
    if (!season || !ev || ev.participationMode === 'INFORMATION') {
      return
    }
    const focus = participantFocusFromEvent(ev)
    if (!focus.inTeam || !focus.compositionRoleKey) {
      return
    }
    const result = await openAgendaParticipationDialog(
      this.dialog,
      this.compositionApi,
      this.snack,
      {
        seasonId: season.id,
        eventId: ev.id,
        eventTitle: ev.title,
        eventStartsAt: ev.startsAt,
        roleKey: focus.compositionRoleKey,
        roleDefinition: focus.roleDefinition,
        currentStatus: focus.slotParticipationStatus ?? 'pending',
        viewerGender: this.viewerGender(),
      },
    )
    if (!result) {
      return
    }
    this.teaserEvents.update((events) =>
      events.map((event) =>
        event.id === ev.id
          ? applyParticipationUpdateToAgendaEvent(event, result.status)
          : event,
      ),
    )
  }

  protected openPortrait(member: TroupePortrait, portrait: TemplateRef<unknown>): void {
    if (member.userSlug && this.statsRows().some(row => row.userSlug === member.userSlug)) {
      this.memberProfile.navigateToMemberGlance({
        userSlug: member.userSlug,
        troupeId: this.troupe()?.id,
        seasonId: this.selectedSeasonId() ?? undefined,
      })
      return
    }
    this.dialog.open(portrait, { ariaLabel: member.displayName })
  }

  protected openEditTroupe(): void {
    const t = this.troupe()
    if (!t || !this.canManageTroupe()) {
      return
    }
    const ref = this.dialog.open<TroupeEditDialog, TroupeEditDialogData, TroupeListItem | undefined>(
      TroupeEditDialog,
      {
        data: { troupe: t },
        width: 'min(100vw - 2rem, 28rem)',
      },
    )
    this.dialogSubscriptions.add(
      ref.afterClosed().subscribe((updated) => {
        if (!updated) {
          return
        }
        this.troupe.set(updated)
        this.troupeContext.patchTroupeProfile(t.id, {
          name: updated.name,
          logoUrl: updated.logoUrl,
          darkLogoUrl: updated.darkLogoUrl,
          description: updated.description,
        })
      }),
    )
  }

  protected openCreateSeason(): void {
    const t = this.troupe()
    if (!t || !this.canManageTroupe()) {
      this.snack.open('Vous ne pouvez pas créer de saison dans cette troupe.', 'OK', {
        duration: 5000,
      })
      return
    }
    const ref = this.dialog.open<SeasonFormDialog, SeasonFormDialogData, string | boolean>(
      SeasonFormDialog,
      {
        data: { mode: 'create', troupeId: t.id },
        width: 'min(100vw - 2rem, 28rem)',
      },
    )
    this.dialogSubscriptions.add(
      ref.afterClosed().subscribe((result) => {
        if (typeof result === 'string' && result.trim().length > 0) {
          void this.router.navigate(saisonWorkspacePath(t.slug, result))
        } else if (result === true) {
          const current = this.troupe()
          if (current?.id === t.id && this.slug() === t.slug) {
            void this.loadSeasons(t.id, this.slugRequestId)
          }
          this.snack.open('Saison créée.', 'OK', { duration: 4000 })
        }
      }),
    )
  }

  private async loadSeasons(troupeId: string, slugRequestId?: number): Promise<void> {
    this.loadingSeasons.set(true)
    this.seasonsLoadError.set(false)
    const seasons: SeasonResponse[] = []
    let failed = false
    for (let page = 0, pages = 1; page < pages; page++) {
      const r = await this.seasonApi.listSeasons(troupeId, page, SEASONS_PAGE_SIZE)
      if (slugRequestId !== undefined && !this.isCurrentSlugRequest(slugRequestId)) return
      if (!r.ok || !r.data) { failed = true; break }
      seasons.push(...r.data.content)
      pages = r.data.totalPages
    }
    if (slugRequestId !== undefined && !this.isCurrentSlugRequest(slugRequestId)) {
      return
    }
    this.loadingSeasons.set(false)
    if (failed) {
      this.seasonsLoadError.set(true)
      return
    }
    this.permissionsBySeason.set(new Map())
    this.allSeasons.set(seasons)
    const picked = pickDefaultSeason(this.activeSeasons(), troupeId)
    if (picked) {
      rememberLastVisitedSeasonSlug(picked.slug, troupeId)
      this.selectedSeasonId.set(picked.id)
      await this.loadSeasonDashboard(picked.id, slugRequestId ?? this.slugRequestId)
    } else {
      clearLastVisitedSeasonSlug(troupeId)
      this.selectedSeasonId.set(null)
      this.resetDashboardState()
    }
  }

  private resetDashboardState(): void {
    this.loadingDashboard.set(false)
    this.clearDashboardContent()
  }

  private clearDashboardContent(): void {
    this.statsLoadError.set(false)
    this.workspaceLoadError.set(false)
    this.statsRows.set([])
    this.statsEvents.set([])
    this.statsMonthKeys.set([])
    this.teaserEvents.set([])
    this.categoryLabels.set({})
  }

  private async loadViewerGender(): Promise<void> {
    const prefs = await this.mePreferencesApi.getPreferences()
    if (prefs.ok && prefs.data) {
      this.viewerGender.set(prefs.data.gender)
    }
  }

  private async loadSeasonDashboard(
    seasonId: string,
    parentRequestId: number,
  ): Promise<void> {
    const requestId = ++this.seasonDashboardRequestId
    this.loadingDashboard.set(true)
    this.statsLoadError.set(false)
    this.workspaceLoadError.set(false)

    const [statsResult, workspaceResult] = await Promise.all([
      this.statsApi.loadStatistics(seasonId),
      this.seasonApi.getSeasonWorkspace(seasonId, { eventPage: 0, eventSize: TEASER_EVENT_CAP }),
    ])

    if (requestId !== this.seasonDashboardRequestId) {
      return
    }
    if (
      !this.isCurrentSlugRequest(parentRequestId) ||
      this.selectedSeasonId() !== seasonId
    ) {
      this.loadingDashboard.set(false)
      return
    }

    this.loadingDashboard.set(false)

    if (statsResult.ok && statsResult.data) {
      this.statsRows.set(statsResult.data.rows)
      this.statsEvents.set(statsResult.data.events)
      this.statsMonthKeys.set(statsResult.data.monthKeys)
    } else {
      this.statsLoadError.set(true)
      this.statsRows.set([])
      this.statsEvents.set([])
      this.statsMonthKeys.set([])
    }

    if (workspaceResult.ok && workspaceResult.data) {
      const permissions = workspaceResult.data.permissions
      this.permissionsBySeason.update(values => new Map(values).set(seasonId, permissions))
      const labels: Record<string, string> = {}
      for (const category of workspaceResult.data.categories) {
        labels[category.slug] = category.label
      }
      this.categoryLabels.set(labels)
      const upcoming = workspaceResult.data.upcomingEvents?.content ?? []
      const grouped = groupEventsByMonth(upcoming.slice(0, TEASER_EVENT_CAP))
      this.teaserEvents.set(
        grouped.flatMap((group) => group.events).slice(0, TEASER_EVENT_CAP),
      )
    } else {
      this.workspaceLoadError.set(true)
      this.teaserEvents.set([])
      this.categoryLabels.set({})
    }
  }
}
