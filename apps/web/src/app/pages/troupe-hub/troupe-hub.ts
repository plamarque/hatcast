import { themedLogo } from '../../core/troupes/themed-logo'
import { BreakpointObserver } from '@angular/cdk/layout'
import { Component, computed, effect, inject, OnDestroy, OnInit, signal } from '@angular/core'
import { MatBottomSheet, MatBottomSheetModule } from '@angular/material/bottom-sheet'
import { MatButtonModule } from '@angular/material/button'
import { MatDialog, MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar'
import { MatTooltipModule } from '@angular/material/tooltip'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { distinctUntilChanged, map } from 'rxjs/operators'
import { Subscription } from 'rxjs'
import { toSignal } from '@angular/core/rxjs-interop'

import { AuthApiService, type UserSummary } from '../../core/auth/auth-api.service'
import { MePreferencesApiService } from '../../core/account/me-preferences-api.service'
import type { MemberGender } from '../../core/account/member-gender'
import { AvailabilityApiService } from '../../core/availability/availability-api.service'
import type { AvailabilityStatus } from '../../core/availability/availability-status'
import { CompositionApiService } from '../../core/composition/composition-api.service'
import { canEditSeasonEvents } from '../../core/permissions/organizer-permissions'
import type { MySeasonPermissions } from '../../core/permissions/organizer-api.service'
import { PollApiService } from '../../core/polls/poll-api.service'
import { normalizeRoleSlots } from '../../core/events/event-types'
import { openAgendaAvailabilityDialog } from '../../shared/availability/open-agenda-availability-dialog'
import { openAgendaParticipationDialog } from '../../shared/composition/open-agenda-participation-dialog'
import { DEMO_TROUPE_SLUG } from '../../core/troupes/demo-troupe.constants'
import { rememberCurrentUrlForPostLogin } from '../../core/navigation/auth-redirect.helper'
import {
  getLastVisitedSeasonSlugForTroupe,
  rememberLastVisitedSeasonSlug,
} from '../../core/navigation/last-visited-season-storage'
import { canOpenSeason, canOpenSeasonStatistics, selectMemberSeason } from '../../core/navigation/member-troupe-selection'
import { rememberLastVisitedTroupeSlug } from '../../core/navigation/last-visited-troupe-storage'
import {
  saisonAdminAuditPath,
  saisonAdminMembresPath,
  saisonAdminParticipantsPath,
  saisonEventCreatePath,
  saisonEventPath,
  saisonWorkspacePath,
  seasonStatisticsPath,
  troupeAdminAuditPath,
  troupeAdminMembresPath,
  troupeAdminSettingsPath,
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
import { type TroupeListItem, TroupeApiService } from '../../core/troupes/troupe-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import {
  ScopeAdminMenu,
  type ScopeAdminMenuItem,
} from '../../shared/scope-admin-menu/scope-admin-menu'
import { SeasonCard } from '../../shared/season-card/season-card'
import { UserAvatarComponent } from '../../shared/user-avatar/user-avatar'
import {
  SeasonFormDialog,
  type SeasonFormDialogData,
} from '../seasons-list/season-form-dialog'
import {
  groupEventsByMonth,
  type EventWithDateParts,
} from '../season-home/season-events.utils'
import { SeasonAgenda } from '../season-home/season-agenda'
import {
  applyAvailabilityUpdateToAgendaEvent,
  applyParticipationUpdateToAgendaEvent,
  participantFocusFromEvent,
} from '../season-home/season-participant-focus'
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
const DESKTOP_DASHBOARD_BREAKPOINT = '(min-width: 840px)'
/** Mobile : bandeau compact (story 17.42). */
export const PARTICIPANT_PREVIEW_CAP_MOBILE = 12
/** Desktop 2 colonnes : jusqu’à 6 lignes × 6 avatars (colonne Participant·es). */
export const PARTICIPANT_DESKTOP_MAX_LINES = 6
export const PARTICIPANT_DESKTOP_AVATARS_PER_ROW = 6
const TEASER_EVENT_CAP = 3

/** Exported for unit tests. */
export function participantPreviewCap(isDesktopDashboard: boolean): number {
  return isDesktopDashboard
    ? PARTICIPANT_DESKTOP_MAX_LINES * PARTICIPANT_DESKTOP_AVATARS_PER_ROW
    : PARTICIPANT_PREVIEW_CAP_MOBILE
}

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
    RouterLink,
    ScopeAdminMenu,
    SeasonAgenda,
    SeasonCard,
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
  private readonly pollApi = inject(PollApiService)
  private readonly permissions = signal<MySeasonPermissions | null>(null)
  private readonly canCreatePoll = signal(false)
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

  protected readonly isDesktopDashboardLayout = toSignal(
    this.breakpoint.observe(DESKTOP_DASHBOARD_BREAKPOINT).pipe(map((state) => state.matches)),
    { initialValue: this.breakpoint.isMatched(DESKTOP_DASHBOARD_BREAKPOINT) },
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
  protected readonly showArchived = signal(false)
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
  protected readonly confirmedCompositionsCount = signal(0)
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

  protected readonly archivedSeasons = computed(() =>
    this.allSeasons().filter((s) => s.archived),
  )

  protected readonly selectedSeason = computed(() => {
    const id = this.selectedSeasonId()
    if (!id) {
      return null
    }
    return this.allSeasons().find((season) => season.id === id) ?? null
  })

  protected readonly canOpenSeasonStatistics = canOpenSeasonStatistics

  protected readonly showSeasonSwitcher = computed(() => this.activeSeasons().length > 1)

  protected readonly participantPreviewCap = computed(() =>
    participantPreviewCap(this.isDesktopDashboardLayout()),
  )

  protected readonly peopleExpanded = signal(false)

  protected readonly participantPreview = computed(() =>
    this.peopleExpanded() ? this.statsRows() : this.statsRows().slice(0, this.participantPreviewCap()),
  )

  protected readonly participantOverflowCount = computed(() =>
    Math.max(0, this.statsRows().length - this.participantPreviewCap()),
  )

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

  protected readonly canViewAuditTroupe = computed(
    () => this.canManageTroupe() || this.platformAdmin(),
  )

  protected readonly troupeAdminItems = computed<ScopeAdminMenuItem[]>(() => {
    if (!this.canManageTroupe()) {
      return []
    }
    const slug = this.slug()
    if (!slug) {
      return []
    }
    const items: ScopeAdminMenuItem[] = [
      {
        label: 'Modifier',
        icon: 'edit',
        action: () => this.openEditTroupe(),
      },
      {
        label: 'Nouvelle saison',
        icon: 'add',
        action: () => this.openCreateSeason(),
      },
      {
        label: 'Membres',
        icon: 'groups',
        routerLink: troupeAdminMembresPath(slug),
      },
      {
        label: 'Paramètres',
        icon: 'settings',
        routerLink: troupeAdminSettingsPath(slug),
      },
    ]
    if (this.canViewAuditTroupe()) {
      items.push({
        label: "Journal d'audit",
        icon: 'history',
        routerLink: troupeAdminAuditPath(slug),
      })
    }
    return items
  })

  protected readonly troupesListLink = troupesListPath()

  constructor() {
    effect(() => {
      themedLogo(this.troupe())
      this.hubLogoLoadFailed.set(false)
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
    this.showArchived.set(false)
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

  protected toggleArchived(): void {
    this.showArchived.update((value) => !value)
  }

  protected archivedToggleLabel(): string {
    const count = this.archivedSeasons().length
    return this.showArchived()
      ? 'Masquer les saisons archivées'
      : `Saisons archivées (${count})`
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

  protected readonly seasonStatisticsPath = seasonStatisticsPath

  protected readonly seasonAdminItems = computed<ScopeAdminMenuItem[]>(() => {
    const season = this.selectedSeason()
    const troupe = this.troupe()
    const permissions = this.permissions()
    if (!season || !troupe || !permissions) return []
    const admin = this.platformAdmin()
    const items: ScopeAdminMenuItem[] = []
    const { slug } = troupe
    if (admin || permissions.canManageSeasons) {
      items.push({ label: 'Modifier', icon: 'edit', action: () => this.editSeason(season) })
    }
    if (canEditSeasonEvents(permissions, { platformAdmin: admin })) {
      const routerLink = saisonEventCreatePath(slug, season.slug)
      if (troupe.spectaclesEnabled !== false) {
        items.push({ label: 'Nouveau spectacle', icon: 'theater_comedy', routerLink, queryParams: { kind: 'SHOW' } })
      }
      items.push({ label: 'Nouvel événement', icon: 'add', routerLink, queryParams: { kind: 'EVENT' } })
    }
    if (this.canCreatePoll()) {
      items.push({
        label: 'Nouveau sondage', icon: 'poll',
        routerLink: ['/troupes', slug, 'sondages', 'nouveau'],
        queryParams: { returnTo: 'troupe', returnSeasonSlug: season.slug },
      })
    }
    if (admin || permissions.canManageSeasonParticipants) {
      items.push({ label: 'Participants', icon: 'groups', routerLink: saisonAdminParticipantsPath(slug, season.slug) })
    }
    if (admin || permissions.canManageSeasonOrganizers) {
      items.push({
        label: 'Organisateur·ices', icon: 'supervisor_account',
        routerLink: saisonAdminMembresPath(slug, season.slug), queryParams: { onglet: 'organisateurs' },
      })
    }
    if (admin || permissions.canViewAuditSeason) {
      items.push({ label: "Journal d'audit", icon: 'history', routerLink: saisonAdminAuditPath(slug, season.slug) })
    }
    return items
  })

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
      block.eventTitle,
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

  protected openParticipantPreview(row: ParticipantStatisticsRow): void {
    if (!row.userSlug) {
      return
    }
    const troupe = this.troupe()
    const season = this.selectedSeason()
    this.memberProfile.navigateToMemberGlance({
      userSlug: row.userSlug,
      troupeId: troupe?.id,
      seasonId: season?.id,
    })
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
    this.allSeasons.set(seasons)
    const picked = pickDefaultSeason(this.activeSeasons(), troupeId)
    if (picked) {
      rememberLastVisitedSeasonSlug(picked.slug, troupeId)
      this.selectedSeasonId.set(picked.id)
      await this.loadSeasonDashboard(picked.id, slugRequestId ?? this.slugRequestId)
    } else {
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
    this.peopleExpanded.set(false)
    this.statsRows.set([])
    this.statsEvents.set([])
    this.statsMonthKeys.set([])
    this.confirmedCompositionsCount.set(0)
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

    this.permissions.set(null)
    this.canCreatePoll.set(false)
    const [statsResult, workspaceResult, pollTargets] = await Promise.all([
      this.statsApi.loadStatistics(seasonId),
      this.seasonApi.getSeasonWorkspace(seasonId, { eventPage: 0, eventSize: TEASER_EVENT_CAP }),
      this.pollApi.listTargets().catch(() => []),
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
      this.confirmedCompositionsCount.set(statsResult.data.confirmedCompositionsCount ?? 0)
    } else {
      this.statsLoadError.set(true)
      this.statsRows.set([])
      this.statsEvents.set([])
      this.statsMonthKeys.set([])
      this.confirmedCompositionsCount.set(0)
    }

    if (workspaceResult.ok && workspaceResult.data) {
      this.permissions.set(workspaceResult.data.permissions)
      this.canCreatePoll.set(pollTargets.some(group => group.id === this.troupe()?.id))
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
