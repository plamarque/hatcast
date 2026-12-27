import { themedLogo } from '../../core/troupes/themed-logo'
import { Component, computed, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatDialog, MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar'
import { MatTabsModule } from '@angular/material/tabs'
import { ActivatedRoute, ParamMap, Router } from '@angular/router'
import { Subscription } from 'rxjs'
import { distinctUntilChanged, map } from 'rxjs/operators'
import { toSignal } from '@angular/core/rxjs-interop'

import {
  AvailabilityApiService,
  type EventAvailabilitySummary,
} from '../../core/availability/availability-api.service'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'
import { resolveActorScope } from '../../core/analytics/organizer-analytics'
import { resolveNotificationLinkTab } from '../../core/analytics/notification-link-tab'
import type { Fr47NotificationLinkTab } from '../../core/analytics/fr47-event-names'
import { AuthApiService, type UserSummary } from '../../core/auth/auth-api.service'
import { MemberShellBootstrapService } from '../../core/member-shell/member-shell-bootstrap.service'
import {
  type EventDetailTab,
  eventDetailTabToQuery,
  isEventDetailTabParamKnown,
  resolveEventDetailTab,
} from '../../core/events/event-detail-tabs'
import { EventApiService, type EventPageTab, type EventPageResponse, type EventResponse } from '../../core/events/event-api.service'
import {
  type MySeasonPermissions,
  type OrganizerResponse,
} from '../../core/permissions/organizer-api.service'
import { canEditSeasonEvents, canManageComposition as canManageCompositionForEvent, canManageEvents as canManageEventsForSeason } from '../../core/permissions/organizer-permissions'
import { canShowDisposExplainability } from '../../core/composition/composition-explainability'
import { TroupeSeasonResolverService } from '../../core/troupes/troupe-season-resolver.service'
import type { TroupeCategory } from '../../core/troupes/troupe-api.service'
import { type ParticipantSelector } from '../../core/participants/participant-api.service'
import { rememberCurrentUrlForPostLogin } from '../../core/navigation/auth-redirect.helper'
import {
  saisonEventParticipantsAdminPath,
  saisonEventPath,
  saisonEventEditPath,
  saisonWorkspacePath,
} from '../../core/navigation/troupe-routes'
import { UUID_IN_PATH_REGEX } from '../../core/navigation/url-slug'
import type { ScopeAdminMenuItem } from '../../shared/scope-admin-menu/scope-admin-menu'
import {
  ConfirmDialog,
  type ConfirmDialogData,
} from '../seasons-list/confirm-dialog'
import { EventDisposTab } from '../../shared/availability/event-dispos-tab'
import { EventActiviteTab } from '../../shared/availability/event-activite-tab'
import { EventDetailHeader } from './event-detail-header'
import type { CompositionEquipeStatus } from '../../core/composition/composition-equipe-status'
import type { CompositionResponse } from '../../core/composition/composition-api.service'
import { CompositionApiService } from '../../core/composition/composition-api.service'
import {
  computeCompositionLifecycleView,
  computeRawCompositionLifecycle,
} from '../../core/composition/composition-lifecycle'
import { canValidateComposition as resolveCanValidateComposition } from '../../core/composition/composition-equipe-actions'
import { normalizeRoleSlots, roleSlotsEqual } from '../../core/events/event-types'
import { EventEquipeTab } from './event-equipe-tab'
import { EventInfosTab } from './event-infos-tab'
import { isEventDraft } from '../../core/events/event-draft'
import {
  openAvailabilityNudgeDialog,
  openEventAnnounceDialog,
} from '../../shared/share-announce/share-announce-open'

function findLinkedSeasonParticipant(
  selectors: ParticipantSelector[],
  user: UserSummary,
): ParticipantSelector | null {
  const byUserId = selectors.find((p) => p.userId === user.id)
  if (byUserId) {
    return byUserId
  }
  const name = user.displayName?.trim()
  if (!name) {
    return null
  }
  return (
    selectors.find(
      (p) => p.displayName.localeCompare(name, undefined, { sensitivity: 'accent' }) === 0,
    ) ?? null
  )
}

@Component({
  selector: 'app-event-detail',
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTabsModule,
    EventDetailHeader,
    EventDisposTab,
    EventActiviteTab,
    EventEquipeTab,
    EventInfosTab,
  ],
  templateUrl: './event-detail.html',
  styleUrl: './event-detail.scss',
})
export class EventDetail implements OnDestroy, OnInit {
  private readonly analytics = inject(ProductAnalyticsService)
  private readonly auth = inject(AuthApiService)
  private readonly memberBootstrap = inject(MemberShellBootstrapService)
  private readonly troupeSeasonResolver = inject(TroupeSeasonResolverService)
  private readonly eventsApi = inject(EventApiService)
  private readonly compositionApi = inject(CompositionApiService)
  private readonly availabilityApi = inject(AvailabilityApiService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly snack = inject(MatSnackBar)
  private readonly dialog = inject(MatDialog)
  private routeSubscription = Subscription.EMPTY
  private querySubscription = Subscription.EMPTY
  private loadRequestId = 0
  private compositionLoadRequestId = 0
  private compositionLoadInFlight = false
  private tabBootstrapInFlight: { tab: EventPageTab } | null = null
  private infosBootstrapInFlight: object | null = null
  /** Link tab of the URL that opened this event; in-app tab changes never set it. */
  private pendingNotificationLinkTab: Fr47NotificationLinkTab | null = null
  private tabBootstrapLoaded = signal<Record<EventPageTab, boolean>>({
    infos: false,
    dispos: false,
    equipe: false,
  })
  protected readonly disposBootstrapError = signal(false)
  protected readonly isDisposBootstrapReady = computed(() => this.tabBootstrapLoaded().dispos)

  protected readonly slug = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('seasonSlug') ?? '')),
    { initialValue: '' },
  )
  protected readonly routeTroupeSlug = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('troupeSlug') ?? '')),
    { initialValue: '' },
  )
  protected readonly eventSlug = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('eventSlug') ?? '')),
    { initialValue: '' },
  )

  protected readonly loading = signal(true)
  protected readonly event = signal<EventResponse | null>(null)
  protected readonly seasonId = signal('')
  protected readonly troupeId = signal('')
  protected readonly user = signal<UserSummary | null>(null)
  protected readonly seasonPermissions = signal<MySeasonPermissions | null>(null)
  protected readonly platformAdmin = signal(false)
  protected readonly canSwitchSubject = computed(() => this.canManageComposition())
  protected readonly linkedParticipantId = signal<string | null>(null)
  protected readonly linkedParticipantName = signal<string | null>(null)
  protected readonly disposTab = viewChild(EventDisposTab)
  protected readonly activeTab = signal<EventDetailTab>('dispos')
  protected readonly organizersReloadTrigger = signal(0)
  protected readonly showConfirmPending = signal(false)
  protected readonly contextTroupeName = signal('')
  protected readonly contextTroupeSlug = signal('')
  private readonly logoSource = signal<{ logoUrl?: string | null; darkLogoUrl?: string | null } | null>(null)
  protected readonly contextTroupeLogoUrl = () => themedLogo(this.logoSource())
  protected readonly contextLeagueTitle = signal('')
  protected readonly contextSeasonSlug = signal('')
  protected readonly composition = signal<CompositionResponse | null>(null)
  protected readonly equipeStatus = signal<CompositionEquipeStatus | null>(null)
  protected readonly compositionLoaded = signal(false)
  protected readonly compositionInteractionBlocked = signal(false)
  protected readonly disposSummary = signal<EventAvailabilitySummary | null>(null)
  protected readonly infosBootstrapError = signal(false)
  protected readonly infosOrganizers = signal<OrganizerResponse[] | null>(null)
  protected readonly infosCategories = signal<TroupeCategory[] | null>(null)
  protected readonly disposBootstrapSummary = signal<EventAvailabilitySummary | null>(null)
  protected readonly hasUnknownAvailability = signal(false)

  protected readonly canManageEvents = computed(() =>
    canManageEventsForSeason(this.seasonPermissions(), { platformAdmin: this.platformAdmin() }),
  )
  protected readonly canManageTroupe = computed(
    () =>
      this.platformAdmin() || this.seasonPermissions()?.canManageMembers === true,
  )
  protected readonly canManageSeasonParticipants = computed(
    () => this.seasonPermissions()?.canManageSeasonParticipants === true,
  )
  protected readonly canManageSeasonOrganizersOnly = computed(() => {
    const perms = this.seasonPermissions()
    if (!perms) return false
    return perms.canManageSeasonOrganizers && perms.canManageMembers !== true
  })
  protected readonly canManageSettings = computed(
    () =>
      this.canManageSeasonParticipants() ||
      this.canManageSeasonOrganizersOnly(),
  )
  protected readonly informationDraft = computed(() => {
    const ev = this.event()
    return ev?.participationMode === 'INFORMATION' && ev.availabilityOpenedAt === null
  })
  protected readonly canArchiveInformationDraft = computed(() =>
    this.informationDraft() && canEditSeasonEvents(this.seasonPermissions(), { platformAdmin: this.platformAdmin() }),
  )
  protected readonly changingDraftArchive = signal(false)

  protected readonly eventAdminItems = computed<ScopeAdminMenuItem[]>(() => {
    const slug = this.slug()
    const ev = this.event()
    if (!slug || !ev) {
      return []
    }
    const items: ScopeAdminMenuItem[] = []
    if (this.canAnnouncePublishedEvent()) {
      items.push({
        label: 'Annoncer',
        icon: 'campaign',
        action: () => this.openAnnounceEvent(),
      })
    }
    if (this.canRelanceDispos()) {
      items.push({
        label: 'Relance dispos',
        icon: 'notifications_active',
        action: () => this.openRelanceDispos(),
      })
    }
    if (this.canOpenEventParticipantsAdmin(ev.id)) {
      items.push({
        label: 'Participants',
        icon: 'groups',
        action: () => this.openEventParticipantsAdmin(),
      })
    }
    if (this.canManageEvents() && !this.informationDraft() && !ev.archived) {
      items.push({
        label: 'Désactiver',
        icon: 'archive',
        action: () => this.confirmArchive(),
      })
    }
    if (this.canManageEvents() && !this.informationDraft() && ev.archived) {
      items.push({
        label: 'Réactiver',
        icon: 'unarchive',
        action: () => this.confirmUnarchive(),
      })
    }
    return items
  })
  protected readonly canManageComposition = computed(() => {
    const ev = this.event()
    const perms = this.seasonPermissions()
    if (!ev) return false
    return canManageCompositionForEvent(perms, ev.id, {
      platformAdmin: this.platformAdmin(),
    })
  })
  protected readonly actorScope = computed(() => {
    const ev = this.event()
    const permissions = this.seasonPermissions()
    if (!permissions || !ev) return undefined
    return resolveActorScope(permissions, ev.id, {
      platformAdmin: this.platformAdmin(),
    })
  })
  protected readonly disposExplainabilityEnabled = computed(() => {
    const ev = this.event()
    if (!ev) {
      return false
    }
    return canShowDisposExplainability(ev, this.canManageComposition())
  })
  protected readonly canAnnouncePublishedEvent = computed(() => {
    const ev = this.event()
    if (!ev || ev.archived || isEventDraft(ev)) {
      return false
    }
    return this.canManageComposition()
  })
  protected readonly canRelanceDispos = computed(() => {
    if (!this.canManageComposition()) {
      return false
    }
    const ev = this.event()
    if (!ev || ev.participationMode === 'INFORMATION' || isEventDraft(ev) || ev.archived || ev.availabilityOpenedAt == null) {
      return false
    }
    const summary = this.disposSummary()
    if (summary) {
      return summary.participants.some((p) => p.status === 'unknown')
    }
    return this.hasUnknownAvailability()
  })
  protected readonly canValidateComposition = computed(() =>
    resolveCanValidateComposition({
      canManageComposition: this.canManageComposition(),
      composition: this.composition(),
      compositionInteractionBlocked: this.compositionInteractionBlocked(),
    }),
  )
  protected readonly eventIsDraft = computed(() => {
    const ev = this.event()
    return !!ev && isEventDraft(ev)
  })
  protected readonly canViewAuditEvent = computed(() => {
    const ev = this.event()
    const perms = this.seasonPermissions()
    if (!ev || !perms) return false
    return perms.canViewAuditSeason === true ||
      (perms.canViewAuditEvent === true && perms.eventOrganizerFor.includes(ev.id))
  })
  protected readonly showActiviteTab = computed(
    () => this.canViewAuditEvent() || !!this.linkedParticipantId(),
  )
  protected readonly showEventHeaderBack = computed(() => {
    const ev = this.event()
    return (
      !!ev &&
      !!this.contextTroupeName().trim() &&
      !!this.contextTroupeSlug().trim() &&
      !!this.contextLeagueTitle().trim() &&
      !!ev.title?.trim()
    )
  })
  protected readonly visibleTabs = computed((): EventDetailTab[] => {
    const ev = this.event()
    const workshop = ev?.eventNature === 'EVENT' || ev?.eventNature === 'STAGE' || ev?.eventNature === 'TRAINING'
    const surveyOnly = (workshop && !ev?.rolePoll && !ev?.manualSelection) ||
      (ev?.participationMode === 'AVAILABILITY' && ev.eventNature !== 'SHOW' && !ev.simpleTeamCapacity)
    const tabs: EventDetailTab[] = surveyOnly ? ['dispos'] : ['dispos', 'equipe']
    if (this.showActiviteTab()) {
      tabs.push('activite')
    }
    return tabs
  })
  async ngOnInit(): Promise<void> {
    const boot = await this.memberBootstrap.ensureReady()
    if (!boot.ok) {
      rememberCurrentUrlForPostLogin(this.router)
      await this.router.navigate(['/connexion'], { replaceUrl: true })
      return
    }
    const user = this.auth.sessionUser()
    if (!user) {
      rememberCurrentUrlForPostLogin(this.router)
      await this.router.navigate(['/connexion'], { replaceUrl: true })
      return
    }
    this.user.set(user)
    const session = await this.auth.ensureHatcastSession()
    this.platformAdmin.set(session.data?.platformAdmin === true)

    this.applyQueryParams(this.route.snapshot.queryParamMap)

    this.querySubscription = this.route.queryParamMap.subscribe((params) => {
      this.applyQueryParams(params)
    })

    this.routeSubscription = this.route.paramMap
      .pipe(
        map((p) => ({
          troupeSlug: p.get('troupeSlug') ?? '',
          seasonSlug: p.get('seasonSlug') ?? '',
          eventSlug: p.get('eventSlug') ?? '',
        })),
        distinctUntilChanged(
          (a, b) =>
            a.troupeSlug === b.troupeSlug &&
            a.seasonSlug === b.seasonSlug &&
            a.eventSlug === b.eventSlug,
        ),
      )
      .subscribe(({ troupeSlug, seasonSlug, eventSlug }) => {
        void this.loadEvent(troupeSlug, seasonSlug, eventSlug)
      })
  }

  ngOnDestroy(): void {
    this.routeSubscription.unsubscribe()
    this.querySubscription.unsubscribe()
  }

  private applyQueryParams(params: ParamMap): void {
    const tab = resolveEventDetailTab(params)
    this.activeTab.set(tab)
    if (tab !== 'equipe') this.equipeStatus.set(null)
    this.showConfirmPending.set(params.get('showConfirm') === 'true')

    const tabParam = params.get('tab')
    if (tabParam && (!isEventDetailTabParamKnown(tabParam) || ['infos', 'info'].includes(tabParam.toLowerCase()))) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { tab: eventDetailTabToQuery(tab) },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      })
    }
    this.ensureTabBootstrapLoaded()
  }

  protected onEquipeStatusChanged(status: CompositionEquipeStatus | null): void {
    if (this.activeTab() === 'equipe') this.equipeStatus.set(status)
  }

  protected onCompositionInteractionBlockedChange(blocked: boolean): void {
    this.compositionInteractionBlocked.set(blocked)
  }

  protected onTabChange(index: number): void {
    const tab = this.visibleTabs()[index] ?? 'dispos'
    if (tab !== 'equipe') {
      this.equipeStatus.set(null)
      this.compositionInteractionBlocked.set(false)
    }
    this.activeTab.set(tab)
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: eventDetailTabToQuery(tab) },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
    this.ensureTabBootstrapLoaded()
  }

  protected tabIndex(): number {
    return Math.max(0, this.visibleTabs().indexOf(this.activeTab()))
  }

  protected openEventParticipantsAdmin(): void {
    const ev = this.event()
    const slug = this.slug()
    const troupeSlug = this.routeTroupeSlug()
    if (!ev || !slug || !troupeSlug) {
      return
    }
    if (!this.canOpenEventParticipantsAdmin(ev.id)) {
      this.snack.open('Vous ne pouvez pas gérer les participants de ce spectacle.', 'OK', {
        duration: 5000,
      })
      return
    }
    void this.router.navigate(
      saisonEventParticipantsAdminPath(troupeSlug, slug, ev.slug ?? ev.id),
    )
  }

  private canManageBookingFor(eventId: string): boolean {
    const permissions = this.seasonPermissions()
    return this.canManageEvents() || permissions?.isSeasonOrganizer === true ||
      permissions?.eventOrganizerFor.includes(eventId) === true
  }

  protected canOpenEdit(): boolean {
    const ev = this.event()
    return !!ev && !ev.archived && (
      this.canManageBookingFor(ev.id) || this.canManageTroupe() || this.canManageEventOrganizersFor(ev.id) ||
      (this.canManageComposition() && !this.compositionInteractionBlocked())
    )
  }

  protected openEdit(): void {
    const ev = this.event()
    const seasonId = this.seasonId()
    if (!ev || !seasonId) {
      return
    }
    if (!this.canOpenEdit()) {
      this.snack.open('Vous ne pouvez pas modifier ce spectacle.', 'OK', { duration: 5000 })
      return
    }
    if (this.compositionInteractionBlocked()) {
      this.snack.open('Attends la fin de l’opération en cours.', 'OK', { duration: 4000 })
      return
    }
    void this.router.navigate(saisonEventEditPath(this.routeTroupeSlug(), this.slug(), ev.slug ?? ev.id), {
      queryParams: { returnTab: eventDetailTabToQuery(this.activeTab()) },
    })
  }

  protected openAnnounceEvent(): void {
    const ev = this.event()
    const seasonId = this.seasonId()
    const seasonSlug = this.slug()
    const troupeSlug = this.contextTroupeSlug() || this.routeTroupeSlug()
    if (!ev || !seasonId || !seasonSlug || !troupeSlug) {
      return
    }
    if (!this.canAnnouncePublishedEvent()) {
      return
    }
    openEventAnnounceDialog(this.dialog, {
      seasonId,
      seasonSlug,
      troupeSlug,
      troupeId: this.troupeId(),
      actorScope: this.actorScope(),
      event: ev,
    })
  }

  protected openRelanceDispos(allRecipients = false): void {
    const ev = this.event()
    const seasonId = this.seasonId()
    const seasonSlug = this.slug()
    const troupeSlug = this.contextTroupeSlug() || this.routeTroupeSlug()
    if (!ev || !seasonId || !seasonSlug || !troupeSlug) {
      return
    }
    if (!this.canRelanceDispos()) {
      return
    }
    openAvailabilityNudgeDialog(this.dialog, {
      seasonId,
      seasonSlug,
      troupeSlug,
      troupeId: this.troupeId(),
      actorScope: this.actorScope(),
      event: ev,
      allRecipients,
    })
  }

  protected onDisposSummaryChanged(summary: EventAvailabilitySummary): void {
    if (summary.eventId !== this.event()?.id) return
    this.disposSummary.set(summary)
    // The Dispos child is recreated on tab changes; reopen it with the latest answers.
    this.disposBootstrapSummary.set(summary)
    this.hasUnknownAvailability.set(summary.participants.some((p) => p.status === 'unknown'))
  }

  private applyEventDetailUpdate(before: EventResponse, after: EventResponse): void {
    if (before.participationMode !== after.participationMode) {
      this.onEventInfosUpdated(after)
    } else {
      this.event.set(after)
      this.refreshDisposSummaryIfLoaded(after)
    }
    const message = this.eventUpdateSnackMessage(before, after)
    this.snack.open(message, 'OK', { duration: 4000 })
  }

  private eventUpdateSnackMessage(before: EventResponse, after: EventResponse): string {
    const wasOpen = before.availabilityOpenedAt != null
    const isOpen = after.availabilityOpenedAt != null
    if (wasOpen && !isOpen) {
      return 'Spectacle remis en brouillon.'
    }
    if (!wasOpen && isOpen) {
      return after.participationMode === 'INFORMATION' ? 'Annonce publiée.' : after.eventNature === 'SHOW' || !after.eventNature ? 'Spectacle publié.' : 'Événement publié.'
    }
    return 'Spectacle mis à jour.'
  }

  protected confirmDraftArchive(): void {
    const ev = this.event()
    if (!ev || !this.canArchiveInformationDraft() || this.changingDraftArchive()) return
    const archived = !ev.archived
    const action = archived ? 'Archiver' : 'Restaurer'
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: action + ' le brouillon',
        message: archived
          ? `Archiver « ${ev.title} » ? Le brouillon disparaîtra des listes. Tu pourras le restaurer depuis cette fiche.`
          : `Restaurer « ${ev.title} » dans la liste des brouillons ? Il restera non publié.`,
        confirmLabel: action,
      },
    })
    ref.afterClosed().subscribe(ok => {
      if (ok && this.event() === ev && this.canArchiveInformationDraft()) {
        void this.setDraftArchived(ev, archived)
      }
    })
  }

  private async setDraftArchived(ev: EventResponse, archived: boolean): Promise<void> {
    const seasonId = this.seasonId()
    if (!seasonId || this.changingDraftArchive()) return
    this.changingDraftArchive.set(true)
    try {
      const result = await this.eventsApi.setInformationDraftArchived(seasonId, ev.id, archived)
      if (this.event()?.id !== ev.id) return
      if (!result.ok || !result.data) {
        const message = result.status === 409
          ? 'Le brouillon a changé. Recharge la fiche.'
          : archived ? 'Archivage impossible.' : 'Restauration impossible.'
        this.snack.open(message, 'OK', { duration: 6000 })
        return
      }
      this.event.set(result.data)
      this.snack.open(archived ? 'Brouillon archivé.' : 'Brouillon restauré.', 'OK', { duration: 4000 })
    } finally {
      this.changingDraftArchive.set(false)
    }
  }

  protected confirmArchive(): void {
    const ev = this.event()
    if (!ev) {
      return
    }
    if (!this.canManageEvents()) {
      this.snack.open('Vous ne pouvez pas désactiver ce spectacle.', 'OK', { duration: 5000 })
      return
    }
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: 'Désactiver le spectacle',
        message: `Désactiver « ${ev.title} » ? Il disparaîtra de l’agenda.`,
        confirmLabel: 'Désactiver',
      },
    })
    ref.afterClosed().subscribe((ok) => {
      if (ok) {
        void this.runArchive(ev)
      }
    })
  }

  private async runArchive(ev: EventResponse): Promise<void> {
    const seasonId = this.seasonId()
    const slug = this.slug()
    const troupeSlug = this.routeTroupeSlug()
    if (!seasonId || !slug || !troupeSlug) {
      return
    }
    const r = await this.eventsApi.archiveEvent(seasonId, ev.id)
    if (r.ok) {
      this.snack.open('Spectacle désactivé.', 'OK', { duration: 4000 })
      await this.router.navigate(saisonWorkspacePath(troupeSlug, slug))
    } else {
      this.snack.open('Désactivation impossible.', 'OK', { duration: 6000 })
    }
  }

  protected confirmUnarchive(): void {
    const ev = this.event()
    if (!ev) {
      return
    }
    if (!this.canManageEvents()) {
      this.snack.open('Vous ne pouvez pas réactiver ce spectacle.', 'OK', { duration: 5000 })
      return
    }
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: 'Réactiver le spectacle',
        message: `Réactiver « ${ev.title} » ? Il réapparaîtra dans l’agenda.`,
        confirmLabel: 'Réactiver',
      },
    })
    ref.afterClosed().subscribe((ok) => {
      if (ok) {
        void this.runUnarchive(ev)
      }
    })
  }

  private async runUnarchive(ev: EventResponse): Promise<void> {
    const seasonId = this.seasonId()
    if (!seasonId) {
      return
    }
    const r = await this.eventsApi.unarchiveEvent(seasonId, ev.id)
    if (r.ok && r.data) {
      this.event.set(r.data)
      this.refreshDisposSummaryIfLoaded(r.data)
      this.snack.open('Spectacle réactivé.', 'OK', { duration: 4000 })
    } else {
      this.snack.open('Réactivation impossible.', 'OK', { duration: 6000 })
    }
  }

  protected onEventInfosUpdated(updated: EventResponse): void {
    const previous = this.event()
    if (previous?.id === updated.id && (previous.participationMode !== updated.participationMode || previous.simpleTeamCapacity !== updated.simpleTeamCapacity)) {
      this.event.set(updated)
      this.composition.set(null)
      this.compositionLoaded.set(false)
      this.compositionLoadRequestId += 1
      this.compositionLoadInFlight = false
      this.tabBootstrapInFlight = null
      this.equipeStatus.set(null)
      this.disposSummary.set(null)
      this.disposBootstrapSummary.set(null)
      this.tabBootstrapLoaded.set({ infos: true, dispos: false, equipe: false })
      this.onTabChange(updated.simpleTeamCapacity != null && previous.simpleTeamCapacity == null ? this.visibleTabs().indexOf('equipe') : 0)
      return
    }
    const current = updated.teamStatusBadge == null && previous?.id === updated.id
      ? { ...updated, teamStatusBadge: previous.teamStatusBadge, compositionLifecycle: previous.compositionLifecycle }
      : updated
    this.event.set(current)
    if (updated.teamStatusBadge == null) void this.refreshEventStatus(current)
    this.refreshDisposSummaryIfLoaded(updated)
    if (
      previous != null &&
      !roleSlotsEqual(
        normalizeRoleSlots(previous.roleSlots),
        normalizeRoleSlots(updated.roleSlots),
      )
    ) {
      this.composition.set(null)
      this.compositionLoaded.set(false)
      this.compositionLoadRequestId += 1
      this.compositionLoadInFlight = false
      const seasonId = this.seasonId()
      if (seasonId) {
        void this.loadComposition(seasonId, updated.id)
      }
    }
  }

  private async refreshEventStatus(event: EventResponse): Promise<void> {
    const seasonId = this.seasonId()
    const segment = event.slug || this.eventSlug()
    if (!seasonId || !segment) return
    const requestId = this.loadRequestId
    try {
      const result = await this.eventsApi.getEventPage(seasonId, segment, {
        tab: this.eventDetailTabToPageTab(this.activeTab()),
        bySlug: !UUID_IN_PATH_REGEX.test(segment),
      })
      if (requestId !== this.loadRequestId || this.event() !== event || !result.ok || !result.data) return
      this.event.set({ ...event, teamStatusBadge: result.data.event.teamStatusBadge, compositionLifecycle: result.data.event.compositionLifecycle })
    } catch {
      // Keep the last known status if refreshing it fails.
    }
  }

  private maybeCaptureNotificationLinkOpened(): void {
    const linkTab = this.pendingNotificationLinkTab
    const ev = this.event()
    const seasonId = this.seasonId()
    const troupeId = this.troupeId()
    if (!linkTab || !ev || !seasonId || !troupeId) {
      return
    }
    this.pendingNotificationLinkTab = null
    this.analytics.captureNotificationLinkOpened(
      this.analyticsContext(ev.id, seasonId, troupeId),
      { link_tab: linkTab },
    )
  }

  /** Patch event lifecycle fields from composition response — avoids redundant full reload (PERF-001). */
  protected syncCompositionFromEquipe(composition: CompositionResponse): void {
    const ev = this.event()
    if (!ev) {
      return
    }
    const prevComposition = this.composition()
    const roleSlots = normalizeRoleSlots(ev.roleSlots)
    const prevLifecycle = computeRawCompositionLifecycle(prevComposition, roleSlots, ev.manualSelection)
    this.composition.set(composition)
    this.compositionLoaded.set(true)
    const nextLifecycle = computeRawCompositionLifecycle(composition, roleSlots, ev.manualSelection)
    if (nextLifecycle === 'complete' && prevLifecycle !== 'complete') {
      this.analytics.captureCompositionAllConfirmationsReceived(
        this.analyticsContext(ev.id, this.seasonId(), this.troupeId()),
        {
          validated_at: composition.validatedAt ?? null,
          completed_at: new Date().toISOString(),
        },
      )
    }
    const lifecycleView = computeCompositionLifecycleView(
      composition,
      normalizeRoleSlots(ev.roleSlots),
      this.canManageComposition(),
      ev.manualSelection,
    )
    this.event.set({
      ...ev,
      compositionLifecycle: lifecycleView.compositionLifecycle,
      compositionPublishedAt: composition.publishedAt ?? null,
      teamStatusBadge: lifecycleView.teamStatusBadge,
    })
  }

  private async reloadEvent(message: string): Promise<void> {
    const troupeSlug = this.routeTroupeSlug()
    const seasonSlug = this.slug()
    const eventSlug = this.event()?.slug ?? this.eventSlug()
    if (!troupeSlug || !seasonSlug || !eventSlug) {
      return
    }
    await this.loadEvent(troupeSlug, seasonSlug, eventSlug, { silent: true })
    this.snack.open(message, 'OK', { duration: 4000 })
  }

  private async loadEvent(
    troupeSlug: string,
    seasonSlug: string,
    routeSegment: string,
    options: { silent?: boolean } = {},
  ): Promise<void> {
    const requestId = ++this.loadRequestId
    if (!options.silent) {
      this.loading.set(true)
      this.event.set(null)
      this.composition.set(null)
      this.equipeStatus.set(null)
      this.compositionLoaded.set(false)
      this.compositionLoadInFlight = false
      this.disposSummary.set(null)
      this.disposBootstrapSummary.set(null)
      this.disposBootstrapError.set(false)
      this.hasUnknownAvailability.set(false)
      this.infosOrganizers.set(null)
      this.infosCategories.set(null)
      this.infosBootstrapError.set(false)
      this.infosBootstrapInFlight = null
      this.tabBootstrapLoaded.set({ infos: false, dispos: false, equipe: false })
      this.tabBootstrapInFlight = null
      this.resetResolvedContext()
      this.pendingNotificationLinkTab = resolveNotificationLinkTab(this.route.snapshot.queryParamMap)
    }
    if (!troupeSlug || !seasonSlug || !routeSegment) {
      this.loading.set(false)
      return
    }

    const resolved = await this.troupeSeasonResolver.resolveSeasonInTroupe(
      troupeSlug,
      seasonSlug,
    )
    if (requestId !== this.loadRequestId) {
      return
    }
    if (resolved.kind === 'no-membership' || resolved.kind === 'error' || resolved.kind === 'not-found') {
      this.resetResolvedContext()
      this.loading.set(false)
      this.snack.open('Impossible de charger la saison.', 'OK', { duration: 6000 })
      return
    }
    if (resolved.kind === 'ambiguous') {
      this.resetResolvedContext()
      this.loading.set(false)
      this.snack.open('Impossible de charger la saison.', 'OK', { duration: 6000 })
      return
    }

    this.seasonId.set(resolved.season.id)
    this.troupeId.set(resolved.troupe.id)
    this.contextTroupeName.set(resolved.troupe.name)
    this.contextTroupeSlug.set(resolved.troupe.slug)
    this.logoSource.set(resolved.troupe)
    this.contextLeagueTitle.set(resolved.season.title)
    this.contextSeasonSlug.set(resolved.season.slug)
    const isUuidSegment = UUID_IN_PATH_REGEX.test(routeSegment)
    const pageTab = this.eventDetailTabToPageTab(this.activeTab())
    const pageResult = await this.eventsApi.getEventPage(resolved.season.id, routeSegment, {
      tab: pageTab,
      bySlug: !isUuidSegment,
    })

    if (requestId !== this.loadRequestId) {
      return
    }
    this.loading.set(false)
    if (!pageResult.ok || !pageResult.data) {
      this.resetResolvedContext()
      if (pageResult.status === 403) {
        this.snack.open('Accès refusé à ce spectacle.', 'Mon agenda', { duration: 6000 })
        await this.router.navigate(['/agenda'])
        return
      }
      this.snack.open('Spectacle introuvable.', 'OK', { duration: 6000 })
      if (pageResult.status === 404 && resolved.season.slug) {
        await this.router.navigate(
          saisonWorkspacePath(resolved.troupe.slug, resolved.season.slug),
        )
      }
      return
    }
    this.applyEventPageResponse(pageResult.data, pageTab, { markTabLoaded: pageTab })
    const found = pageResult.data.event
    if (pageTab !== 'infos') void this.loadInfosBootstrap(found.slug || routeSegment)
    else if (pageResult.data.categories == null) this.infosBootstrapError.set(true)
    if (isUuidSegment && found.slug && found.slug !== routeSegment) {
      await this.router.navigate(
        saisonEventPath(resolved.troupe.slug, resolved.season.slug, found.slug),
        {
        queryParams: this.route.snapshot.queryParams,
        replaceUrl: true,
      })
      return
    }
    this.maybeCaptureNotificationLinkOpened()
    this.clampActiveTab()
    this.ensureTabBootstrapLoaded()
  }

  protected retryInfosBootstrap(): void {
    const event = this.event()
    if (event) void this.loadInfosBootstrap(event.slug || this.eventSlug())
  }

  private async loadInfosBootstrap(routeSegment: string, refreshEvent = false): Promise<void> {
    if (this.infosBootstrapInFlight || !this.seasonId() || !routeSegment) return
    const request = {}
    this.infosBootstrapInFlight = request
    this.infosBootstrapError.set(false)
    const requestId = this.loadRequestId
    const seasonId = this.seasonId()
    const eventAtRequest = this.event()
    const eventId = eventAtRequest?.id
    try {
      const result = await this.eventsApi.getEventPage(seasonId, routeSegment, {
        tab: 'infos', bySlug: !UUID_IN_PATH_REGEX.test(routeSegment),
      })
      if (this.infosBootstrapInFlight !== request || requestId !== this.loadRequestId || eventId !== this.event()?.id) return
      if (!result.ok || !result.data || result.data.categories == null) {
        this.infosBootstrapError.set(true)
        return
      }
      if (refreshEvent && this.event() === eventAtRequest) this.event.set(result.data.event)
      this.infosCategories.set(result.data.categories)
      if (result.data.organizers != null) this.infosOrganizers.set(result.data.organizers)
      this.tabBootstrapLoaded.update((loaded) => ({ ...loaded, infos: true }))
    } catch {
      if (this.infosBootstrapInFlight === request && requestId === this.loadRequestId && eventId === this.event()?.id) this.infosBootstrapError.set(true)
    } finally {
      if (this.infosBootstrapInFlight === request) this.infosBootstrapInFlight = null
    }
  }

  private eventDetailTabToPageTab(tab: EventDetailTab): EventPageTab {
    if (tab === 'dispos') {
      return 'dispos'
    }
    if (tab === 'equipe') {
      return 'equipe'
    }
    return 'infos'
  }

  private applyEventPageResponse(
    page: EventPageResponse,
    tab: EventPageTab,
    options: { markTabLoaded?: EventPageTab } = {},
  ): void {
    const found = page.event
    this.event.set(found)
    this.seasonPermissions.set(page.permissions)
    const user = this.user()
    const linked =
      page.participantSelectors && user
        ? findLinkedSeasonParticipant(page.participantSelectors, user)
        : null
    this.linkedParticipantId.set(linked?.id ?? null)
    this.linkedParticipantName.set(linked?.displayName ?? null)
    this.hasUnknownAvailability.set(page.hasUnknownAvailability === true)

    if (tab === 'infos') {
      if (page.organizers != null) {
        this.infosOrganizers.set(page.organizers)
      }
      if (page.categories != null) {
        this.infosCategories.set(page.categories)
      }
    }
    if (tab === 'dispos' && page.availabilitySummary != null) {
      this.disposSummary.set(page.availabilitySummary)
      this.disposBootstrapSummary.set(page.availabilitySummary)
    }
    if (tab === 'equipe' && page.composition != null) {
      this.composition.set(page.composition)
      this.compositionLoaded.set(true)
      this.compositionLoadInFlight = false
      this.captureWorkspaceOpened(found.id, this.seasonId(), page.composition)
    }

    const markTab = options.markTabLoaded ?? tab
    this.tabBootstrapLoaded.update((loaded) => ({ ...loaded, [markTab]: true }))
  }

  private ensureTabBootstrapLoaded(): void {
    const tab = this.activeTab()
    const pageTab = this.eventDetailTabToPageTab(tab)
    if (this.tabBootstrapLoaded()[pageTab]) {
      this.ensureCompositionLoaded()
      return
    }
    if (this.tabBootstrapInFlight != null) {
      return
    }
    const ev = this.event()
    const seasonId = this.seasonId()
    const routeSegment = this.event()?.slug ?? this.eventSlug()
    if (!ev || !seasonId || !routeSegment) {
      this.ensureCompositionLoaded()
      return
    }
    void this.loadTabBootstrap(routeSegment, pageTab)
  }

  private async loadTabBootstrap(
    routeSegment: string,
    tab: EventPageTab,
  ): Promise<void> {
    if (this.tabBootstrapInFlight != null) {
      return
    }
    const bootstrap = { tab }
    if (tab === 'dispos') this.disposBootstrapError.set(false)
    this.tabBootstrapInFlight = bootstrap
    const requestId = this.loadRequestId
    const seasonId = this.seasonId()
    const eventAtRequest = this.event()
    if (!seasonId) {
      this.tabBootstrapInFlight = null
      return
    }
    try {
      const isUuidSegment = UUID_IN_PATH_REGEX.test(routeSegment)
      const pageResult = await this.eventsApi.getEventPage(seasonId, routeSegment, {
        tab,
        bySlug: !isUuidSegment,
      })
      if (requestId !== this.loadRequestId) {
        return
      }
      if (this.eventDetailTabToPageTab(this.activeTab()) !== tab) {
        return
      }
      if (!pageResult.ok || !pageResult.data) {
        if (pageResult.status === 403) {
          this.snack.open('Accès refusé à ce spectacle.', 'Mon agenda', { duration: 6000 })
          await this.router.navigate(['/agenda'])
          return
        }
        if (tab === 'equipe') {
          this.ensureCompositionLoaded()
        } else if (tab === 'dispos') {
          this.disposBootstrapError.set(true)
        }
        return
      }
      const currentEvent = this.event()
      const page = currentEvent && currentEvent !== eventAtRequest
        ? { ...pageResult.data, event: currentEvent }
        : pageResult.data
      this.applyEventPageResponse(page, tab, { markTabLoaded: tab })
      this.ensureCompositionLoaded()
    } catch {
      if (requestId === this.loadRequestId && this.eventDetailTabToPageTab(this.activeTab()) === tab) {
        if (tab === 'dispos') this.disposBootstrapError.set(true)
        if (tab === 'equipe') this.ensureCompositionLoaded()
      }
    } finally {
      if (this.tabBootstrapInFlight === bootstrap) {
        this.tabBootstrapInFlight = null
        if (this.eventDetailTabToPageTab(this.activeTab()) !== tab) {
          this.ensureTabBootstrapLoaded()
        }
      }
    }
  }

  protected retryDisposBootstrap(): void {
    this.disposBootstrapError.set(false)
    this.ensureTabBootstrapLoaded()
  }

  private clampActiveTab(): void {
    if (!this.visibleTabs().includes(this.activeTab())) {
      this.activeTab.set('dispos')
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { tab: eventDetailTabToQuery('dispos') },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      })
    }
  }

  private resetResolvedContext(): void {
    this.contextTroupeName.set('')
    this.contextTroupeSlug.set('')
    this.logoSource.set(null)
    this.contextLeagueTitle.set('')
    this.contextSeasonSlug.set('')
  }

  private refreshDisposSummaryIfLoaded(event: EventResponse): void {
    if (this.disposSummary() == null) {
      return
    }
    void this.loadDisposSummary(event)
  }

  private ensureCompositionLoaded(): void {
    if (this.activeTab() !== 'equipe') {
      return
    }
    const ev = this.event()
    const seasonId = this.seasonId()
    if (!ev || !seasonId) {
      return
    }
    if (this.compositionLoaded()) {
      if (this.composition() != null) {
        this.captureWorkspaceOpened(ev.id, seasonId, this.composition()!)
        return
      }
      this.compositionLoaded.set(false)
    }
    if (this.compositionLoadInFlight) {
      return
    }
    void this.loadComposition(seasonId, ev.id)
  }

  private async loadDisposSummary(event: EventResponse): Promise<void> {
    const seasonId = this.seasonId()
    const perms = this.seasonPermissions()
    if (
      !seasonId ||
      !canManageCompositionForEvent(perms, event.id, { platformAdmin: this.platformAdmin() })
    ) {
      this.disposSummary.set(null)
      return
    }
    if (event.participationMode === 'INFORMATION' || isEventDraft(event) || event.archived || event.availabilityOpenedAt == null) {
      this.disposSummary.set(null)
      this.hasUnknownAvailability.set(false)
      return
    }
    const requestId = this.loadRequestId
    const result = await this.availabilityApi.getEventAvailabilitySummary(seasonId, event.id, false)
    if (requestId !== this.loadRequestId) {
      return
    }
    if (result.ok && result.data) {
      this.onDisposSummaryChanged(result.data)
    } else {
      this.disposSummary.set(null)
    }
  }

  private captureWorkspaceOpened(eventId: string, seasonId: string, composition: CompositionResponse): void {
    if (this.activeTab() !== 'equipe' || !this.seasonPermissions() || !this.canManageComposition()) return
    this.analytics.captureCompositionWorkspaceOpened(
      this.analyticsContext(eventId, seasonId, this.troupeId()),
      composition.publishedAt ? 'published' : composition.validatedAt ? 'validated' : 'draft',
    )
  }

  private async loadComposition(seasonId: string, eventId: string): Promise<void> {
    if (this.compositionLoadInFlight) {
      return
    }
    this.compositionLoadInFlight = true
    const pageRequestId = this.loadRequestId
    const compositionRequestId = ++this.compositionLoadRequestId
    try {
      const result = await this.compositionApi.getComposition(seasonId, eventId)
      if (
        pageRequestId !== this.loadRequestId ||
        compositionRequestId !== this.compositionLoadRequestId
      ) {
        return
      }
      if (seasonId !== this.seasonId() || eventId !== this.event()?.id) {
        return
      }
      if (result.ok && result.data) {
        this.composition.set(result.data)
        this.captureWorkspaceOpened(eventId, seasonId, result.data)
      } else {
        this.composition.set(null)
      }
      this.compositionLoaded.set(true)
    } finally {
      if (
        pageRequestId === this.loadRequestId &&
        compositionRequestId === this.compositionLoadRequestId
      ) {
        this.compositionLoadInFlight = false
      }
    }
  }

  private analyticsContext(eventId: string, seasonId: string, troupeId: string) {
    const actorScope = this.actorScope()
    return {
      ...this.analytics.eventContext(eventId, seasonId, troupeId),
      ...(actorScope ? { actor_scope: actorScope } : {}),
    }
  }

  protected canManageEventOrganizersFor(eventId: string): boolean {
    const perms = this.seasonPermissions()
    if (!perms) return false
    if (perms.canManageEventOrganizers) return true
    return perms.eventOrganizerFor.includes(eventId)
  }

  protected canManageEventParticipantsFor(eventId: string): boolean {
    const perms = this.seasonPermissions()
    if (!perms) return false
    if (perms.canManageEventParticipants) return true
    return perms.eventParticipantAdminFor.includes(eventId)
  }

  protected canOpenEventParticipantsAdmin(eventId: string): boolean {
    return (
      this.canManageEventParticipantsFor(eventId) ||
      this.canManageSeasonParticipants() ||
      this.canManageEventOrganizersFor(eventId)
    )
  }
}
