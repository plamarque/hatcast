import { Component, computed, DestroyRef, effect, inject, OnInit, signal, ElementRef, viewChild, afterNextRender, Injector } from '@angular/core'
import { MatButtonToggleModule } from '@angular/material/button-toggle'
import { EventApiService } from '../../core/events/event-api.service'
import { ParticipantApiService } from '../../core/participants/participant-api.service'
import { eventRelevantForParticipantFocus } from '../season-home/season-events.utils'
import { MatButtonModule } from '@angular/material/button'
import { MatDialogModule } from '@angular/material/dialog'
import { MatMenuModule } from '@angular/material/menu'
import { MatTooltipModule } from '@angular/material/tooltip'
import { MatIconModule } from '@angular/material/icon'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'

import {
  type AvailabilityStatus,
} from '../../core/availability/availability-status'
import { AuthApiService, type UserSummary } from '../../core/auth/auth-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import {
  clearStoredUserAgendaFilters,
  parseAgendaFilterUuid,
  readStoredUserAgendaFilters,
  writeStoredUserAgendaFilters,
} from '../../core/agenda/user-agenda-filters-storage'
import {
  UserAgendaApiService,
  type UserAgendaItem,
  type UserAgendaParticipationFilters,
} from '../../core/agenda/user-agenda-api.service'
import { rememberCurrentUrlForPostLogin } from '../../core/navigation/auth-redirect.helper'
import { DemoTroupeJoinService } from '../../core/troupes/demo-troupe-join.service'
import { saisonEventCreatePath, saisonEventPath } from '../../core/navigation/troupe-routes'
import {
  buildAgendaFilterChips,
  eventFilterOptionFromResponse,
  eventOptionsForPicker,
  participantOptionsForPicker,
  buildAgendaFilterDimensions,
  buildAgendaHubDimensions,
  resolveAgendaPanelSeason,
} from '../../shared/filters/filter-builders'
import { FilterCriteriaBar } from '../../shared/filters/filter-criteria-bar'
import { FilterPanelService } from '../../shared/filters/filter-panel.service'
import { FilterTrigger } from '../../shared/filters/filter-trigger'
import type { FilterDimensionKey } from '../../shared/filters/filter.types'
import { AgendaEventCard } from '../../shared/participation/agenda-event-card'
import { AgendaPollCard } from '../../shared/participation/agenda-poll-card'
import { AgendaEventActionsService } from '../../shared/participation/agenda-event-actions.service'
import { AgendaMonth } from './agenda-month'
import { agendaDate, coversDay, dateLabel, eventEnd, eventStart, monthStart, shiftDay } from './agenda-calendar.utils'
import { MePreferencesApiService } from '../../core/account/me-preferences-api.service'
import type { MemberGender } from '../../core/account/member-gender'
import { AgendaEventCreationService, type AgendaEventCreationTarget, type EventCreationKind } from '../../core/agenda/agenda-event-creation.service'
import { PollApiService, type PollGroup, type PollSummary } from '../../core/polls/poll-api.service'

const PAGE_SIZE = 50

const EMPTY_PARTICIPATION_FILTERS: UserAgendaParticipationFilters = {
  troupes: [],
  seasons: [],
}

