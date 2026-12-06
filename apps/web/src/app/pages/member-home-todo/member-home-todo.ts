import { Component, computed, effect, inject, OnDestroy, OnInit, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar'
import { Router, RouterLink } from '@angular/router'

import { AuthApiService } from '../../core/auth/auth-api.service'
import { MemberShellBootstrapService } from '../../core/member-shell/member-shell-bootstrap.service'
import { UserAgendaApiService, type UserAgendaItem } from '../../core/agenda/user-agenda-api.service'
import type { InboxAction, MeInboxResponse } from '../../core/inbox/me-inbox-api.service'
import { MemberInboxBadgeService } from '../../core/inbox/member-inbox-badge.service'
import { InboxFeedbackService } from '../../core/inbox/inbox-feedback.service'
import {
  calendarDaysFromNow,
  enrichAgendaCardFields,
  MAX_VISIBLE_ACTIONS,
  relativeDayLabel,
  URGENT_DAYS,
  type AgendaCardEnrichedItem,
} from '../../core/member-home/member-home-todo.utils'
import { rememberCurrentUrlForPostLogin } from '../../core/navigation/auth-redirect.helper'
import { DemoTroupeJoinService } from '../../core/troupes/demo-troupe-join.service'
import { saisonEventPath } from '../../core/navigation/troupe-routes'
import { MePreferencesApiService } from '../../core/account/me-preferences-api.service'
import type { MemberGender } from '../../core/account/member-gender'
import { AgendaEventCard } from '../../shared/participation/agenda-event-card'
import { AgendaEventActionsService } from '../../shared/participation/agenda-event-actions.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'

@Component({
  selector: 'app-member-home-todo',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    RouterLink,
    AgendaEventCard,
  ],
  templateUrl: './member-home-todo.html',
  styleUrl: './member-home-todo.scss',
})
export class MemberHomeTodo implements OnInit, OnDestroy {
  protected readonly eventActions = inject(AgendaEventActionsService)
  private readonly troupeContext = inject(TroupeContextService)
  private readonly auth = inject(AuthApiService)
  private readonly memberBootstrap = inject(MemberShellBootstrapService)
  private readonly mePreferencesApi = inject(MePreferencesApiService)
  private readonly inboxBadge = inject(MemberInboxBadgeService)
  private readonly inboxFeedback = inject(InboxFeedbackService)
  private readonly router = inject(Router)
  private readonly snack = inject(MatSnackBar)
  private readonly demoJoin = inject(DemoTroupeJoinService)
  private readonly agendaApi = inject(UserAgendaApiService)
  private agendaGeneration = 0

  protected readonly joiningDemo = this.demoJoin.joining

  protected readonly loadingSession = signal(true)
  protected readonly loadingInbox = signal(false)
  protected readonly inboxLoaded = signal(false)
  protected readonly inboxRevalidating = signal(false)
  private readonly inboxConfirmed = signal(false)
  protected readonly confirmationPhase = signal<'idle' | 'shown' | 'fading' | 'collapsing' | 'dismissed'>('idle')
  protected readonly feedbackAnnouncement = signal('')
  private feedbackTimer: ReturnType<typeof setTimeout> | null = null
  private destroyed = false
  protected readonly loadError = signal(false)
  protected readonly actions = signal<InboxAction[]>([])
  protected readonly completedGhosts = signal<CompletedGhost[]>([])
  protected readonly nextEvent = signal<AgendaCardEnrichedItem | null>(null)
  protected readonly upcomingEvents = signal<AgendaCardEnrichedItem[]>([])
  protected readonly noParticipation = signal(false)
  protected readonly referenceNow = signal(new Date())
  protected readonly viewerGender = signal<MemberGender | undefined>(undefined)

  private ghostTimer: ReturnType<typeof setTimeout> | null = null
  private lastSeenPreferencesRevision = -1
  private inboxLoadingRequests = 0