@Component({
  selector: 'app-user-agenda',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    RouterLink,
    FilterCriteriaBar,
    FilterTrigger,
    AgendaEventCard,
    AgendaPollCard,
    AgendaMonth,
  ],
  templateUrl: './user-agenda.html',
  styleUrl: './user-agenda.scss',
})
export class UserAgenda implements OnInit {
  protected readonly eventActions = inject(AgendaEventActionsService)
  private readonly auth = inject(AuthApiService)
  private readonly api = inject(UserAgendaApiService)
  private readonly eventsApi = inject(EventApiService)
  private readonly participantApi = inject(ParticipantApiService)
  private readonly mePreferencesApi = inject(MePreferencesApiService)
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)
  private readonly route = inject(ActivatedRoute)
  private readonly snack = inject(MatSnackBar)
  private readonly demoJoin = inject(DemoTroupeJoinService)
  private readonly filterPanel = inject(FilterPanelService)
  private readonly troupeContext = inject(TroupeContextService)
  private readonly eventCreation = inject(AgendaEventCreationService)
  private readonly pollApi = inject(PollApiService)
  private readonly platformAdmin = signal(false)
  protected readonly creationBusy = signal(false)
  private readonly eventCreationTargetsReady = signal(false)
  private readonly pollCreationTargetsReady = signal(false)
  private readonly availableCreationTargets = signal<AgendaEventCreationTarget[]>([])
  protected readonly creationTargets = computed(() => {
    if (this.auth.sessionUser()?.id !== this.user()?.id) return []
    const selected = this.selectedSeasonId()
    return [...this.availableCreationTargets()].sort((a, b) => Number(b.seasonId === selected) - Number(a.seasonId === selected))
  })
  private readonly availablePollTargets = signal<PollGroup[]>([])
  protected readonly pollTargets = computed(() =>
    this.auth.sessionUser()?.id === this.user()?.id ? this.availablePollTargets() : [],
  )
  protected readonly showCreationButton = computed(() =>
    this.eventCreationTargetsReady() && this.pollCreationTargetsReady() &&
    (this.creationTargets().length > 0 || this.pollTargets().length > 0),
  )
  protected readonly useCreationMenu = computed(() => {
    const targets = this.creationTargets()
    return this.pollTargets().length > 0 || targets.length > 1 || targets[0]?.spectaclesEnabled !== false
  })

  private loadGeneration = 0
  private lastSeenPreferencesRevision = -1

  private readonly user = signal<UserSummary | null>(null)
  private readonly injector = inject(Injector)
  private readonly timeline = viewChild<ElementRef<HTMLElement>>('timeline')
  protected readonly today = agendaDate()
  protected readonly history = signal(this.route.snapshot.queryParamMap.get('view') === 'history')
  private readonly showLatestPast = signal(this.history())
  protected readonly selectedDate = signal(this.history() ? shiftDay(this.today, -1) : this.today)
  protected readonly selectedEvents = signal<string[]>([])
  protected readonly selectedParticipants = signal<string[]>([])
  private readonly visibleEventIds = signal<Set<string> | null>(null)
  protected readonly displayedItems = computed(() => {
    const ids = this.visibleEventIds()
    const selected = this.selectedEvents()
    const restricted = new Set(this.participationFilters()?.seasons.filter(s => s.historyAllowed === false).map(s => s.id))
    return this.items().filter(item =>
      (!this.history() || !restricted.has(item.seasonId)) &&
      (eventEnd(item) < this.today) === this.history() &&
      (!ids || ids.has(item.eventId)) && (!selected.length || selected.includes(item.eventId)))
  })
  protected readonly displayedPolls = computed(() => this.history() ||
    this.selectedEvents().length || this.selectedParticipants().length ? [] : this.pollDeadlines())
  protected readonly calendarOpen = signal(false)
  private readonly anchorDate = signal(this.selectedDate())
  protected readonly rangeStart = signal(monthStart(this.selectedDate(), this.history() ? -3 : -1))
  protected readonly rangeEnd = signal(shiftDay(monthStart(this.selectedDate(), this.history() ? 1 : 4), -1))
  private ignoreScroll = false
  private scrollGeneration = 0
  private pendingScroll: number | null = null

  protected readonly timelineDays = computed(() => {
    const groups = new Map<string, { event?: UserAgendaItem; poll?: PollSummary; instant: string; key: string }[]>()
    const anchor = this.anchorDate()
    for (const item of this.displayedItems()) {
      // An ongoing event appears once, at the selected day when it covers that day.
      const key = coversDay(item, anchor) ? anchor : eventStart(item)
      const day = key < this.rangeStart() ? this.rangeStart() : key
      const group = groups.get(day) ?? []
      group.push({ event: item, instant: item.startsAt, key: 'event-' + item.eventId })
      groups.set(day, group)
    }
    for (const poll of this.displayedPolls()) {
      if (!poll.deadline) continue
      const day = agendaDate(new Date(poll.deadline))
      const group = groups.get(day) ?? []
      group.push({ poll, instant: poll.deadline, key: 'poll-' + poll.id })
      groups.set(day, group)
    }
    if (!groups.has(anchor) && (!this.showLatestPast() || !groups.size)) groups.set(anchor, [])
    const days = [...groups.entries()].sort(([a], [b]) =>
      this.history() ? b.localeCompare(a) : a.localeCompare(b))
    return days.map(([date, entries], index) => {
      const previousDate = days[index - 1]?.[0]
      const startsMonth = date.slice(0, 7) !== previousDate?.slice(0, 7)
      return {
        date,
        entries: entries.sort((a, b) => Date.parse(a.instant) - Date.parse(b.instant)),
        monthLabel: startsMonth ? dateLabel(date, { month: 'long', year: 'numeric' }) : null,
        label: dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
        weekday: dateLabel(date, { weekday: 'short' }),
        dayNumber: dateLabel(date, { day: 'numeric' }),
        month: dateLabel(date, { month: 'short' }),
      }
    })
  })

  private storageKey(): string | null {
    const id = this.user()?.id
    return id ? 'hatcast:agenda-calendar:' + id : null
  }

  private restoreCalendar(): void {
    const key = this.storageKey()
    if (!key) return
    try {
      const preference = localStorage.getItem(key)
      this.calendarOpen.set(preference === 'open')
      const previous = JSON.parse(sessionStorage.getItem(key) ?? 'null')
      if (previous && /^\d{4}-\d{2}-\d{2}$/.test(previous.date) &&
          previous.troupeId === this.selectedTroupeId() && previous.seasonId === this.selectedSeasonId() &&
          (previous.date < this.today) === this.history()) {
        this.showLatestPast.set(false)
        this.selectedEvents.set(previous.eventIds ?? [])
        this.selectedParticipants.set(previous.participantIds ?? [])
        this.selectedDate.set(previous.date)
        this.anchorDate.set(previous.anchor ?? previous.date)
        this.rangeStart.set(previous.start ?? monthStart(previous.date, -1))
        this.rangeEnd.set(previous.end ?? shiftDay(monthStart(previous.date, 4), -1))
        this.pendingScroll = previous.scroll
      }
    } catch { /* Storage can be unavailable in private browsing. */ }
  }

  private rememberCalendar(): void {
    const key = this.storageKey()
    if (!key) return
    try {
      localStorage.setItem(key, this.calendarOpen() ? 'open' : 'closed')
      sessionStorage.setItem(key, JSON.stringify({
        eventIds: this.selectedEvents(), participantIds: this.selectedParticipants(),
        date: this.selectedDate(), anchor: this.anchorDate(), start: this.rangeStart(), end: this.rangeEnd(),
        scroll: this.timeline()?.nativeElement.scrollTop ?? 0,
        troupeId: this.selectedTroupeId(), seasonId: this.selectedSeasonId(),
      }))
    } catch { /* Storage can be unavailable in private browsing. */ }
  }

  protected toggleCalendar(): void {
    const list = this.timeline()?.nativeElement
    const date = this.selectedDate()
    const row = list?.querySelector<HTMLElement>('[data-date="' + date + '"]')
    const offset = list && row ? row.getBoundingClientRect().top - list.getBoundingClientRect().top : 0
    this.calendarOpen.update(open => !open)
    if (row) this.positionTimeline(undefined, date, offset)
    else this.rememberCalendar()
  }

  protected async setPeriod(history: boolean): Promise<void> {
    if (history === this.history()) return
    await this.chooseDate(history ? shiftDay(this.today, -1) : this.today, history)
  }

  protected async chooseDate(date: string, latestPast = false): Promise<void> {
    this.showLatestPast.set(latestPast)
    if (date < this.today && !this.historyAvailable()) return
    if (this.history() !== (date < this.today)) {
      this.history.set(date < this.today)
      this.selectedEvents.set([])
      await this.syncFilterQueryParams()
    }
    this.selectedDate.set(date)
    this.anchorDate.set(date)
    if (latestPast || this.loadingAgenda() || this.loadError() || date < this.rangeStart() || date > this.rangeEnd()) {
      this.rangeStart.set(monthStart(date, this.history() ? -3 : -1))
      this.rangeEnd.set(shiftDay(monthStart(date, this.history() ? 1 : 4), -1))
      await this.loadAgenda()
    } else {
      this.positionTimeline()
    }
  }

  protected changePeriod(offset: number): void {
    if (offset > 0 && this.history() && this.rangeEnd() >= this.today) {
      void this.setPeriod(false)
      return
    }
    const date = offset < 0 ? shiftDay(this.rangeStart(), -1) : shiftDay(this.rangeEnd(), 1)
    void this.chooseDate(date, this.history())
  }

  private positionTimeline(scroll?: number, date = this.anchorDate(), offset = 0): void {
    this.ignoreScroll = true
    const generation = ++this.scrollGeneration
    afterNextRender(() => {
      if (generation !== this.scrollGeneration) return
      const list = this.timeline()?.nativeElement
      if (list) {
        const target = list.querySelector<HTMLElement>('[data-date="' + date + '"]')
        if (scroll != null) list.scrollTop = scroll
        else if (this.showLatestPast()) list.scrollTop = 0
        else if (target) list.scrollTop += target.getBoundingClientRect().top - list.getBoundingClientRect().top - offset
      }
      this.rememberCalendar()
      requestAnimationFrame(() => { if (generation === this.scrollGeneration) this.ignoreScroll = false })
    }, { injector: this.injector })
  }

  protected timelineScrolled(): void {
    if (this.ignoreScroll || this.loadingAgenda()) return
    const list = this.timeline()?.nativeElement
    if (!list) return
    const top = list.getBoundingClientRect().top
    const day = [...list.querySelectorAll<HTMLElement>('[data-date]')]
      .find(row => row.getBoundingClientRect().bottom > top + 8)
    if (day?.dataset['date']) this.selectedDate.set(day.dataset['date'])
    this.rememberCalendar()
  }

  constructor() {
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

  protected readonly joiningDemo = this.demoJoin.joining

  protected readonly loadingSession = signal(true)
  protected readonly loadingAgenda = signal(false)
  protected readonly loadError = signal(false)
  protected readonly items = signal<UserAgendaItem[]>([])
  protected readonly pollDeadlines = signal<PollSummary[]>([])
  protected readonly noParticipation = signal(false)
  protected readonly filterBarVisible = signal(false)
  protected readonly participationFilters = signal<UserAgendaParticipationFilters | null>(null)
  protected readonly selectedTroupeId = signal<string | null>(null)
  protected readonly selectedSeasonId = signal<string | null>(null)

  protected readonly filterPanelOpen = signal(false)

  protected readonly hubDimensions = computed(() => {
    if (!this.filterBarVisible()) {
      return []
    }
    const filters = this.participationFilters() ?? EMPTY_PARTICIPATION_FILTERS
    const dimensions = buildAgendaHubDimensions(
      filters,
      this.selectedTroupeId(),
      this.selectedSeasonId(),
    ).filter(dimension => dimension.key === 'troupe' ? filters.troupes.length > 1 :
      filters.seasons.filter(season => !this.selectedTroupeId() || season.troupeId === this.selectedTroupeId()).length > 1 ||
      !!this.selectedSeasonId() || this.pollDeadlines().length > 0)
    if (this.focusSeasonId()) {
      dimensions.push({ key: 'spectacle', icon: 'event', title: 'Événements',
        summary: this.selectedEvents().length ? String(this.selectedEvents().length) : 'Tous' })
      if (this.participantOptions().length) {
        dimensions.push({ key: 'participant', icon: 'groups', title: 'Participants',
          summary: this.selectedParticipants().length ? String(this.selectedParticipants().length) : 'Tous' })
      }
    }
    return dimensions
  })

  protected readonly historyAvailable = computed(() => {
    const seasons = this.participationFilters()?.seasons.filter(season =>
      (!this.selectedTroupeId() || this.selectedTroupeId() === season.troupeId) &&
      (!this.selectedSeasonId() || this.selectedSeasonId() === season.id))
    return !seasons?.length || seasons.some(season => season.historyAllowed !== false)
  })

  private readonly focusSeasonId = computed(() => {
    const seasons = this.participationFilters()?.seasons.filter(s => !this.selectedTroupeId() || s.troupeId === this.selectedTroupeId())
    const selected = this.selectedSeasonId()
    if (selected) return seasons?.some(s => s.id === selected) ? selected : null
    return seasons?.length === 1 ? seasons[0].id : null
  })
  private readonly participantOptions = signal<ReturnType<typeof participantOptionsForPicker>>([])
  protected readonly activeFilterChips = computed(() => {
    if (!this.filterBarVisible()) {
      return []
    }
    const filters = this.participationFilters() ?? EMPTY_PARTICIPATION_FILTERS
    const chips = buildAgendaFilterChips(
      filters,
      this.selectedTroupeId(),
      this.selectedSeasonId(),
    ).filter(chip => chip.dimensionKey !== 'troupe' || filters.troupes.length > 1)
    if (this.selectedEvents().length) chips.push({ dimensionKey: 'spectacle', label: 'Événements · ' + this.selectedEvents().length })
    if (this.selectedParticipants().length) chips.push({ dimensionKey: 'participant', label: 'Participants · ' + this.selectedParticipants().length })
    return chips
  })

  protected readonly hasActiveFilters = computed(
    () => this.selectedTroupeId() != null || this.selectedSeasonId() != null ||
      this.selectedEvents().length > 0 || this.selectedParticipants().length > 0,
  )

  protected readonly filteredEmpty = computed(
    () =>
      this.displayedItems().length === 0 && this.displayedPolls().length === 0 &&
      !this.noParticipation() &&
      !this.loadingAgenda() &&
      !this.loadError() &&
      !this.loadingSession(),
  )

  protected readonly viewerGender = signal<MemberGender | undefined>(undefined)

  async ngOnInit(): Promise<void> {
    this.bootstrapFiltersFromRoute()
    await this.syncInitialFilterUrl()

    const [session] = await Promise.all([
      this.auth.ensureHatcastSession(),
      this.loadViewerGender(),
    ])

    if (!session.ok) {
      await this.redirectToLogin()
      return
    }
    const user = this.auth.sessionUser()
    if (!user) {
      await this.redirectToLogin()
      return
    }
    this.user.set(user)
    this.platformAdmin.set(session.data?.platformAdmin === true)
    void this.refreshCreationTargets(user.id)
    void this.refreshPollTargets(user.id)
    this.restoreCalendar()
    this.loadingSession.set(false)
    await this.loadAgenda()

    // Troupe catalog is only needed for edit-availability checks — not for filter bar (API catalog).
    if (!this.destroyRef.destroyed && !this.loadError()) void this.troupeContext.load()
  }

  private async refreshCreationTargets(userId: string): Promise<void> {
    const targets = await this.eventCreation.listTargets(this.platformAdmin()).catch(() => [])
    if (!this.destroyRef.destroyed && this.auth.sessionUser()?.id === userId) {
      this.availableCreationTargets.set(targets)
      this.eventCreationTargetsReady.set(true)
    }
  }

  private async refreshPollTargets(userId: string): Promise<void> {
    const targets = await this.pollApi.listTargets().catch(() => [])
    if (!this.destroyRef.destroyed && this.auth.sessionUser()?.id === userId) {
      this.availablePollTargets.set(targets)
      this.pollCreationTargetsReady.set(true)
    }
  }

  protected createFromAgenda(): void {
    const targets = this.creationTargets()
    if (!this.useCreationMenu() && targets.length === 1) void this.openCreationTarget(targets[0], 'EVENT')
  }

  protected async openPollCreation(): Promise<void> {
    if (this.pollTargets().length === 0) return
    this.persistFilterSelection()
    this.rememberCalendar()
    const target = this.pollTargets().length === 1 ? this.pollTargets()[0] : null
    await this.router.navigate(target
      ? ['/troupes', target.slug, 'sondages', 'nouveau']
      : ['/sondages', 'nouveau'], { queryParams: this.pollReturnQuery() })
  }

  protected async openCreationTarget(target: AgendaEventCreationTarget, kind: EventCreationKind = 'EVENT'): Promise<void> {
    const userId = this.user()?.id
    if (!userId || this.creationBusy() || !this.creationTargets().some(candidate => candidate.seasonId === target.seasonId)) return
    this.creationBusy.set(true)
    try {
      const allowed = await this.eventCreation.canOpenTarget(target)
      if (this.destroyRef.destroyed || this.auth.sessionUser()?.id !== userId) return
      if (!allowed) {
        this.availableCreationTargets.update(targets => targets.filter(candidate => candidate.seasonId !== target.seasonId))
        this.snack.open('Tu ne peux pas créer d’événement dans cette saison.', 'OK', { duration: 5000 })
        void this.refreshCreationTargets(userId)
        return
      }
      this.persistFilterSelection()
      this.rememberCalendar()
      await this.router.navigate(saisonEventCreatePath(target.troupeSlug, target.seasonSlug), {
        queryParams: {
          returnTo: 'agenda',
          ...(this.history() ? { returnView: 'history' } : {}),
          kind,
          returnTroupeId: this.selectedTroupeId(),
          returnSeasonId: this.selectedSeasonId(),
        },
      })
    } catch {
      if (!this.destroyRef.destroyed) this.snack.open('Impossible de charger le formulaire. Réessaie.', 'OK', { duration: 5000 })
    } finally {
      this.creationBusy.set(false)
    }
  }

  protected async loadAgenda(preserveOnFailure = false): Promise<void> {
    const generation = ++this.loadGeneration
    this.loadingAgenda.set(true)
    this.loadError.set(false)
    const scroll = preserveOnFailure ? this.timeline()?.nativeElement.scrollTop : this.pendingScroll
    this.pendingScroll = null
    if (!preserveOnFailure) {
      this.items.set([])
      this.pollDeadlines.set([])
    }
    const params = {
      size: PAGE_SIZE,
      scope: 'range' as const,
      fromDate: this.rangeStart(),
      toDate: this.rangeEnd(),
      troupeId: this.selectedTroupeId() ?? undefined,
      seasonId: this.selectedSeasonId() ?? undefined,
    }
    // Only the initial history view may jump across an empty period.
    const includePreviousEvent = this.showLatestPast() && this.anchorDate() === shiftDay(this.today, -1)
    const r = await this.api.listAgenda({ ...params, page: 0, includePreviousEvent })
    if (generation !== this.loadGeneration || this.destroyRef.destroyed) return
    const items = [...(r.data?.content ?? [])]
    let failure = r.ok && r.data ? null : r
    for (let page = 1; !failure && page < (r.data?.totalPages ?? 0); page++) {
      const next = await this.api.listAgenda({ ...params, page })
      if (generation !== this.loadGeneration || this.destroyRef.destroyed) return
      if (!next.ok || !next.data) failure = next
      else items.push(...next.data.content)
    }

    if (generation !== this.loadGeneration) {
      return
    }

    if (!failure && r.data) {
      this.items.set([...new Map(items.map(item => [item.eventId, item])).values()])
      this.pollDeadlines.set(r.data.pollDeadlines ?? [])
      const pollGroups = r.data.pollGroups ?? []
      const baseCatalog = r.data.participationFilters ?? r.data.pollEventFilters ?? EMPTY_PARTICIPATION_FILTERS
      const troupes = [...new Map([...baseCatalog.troupes, ...pollGroups].map(group => [group.id, group])).values()]
      this.noParticipation.set((r.data.noParticipation ?? false) && pollGroups.length === 0 && this.pollDeadlines().length === 0)
      this.filterBarVisible.set((r.data.filterBarVisible ?? false) || troupes.length > 1 ||
        (r.data.pollEventFilters?.seasons.length ?? 0) > 0)
      this.participationFilters.set(r.data.participationFilters || r.data.pollEventFilters || pollGroups.length > 0
        ? { troupes, seasons: baseCatalog.seasons }
        : null)

      if (this.history() && !this.historyAvailable()) {
        await this.setPeriod(false)
        return
      }
      const previous = r.data.previousEventDate
      if (includePreviousEvent && previous && previous < params.fromDate && !this.displayedItems().length) {
        await this.chooseDate(previous, true)
        return
      }
      const focusSeasonId = this.focusSeasonId()
      if (focusSeasonId) {
        await this.loadSeasonFilters(focusSeasonId, generation)
        if (generation !== this.loadGeneration || this.destroyRef.destroyed) return
        this.filterBarVisible.set(true)
      } else {
        this.participantOptions.set([])
        this.visibleEventIds.set(null)
      }
      this.loadingAgenda.set(false)
      if (this.showLatestPast() && this.timelineDays().length) {
        this.selectedDate.set(this.timelineDays()[0].date)
      }
      this.positionTimeline(scroll ?? undefined)
      if (!this.filterBarVisible()) {
        const hadFilters = this.hasActiveFilters()
        this.selectedTroupeId.set(null)
        this.selectedSeasonId.set(null)
        clearStoredUserAgendaFilters()
        await this.syncFilterQueryParams()
        if (hadFilters) await this.loadAgenda()
        return
      }

      await this.reconcileFiltersWithCatalog()
      return
    }

    this.loadingAgenda.set(false)
    if (failure?.status === 401) {
      await this.redirectToLogin()
      return
    }

    if (preserveOnFailure) {
      this.snack.open("La carte est à jour, mais le reste de l'agenda n'a pas pu être actualisé.", 'OK', { duration: 5000 })
      return
    }
    this.loadError.set(true)
    this.items.set([])
    this.pollDeadlines.set([])
  }

  private async loadSeasonFilters(seasonId: string, generation: number): Promise<void> {
    const selectors = await this.participantApi.listSeasonParticipantSelectors(seasonId)
    if (generation !== this.loadGeneration || this.destroyRef.destroyed) return
    const options = participantOptionsForPicker((selectors.data ?? []).map(p => ({
      id: p.id, label: p.displayName, avatarUrl: p.avatarUrl, gender: p.gender,
    })))
    this.participantOptions.set(options)
    const selected = this.selectedParticipants().filter(id => options.some(option => option.id === id))
    this.selectedParticipants.set(selected)
    this.visibleEventIds.set(null)
    if (!selected.length) return
    const visible = new Set<string>()
    for (const participantId of selected) {
      const events = await this.loadSeasonEvents(seasonId, participantId)
      if (generation !== this.loadGeneration || this.destroyRef.destroyed) return
      if (!events) {
        this.loadError.set(true)
        return
      }
      for (const event of events) {
        if (eventRelevantForParticipantFocus(event.participantFocus)) visible.add(event.id)
      }
    }
    this.visibleEventIds.set(visible)
  }

  private async loadSeasonEvents(seasonId: string, participantId?: string) {
    const events = []
    for (let page = 0; ; page++) {
      const result = await this.eventsApi.listEvents(seasonId, page, PAGE_SIZE, 'all', { participantId })
      if (!result.ok || !result.data || this.destroyRef.destroyed || seasonId !== this.focusSeasonId()) return null
      events.push(...result.data.content)
      if (page + 1 >= result.data.totalPages) return events
    }
  }

  protected async onTroupeFilterChange(troupeId: string | null): Promise<void> {
    this.selectedTroupeId.set(troupeId)
    if (troupeId && this.selectedSeasonId()) {
      const seasons = this.participationFilters()?.seasons ?? []
      const seasonStillValid = seasons.some(
        (l) => l.id === this.selectedSeasonId() && l.troupeId === troupeId,
      )
      if (!seasonStillValid) {
        this.selectedSeasonId.set(null)
      }
    }
    await this.applyFilterChange()
  }

  protected async onSeasonFilterChange(seasonId: string | null): Promise<void> {
    this.selectedSeasonId.set(seasonId)
    await this.applyFilterChange()
  }

  protected toggleCriteriaPanel(): void {
    this.filterPanelOpen.update((open) => !open)
  }

  protected async onOpenFilterDimension(key: FilterDimensionKey): Promise<void> {
    if (key === 'participant') {
      const result = await this.filterPanel.openParticipantPicker({
        options: this.participantOptions(), selectedIds: this.selectedParticipants(),
      })
      if (result) {
        this.selectedParticipants.set(result.action === 'reset' ? [] : result.selectedIds)
        await this.loadAgenda()
      }
      return
    }
    if (key === 'spectacle') {
      const seasonId = this.focusSeasonId()
      if (!seasonId) return
      const events = await this.loadSeasonEvents(seasonId)
      if (!events) {
        this.snack.open('Impossible de charger les événements.', 'OK', { duration: 4000 })
        return
      }
      const result = await this.filterPanel.openEventPicker({
        options: eventOptionsForPicker(events.map(event => eventFilterOptionFromResponse(event))),
        selectedIds: this.selectedEvents(), showPast: this.history(), showArchived: false, showDraft: true,
      })
      if (result) {
        const selected = result.action === 'reset' ? [] : result.selectedIds
        const first = events.find(event => selected.includes(event.id))
        if (first) {
          const start = first.schedule?.startDate ?? agendaDate(new Date(first.startsAt))
          const end = first.schedule?.endDate ?? start
          await this.chooseDate(start < this.today && end >= this.today ? this.today : start)
        }
        this.selectedEvents.set(selected)
        this.positionTimeline()
      }
      return
    }
    const filters = this.participationFilters() ?? EMPTY_PARTICIPATION_FILTERS
    await this.openAgendaDimensionPicker(key, filters)
  }

  private async openAgendaDimensionPicker(
    key: FilterDimensionKey,
    filters: UserAgendaParticipationFilters,
  ): Promise<void> {
    const dimension = buildAgendaFilterDimensions(filters, this.selectedTroupeId()).find(
      (d) => d.key === key,
    )
    if (!dimension) {
      return
    }
    const selectedId =
      key === 'troupe' ? this.selectedTroupeId() : this.selectedSeasonId()
    const result = await this.filterPanel.openSinglePicker({
      dimension,
      selectedId,
      participationFilters: filters,
      draftTroupeId: this.selectedTroupeId(),
    })
    if (!result) {
      return
    }
    if (result.action === 'reset') {
      if (key === 'troupe') {
        await this.onTroupeFilterChange(null)
        return
      }
      await this.onSeasonFilterChange(null)
      return
    }
    if (key === 'troupe') {
      await this.onTroupeFilterChange(result.selectedId)
      return
    }
    const seasonId = resolveAgendaPanelSeason(
      filters,
      this.selectedTroupeId(),
      result.selectedId,
    )
    await this.onSeasonFilterChange(seasonId)
  }

  protected async onRemoveFilterDimension(key: FilterDimensionKey): Promise<void> {
    if (key === 'spectacle') {
      this.selectedEvents.set([])
      this.positionTimeline()
      return
    }
    if (key === 'participant') {
      this.selectedParticipants.set([])
      this.visibleEventIds.set(null)
      this.positionTimeline()
      return
    }
    if (key === 'troupe') {
      await this.onTroupeFilterChange(null)
      return
    }
    if (key === 'season') {
      await this.onSeasonFilterChange(null)
    }
  }

  protected async onClearFilters(): Promise<void> {
    this.selectedParticipants.set([])
    this.selectedEvents.set([])
    this.anchorDate.set(this.selectedDate())
    this.selectedTroupeId.set(null)
    this.selectedSeasonId.set(null)
    clearStoredUserAgendaFilters()
    await this.syncFilterQueryParams()
    await this.loadAgenda()
  }

  protected openEvent(item: UserAgendaItem): void {
    this.rememberCalendar()
    void this.router.navigate(saisonEventPath(item.troupeSlug, item.seasonSlug, item.eventSlug))
  }

  protected openPoll(poll: PollSummary): void {
    this.persistFilterSelection()
    this.rememberCalendar()
    void this.router.navigate(['/troupes', poll.troupeSlug, 'sondages', poll.id], {
      queryParams: this.pollReturnQuery(),
    })
  }

  private pollReturnQuery(): Record<string, string> {
    const troupe = this.selectedTroupeId()
    const season = this.selectedSeasonId()
    return {
      returnTo: 'agenda',
      ...(this.history() ? { returnView: 'history' } : {}),
      ...(troupe ? { returnTroupeId: troupe } : {}),
      ...(season ? { returnSeasonId: season } : {}),
    }
  }

  protected canEditAvailabilityForItem(item: UserAgendaItem): boolean {
    return eventEnd(item) >= this.today && this.eventActions.canEditAvailability(item)
  }

  protected canConfirmParticipationForItem(item: UserAgendaItem): boolean {
    return eventEnd(item) >= this.today && this.eventActions.canConfirmParticipation(item)
  }

  protected async openAvailability(item: UserAgendaItem, _status?: AvailabilityStatus): Promise<void> {
    const result = await this.eventActions.openAvailability(item)
    if (!result) return
    this.items.update(list => list.map(row => row.eventId === item.eventId ? result.item : row))
    await this.loadAgenda(true)
  }

  protected async openParticipation(item: UserAgendaItem): Promise<void> {
    const result = await this.eventActions.openParticipation(item, this.viewerGender())
    if (!result) return
    this.items.update(list => list.map(row => row.eventId === item.eventId ? result.item : row))
    await this.loadAgenda(true)
  }

  private bootstrapFiltersFromRoute(): void {
    const query = this.route.snapshot.queryParamMap
    const participant = parseAgendaFilterUuid(query.get('participant'))
    if (participant) this.selectedParticipants.set([participant])
    const queryTroupe = parseAgendaFilterUuid(query.get('troupeId'))
    const queryLeague = parseAgendaFilterUuid(query.get('seasonId'))

    if (queryTroupe || queryLeague) {
      this.selectedTroupeId.set(queryTroupe)
      this.selectedSeasonId.set(queryLeague)
      return
    }

    const stored = readStoredUserAgendaFilters()
    if (stored) {
      this.selectedTroupeId.set(parseAgendaFilterUuid(stored.troupeId))
      this.selectedSeasonId.set(parseAgendaFilterUuid(stored.seasonId))
    }
  }

  private async syncInitialFilterUrl(): Promise<void> {
    const query = this.route.snapshot.queryParamMap
    const hasQueryFilters =
      parseAgendaFilterUuid(query.get('troupeId')) != null ||
      parseAgendaFilterUuid(query.get('seasonId')) != null
    if (!hasQueryFilters && this.hasActiveFilters()) {
      await this.syncFilterQueryParams()
    }
  }

  private persistFilterSelection(): void {
    if (this.selectedTroupeId() == null && this.selectedSeasonId() == null) {
      clearStoredUserAgendaFilters()
      return
    }
    writeStoredUserAgendaFilters({
      troupeId: this.selectedTroupeId(),
      seasonId: this.selectedSeasonId(),
    })
  }

  private async applyFilterChange(): Promise<void> {
    this.selectedParticipants.set([])
    this.selectedEvents.set([])
    this.anchorDate.set(this.selectedDate())
    this.persistFilterSelection()
    await this.syncFilterQueryParams()
    await this.loadAgenda()
  }

  private async reconcileFiltersWithCatalog(): Promise<void> {
    const catalog = this.participationFilters()
    if (!catalog) {
      return
    }

    let troupeId = this.selectedTroupeId()
    let seasonId = this.selectedSeasonId()
    let changed = false

    if (troupeId && !catalog.troupes.some((t) => t.id === troupeId)) {
      troupeId = null
      changed = true
    }

    if (seasonId) {
      const season = catalog.seasons.find((s) => s.id === seasonId)
      if (!season) {
        seasonId = null
        changed = true
      } else if (troupeId && season.troupeId !== troupeId) {
        seasonId = null
        changed = true
      }
    }

    if (!changed) {
      return
    }

    this.selectedTroupeId.set(troupeId)
    this.selectedSeasonId.set(seasonId)
    this.persistFilterSelection()
    await this.syncFilterQueryParams()
    await this.loadAgenda()
  }

  private async syncFilterQueryParams(): Promise<void> {
    const target = this.router.currentNavigation()?.extractedUrl.toString() ?? this.router.url
    if (this.destroyRef.destroyed || target.split(/[?#]/)[0] !== '/agenda') return
    const troupeId = this.selectedTroupeId()
    const seasonId = this.selectedSeasonId()
    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        troupeId: troupeId ?? null,
        seasonId: seasonId ?? null,
        ...(this.history() ? { view: 'history' } : this.route.snapshot.queryParamMap.has('view') ? { view: null } : {}),
        ...(this.route.snapshot.queryParamMap.has('participant') ? { participant: null } : {}),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
  }

  private async redirectToLogin(): Promise<void> {
    this.loadingSession.set(false)
    this.loadingAgenda.set(false)
    this.snack.open('Votre session a expiré ou vous n’êtes pas connecté.', 'OK', {
      duration: 6000,
    })
    rememberCurrentUrlForPostLogin(this.router)
    await this.router.navigate(['/connexion'], { replaceUrl: true })
  }

  protected async joinDemoTroupe(): Promise<void> {
    await this.demoJoin.join()
  }

  private async loadViewerGender(): Promise<void> {
    const prefs = await this.mePreferencesApi.getPreferences()
    if (prefs.ok && prefs.data) {
      this.viewerGender.set(prefs.data.gender)
    }
  }
}