  constructor() {
    effect(() => {
      const ready = this.inboxConfirmed() && !this.inboxRevalidating() &&
        !this.loadingInbox() && !this.loadingSession() && !this.noParticipation() &&
        !this.loadError() && this.actions().length === 0 && this.completedGhosts().length === 0
      if (!ready) {
        this.cancelConfirmation()
        return
      }
      if (!this.inboxFeedback.confirmationPending()) return
      this.inboxFeedback.markPresented()
      this.feedbackAnnouncement.set('Tout est à jour')
      if (!this.nextEvent()) return // This useful empty state remains visible.
      this.confirmationPhase.set('shown')
      this.feedbackTimer = setTimeout(() => {
        if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
          this.confirmationPhase.set('dismissed')
          return
        }
        this.confirmationPhase.set('fading')
        this.feedbackTimer = setTimeout(() => {
          this.confirmationPhase.set('collapsing')
          this.feedbackTimer = setTimeout(() => this.confirmationPhase.set('dismissed'), 280)
        }, 220)
      }, 3000)
    })
    effect(() => {
      const revision = this.mePreferencesApi.cacheRevision()
      if (revision === this.lastSeenPreferencesRevision) {
        return
      }
      this.lastSeenPreferencesRevision = revision
      if (revision === 0) {
        return
      }
      void this.loadViewerGender()
    })
  }
  protected readonly visibleActions = computed(() =>
    this.actions().slice(0, MAX_VISIBLE_ACTIONS),
  )

  protected readonly showSeeAllInAgenda = computed(() => this.actions().length > MAX_VISIBLE_ACTIONS)

  protected readonly showActionsSection = computed(() => this.actions().length > 0)

  private readonly emptyInboxVisible = computed(
    () => this.inboxLoaded() && !this.noParticipation() && !this.loadingSession() &&
      !this.loadingInbox() && !this.loadError() && this.actions().length === 0 &&
      this.completedGhosts().length === 0,
  )

  protected readonly showCaughtUpSkeleton = computed(
    () => this.emptyInboxVisible() && this.inboxRevalidating() &&
      this.inboxFeedback.confirmationPending(),
  )

  protected readonly showAllCaughtUpBanner = computed(() => {
    if (!this.emptyInboxVisible()) return false
    // Keep the useful no-upcoming-event state even on subsequent cached visits.
    if (!this.nextEvent() && !this.inboxFeedback.confirmationPending()) return true
    const phase = this.confirmationPhase()
    return this.inboxConfirmed() && !this.inboxRevalidating() &&
      phase !== 'idle' && phase !== 'dismissed'
  })

  protected readonly showCaughtUpRegion = computed(
    () => this.showCaughtUpSkeleton() || this.showAllCaughtUpBanner(),
  )

  protected readonly showActionsSkeleton = computed(
    () =>
      !this.loadingSession() &&
      this.loadingInbox() &&
      this.actions().length === 0 &&
      !this.noParticipation(),
  )

  protected readonly showInboxContent = computed(
    () => !this.loadingSession() && this.inboxLoaded() && !this.noParticipation(),
  )

  protected readonly showInboxLoadError = computed(
    () => !this.loadingSession() && this.loadError() && !this.inboxLoaded(),
  )

  protected readonly showNoParticipationEmpty = computed(
    () => !this.loadingSession() && !this.loadingInbox() && this.noParticipation(),
  )

  protected readonly showNoUpcomingEventsEmpty = computed(
    () => !this.nextEvent() && !this.noParticipation(),
  )

  async ngOnInit(): Promise<void> {
    const boot = await this.memberBootstrap.ensureReady()
    if (this.destroyed) return
    if (!boot.ok) {
      await this.redirectToLogin()
      return
    }
    if (!this.auth.sessionUser()) {
      await this.redirectToLogin()
      return
    }
    this.loadingSession.set(false)
    void this.troupeContext.load()
    void this.loadViewerGender()
    void this.bootstrapInbox()
  }

  ngOnDestroy(): void {
    this.destroyed = true
    this.cancelConfirmation()
    if (this.ghostTimer) {
      clearTimeout(this.ghostTimer)
      this.ghostTimer = null
    }
  }

  private cancelConfirmation(): void {
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer)
    this.feedbackTimer = null
    this.confirmationPhase.set('idle')
    this.feedbackAnnouncement.set('')
  }

  protected async loadInbox(options?: { force?: boolean }): Promise<void> {
    await this.fetchInbox({ force: options?.force ?? true, showLoading: true })
  }

  private async bootstrapInbox(): Promise<void> {
    const cached = this.inboxBadge.peekFreshCache()
    if (cached) {
      this.applyInboxResponse(cached)
      this.inboxRevalidating.set(true)
      try {
        await this.fetchInbox({
          force: true,
          showLoading: false,
          fallbackAgendaGeneration: cached.nextEvent && !cached.noParticipation
            ? this.agendaGeneration
            : undefined,
        })
      } finally {
        this.inboxRevalidating.set(false)
      }
      return
    }

    this.loadingInbox.set(true)
    await this.fetchInbox({ force: false, showLoading: true })
  }

  private async fetchInbox(options: {
    force: boolean
    showLoading: boolean
    fallbackAgendaGeneration?: number
  }): Promise<void> {
    if (options.showLoading) {
      this.inboxLoadingRequests++
      this.loadingInbox.set(true)
    }
    this.loadError.set(false)
    this.inboxConfirmed.set(false)

    const r = await this.inboxBadge.refresh({
      force: options.force,
      preserveBadgeOnError: !options.showLoading || this.inboxLoaded(),
    })

    if (this.destroyed) return

    if (options.showLoading) {
      this.inboxLoadingRequests = Math.max(0, this.inboxLoadingRequests - 1)
      if (this.inboxLoadingRequests === 0) {
        this.loadingInbox.set(false)
      }
    }

    if (r.ok && r.data) {
      this.applyInboxResponse(r.data, true)
      this.inboxConfirmed.set(true)
      return
    }

    if (r.status === 401) {
      await this.redirectToLogin()
      return
    }

    if (this.inboxLoaded()) {
      if (options.fallbackAgendaGeneration === this.agendaGeneration) {
        void this.loadUpcomingEvents(this.agendaGeneration)
      }
      return
    }

    this.loadError.set(true)
    this.actions.set([])
    this.nextEvent.set(null)
  }

  private applyInboxResponse(data: MeInboxResponse, confirmed = false): void {
    this.referenceNow.set(new Date())
    this.actions.set(data.actions)
    this.noParticipation.set(data.noParticipation ?? false)
    const next = data.nextEvent
    this.nextEvent.set(next ? enrichAgendaCardFields(next) : null)
    if (!next || data.noParticipation) this.upcomingEvents.set([])
    else if (this.upcomingEvents()[0]?.eventId !== next.eventId) {
      this.upcomingEvents.set([enrichAgendaCardFields(next)])
    }
    const generation = ++this.agendaGeneration
    // The cached inbox can render the next event while the fresh inbox is loading.
    if (confirmed && next && !data.noParticipation) void this.loadUpcomingEvents(generation)
    if (confirmed) this.detectCompletedGhosts(data.actions)
    this.inboxLoaded.set(true)
  }

  private async loadUpcomingEvents(generation: number): Promise<void> {
    const response = await this.agendaApi.listAgenda({ page: 0, size: 10, scope: 'upcoming' })
    if (this.destroyed || generation !== this.agendaGeneration) return
    if (response.status === 401) {
      await this.redirectToLogin()
      return
    }
    if (!response.ok || !response.data) return
    const events = response.data.content.slice(0, 5).map(enrichAgendaCardFields)
    this.upcomingEvents.set(events)
    this.nextEvent.set(events[0] ?? null)
  }

  protected openAction(action: InboxAction): void {
    // Remember what was acted on so the brand check (orange ✓) can play on return.
    const acted = readActedActions()
    acted[this.actionKey(action)] = {
      verb: this.actionVerbLabel(action),
      title: action.title,
      confirm: this.isConfirmAction(action),
    }
    writeActedActions(acted)
    void this.router.navigateByUrl(action.deepLink)
  }

  protected actionKey(action: InboxAction): string {
    return `${action.type}|${action.eventId}|${action.roleKey ?? ''}`
  }

  private detectCompletedGhosts(actions: InboxAction[]): void {
    const acted = readActedActions()
    const ackedKeys = Object.keys(acted)
    if (ackedKeys.length === 0) {
      return
    }
    const present = new Set(actions.map((action) => this.actionKey(action)))
    const done: CompletedGhost[] = ackedKeys
      .filter((key) => !present.has(key))
      .map((key) => ({ key, verb: acted[key].verb, title: acted[key].title, confirm: acted[key].confirm }))
    clearActedActions()
    if (done.length === 0) {
      return
    }
    this.completedGhosts.set(done)
    if (this.ghostTimer) {
      clearTimeout(this.ghostTimer)
    }
    this.ghostTimer = setTimeout(() => this.completedGhosts.set([]), GHOST_HOLD_MS)
  }

  protected openNextEvent(item: AgendaCardEnrichedItem): void {
    void this.router.navigate(saisonEventPath(item.troupeSlug, item.seasonSlug, item.eventSlug))
  }

  protected actionAriaLabel(action: InboxAction): string {
    const when = this.actionDateBadge(action)?.label ?? this.actionCalendarDate(action)
    if (action.type === 'composition_confirm_pending') {
      const role = action.roleLabel ?? action.roleKey ?? 'rôle'
      return `Confirmer ta participation pour ${action.title}, rôle ${role}, ${when}`
    }
    return `Donner ta disponibilité pour ${action.title}, ${when}`
  }

  /** Line 2: event title; role appended for confirmations only. */
  protected actionEventTitle(action: InboxAction): string {
    if (!this.isConfirmAction(action)) {
      return action.title
    }
    const role = action.roleLabel ?? action.roleKey
    return role ? `${action.title} · ${role}` : action.title
  }

  private actionCalendarDate(action: InboxAction): string {
    return new Intl.DateTimeFormat('fr-FR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'Europe/Paris',
    }).format(new Date(action.startsAt))
  }

  protected async openAvailability(item: UserAgendaItem): Promise<void> {
    const result = await this.eventActions.openAvailability(item)
    if (result) {
      this.updatePreviewItem(result.item)
      await this.loadInbox()
    }
  }

  protected async openParticipation(item: UserAgendaItem): Promise<void> {
    const result = await this.eventActions.openParticipation(item, this.viewerGender())
    if (result) {
      this.updatePreviewItem(result.item)
      await this.loadInbox()
    }
  }

  private updatePreviewItem(item: UserAgendaItem): void {
    const enriched = enrichAgendaCardFields(item)
    this.upcomingEvents.update(events => events.map(event => event.eventId === item.eventId ? enriched : event))
    if (this.nextEvent()?.eventId === item.eventId) this.nextEvent.set(enriched)
  }

  protected isAvailabilityAction(action: InboxAction): boolean {
    return action.type === 'availability_unknown'
  }

  protected isConfirmAction(action: InboxAction): boolean {
    return action.type === 'composition_confirm_pending'
  }

  /** Verb-first call to action: the loudest, scannable line of the card. */
  protected actionVerbLabel(action: InboxAction): string {
    return this.isConfirmAction(action) ? 'Confirme ta présence' : 'Donne ta dispo'
  }

  /** Concrete relative-day chip (« Demain », « Dans 3 j »…) with urgent tone ≤ 2 days. */
  protected actionDateBadge(action: InboxAction): { label: string; urgent: boolean } | null {
    const now = this.referenceNow()
    const label = relativeDayLabel(action.startsAt, now)
    if (!label) {
      return null
    }
    return { label, urgent: calendarDaysFromNow(action.startsAt, now) <= URGENT_DAYS }
  }

  private async loadViewerGender(): Promise<void> {
    const prefs = await this.mePreferencesApi.getPreferences()
    if (prefs.ok && prefs.data) {
      this.viewerGender.set(prefs.data.gender)
    }
  }

  private async redirectToLogin(): Promise<void> {
    this.loadingSession.set(false)
    this.loadingInbox.set(false)
    this.snack.open('Votre session a expiré ou vous n’êtes pas connecté.', 'OK', {
      duration: 6000,
    })
    rememberCurrentUrlForPostLogin(this.router)
    await this.router.navigate(['/connexion'], { replaceUrl: true })
  }

  protected async joinDemoTroupe(): Promise<void> {
    await this.demoJoin.join()
  }
}

/** A just-resolved action, replayed once as a checked card (brand orange ✓) on return. */
interface CompletedGhost {
  key: string
  verb: string
  title: string
  confirm: boolean
}

type ActedRecord = Record<string, { verb: string; title: string; confirm: boolean }>

const ACTED_STORAGE_KEY = 'hatcast.todo.acted'

/** How long the checked ghost is held before it collapses (then « Tout est à jour » blooms). */
const GHOST_HOLD_MS = 1400

function readActedActions(): ActedRecord {
  try {
    const raw = sessionStorage.getItem(ACTED_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as ActedRecord) : {}
  } catch {
    return {}
  }
}

function writeActedActions(record: ActedRecord): void {
  try {
    sessionStorage.setItem(ACTED_STORAGE_KEY, JSON.stringify(record))
  } catch {
    // sessionStorage unavailable (private mode / SSR) — degrade silently.
  }
}

function clearActedActions(): void {
  try {
    sessionStorage.removeItem(ACTED_STORAGE_KEY)
  } catch {
    // ignore
  }
}
