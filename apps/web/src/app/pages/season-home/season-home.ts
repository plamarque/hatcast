import { themedLogo } from '../../core/troupes/themed-logo'
import {
  Component,
  computed,
  inject,
  model,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar'
import { ActivatedRoute, Router } from '@angular/router'
import { Subscription } from 'rxjs'
import { distinctUntilChanged, map } from 'rxjs/operators'
import { toSignal } from '@angular/core/rxjs-interop'

import { AuthApiService } from '../../core/auth/auth-api.service'
import { rememberCurrentUrlForPostLogin } from '../../core/navigation/auth-redirect.helper'
import {
  rememberLastMemberEntryPath,
  saisonMemberEntryPath,
} from '../../core/navigation/last-member-entry-path-storage'
import { ContextSwitcherDataService } from '../../core/navigation/context-switcher-data.service'
import { rememberLastVisitedSeasonSlug } from '../../core/navigation/last-visited-season-storage'
import { rememberLastVisitedTroupeSlug } from '../../core/navigation/last-visited-troupe-storage'
import { navigateAwayFromUnreachableSeason } from '../../core/navigation/unreachable-season-navigation'
import type { SeasonResponse } from '../../core/seasons/season-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { TroupeApiService, type TroupeCategory } from '../../core/troupes/troupe-api.service'
import { TroupeSeasonResolverService } from '../../core/troupes/troupe-season-resolver.service'
import { OrganizerApiService, type MySeasonPermissions } from '../../core/permissions/organizer-api.service'
import { ParticipantApiService, type ParticipantSelector } from '../../core/participants/participant-api.service'
import { resolveApiParticipantId } from '../../shared/filters/filter-builders'
import { filterEventsByIds } from './season-events.utils'
import {
  SeasonStatisticsApiService,
  type SeasonStatisticsResponse,
} from '../../core/seasons/season-statistics-api.service'
import { SeasonHeader } from './season-header'
import {
  buildStatisticsCsv,
  downloadStatisticsCsv,
} from './season-statistics-export'
import { SeasonStatistics, type StatisticsEmptyReason } from './season-statistics'
import { SeasonViewToolbar } from './season-view-toolbar'
import {
  categoriesToQueryValue,
  defaultStatsCategoryFilter,
  statsCategoriesExportLabel,
  type StatsCategoryFilter,
} from './stats-categories'
import type { EventFilterOption, ParticipantFilterOption, SeasonView } from './season-view.types'

@Component({
  selector: 'app-season-home',
  imports: [
    MatProgressSpinnerModule,
    MatSnackBarModule,
    SeasonHeader,
    SeasonViewToolbar,
    SeasonStatistics,
  ],
  templateUrl: './season-home.html',
  styleUrl: './season-home.scss',
})
export class SeasonHome implements OnDestroy, OnInit {
  private readonly auth = inject(AuthApiService)
  private readonly troupeContext = inject(TroupeContextService)
  private readonly switcher = inject(ContextSwitcherDataService)
  private readonly troupeApi = inject(TroupeApiService)
  private readonly troupeSeasonResolver = inject(TroupeSeasonResolverService)
  private readonly organizerApi = inject(OrganizerApiService)
  private readonly participantApi = inject(ParticipantApiService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly snack = inject(MatSnackBar)
  private readonly statisticsApi = inject(SeasonStatisticsApiService)
  private routeSubscription = Subscription.EMPTY
  private seasonLoadRequestId = 0
  private statisticsLoadRequestId = 0

  protected readonly slug = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('seasonSlug') ?? '')),
    { initialValue: '' },
  )

  protected readonly loadingSession = signal(true)
  protected readonly loadingSeason = signal(false)
  protected readonly troupeId = signal<string | null>(null)
  protected readonly troupeName = signal<string | null>(null)
  protected readonly troupeSlug = signal<string | null>(null)
  private readonly logoSource = signal<{ logoUrl?: string | null; darkLogoUrl?: string | null } | null>(null)
  protected readonly troupeLogoUrl = () => themedLogo(this.logoSource())

  protected readonly season = signal<SeasonResponse | null>(null)
  protected readonly seasonPermissions = signal<MySeasonPermissions | null>(null)
  protected readonly platformAdmin = signal(false)
  protected readonly seasonView = model<SeasonView>('stats')
  protected readonly selectedParticipantIds = model<string[]>([])
  protected readonly selectedStatsEventIds = model<string[]>([])
  protected readonly statsDetailsExpanded = model(false)
  protected readonly statsScope = model<'families' | 'activityTotal'>('families')
  private readonly statsOptions = signal<EventFilterOption[]>([])
  protected readonly statsCategoryFilter = signal<StatsCategoryFilter>(
    defaultStatsCategoryFilter(),
  )

  protected readonly statisticsData = signal<SeasonStatisticsResponse | null>(null)
  protected readonly loadingStatistics = signal(false)
  protected readonly statisticsEmptyReason = signal<StatisticsEmptyReason>(null)

  protected readonly participantSelectors = signal<ParticipantSelector[]>([])

  protected readonly participantOptions = computed<ParticipantFilterOption[]>(() => {
    const opts: ParticipantFilterOption[] = [{ id: null, label: 'Tous' }]
    for (const p of this.participantSelectors()) {
      opts.push({
        id: p.id,
        label: p.displayName,
        avatarUrl: p.avatarUrl,
        gender: p.gender ?? null,
      })
    }
    return opts
  })

  protected readonly statsEventFilterOptions = computed<EventFilterOption[]>(() =>
    this.statsOptions(),
  )

  protected readonly displayStatisticsData = computed(() => {
    const data = this.statisticsData()
    if (!data) {
      return null
    }
    const participantIds = this.selectedParticipantIds()
    let rows = data.rows
    if (participantIds.length > 0) {
      const allowed = new Set(participantIds)
      rows = rows.filter((row) => allowed.has(row.participantId))
    }
    const eventIds = this.selectedStatsEventIds()
    const events = filterEventsByIds(data.events, eventIds)
    return { ...data, rows, events }
  })

  protected readonly categoryLabels = computed(() => {
    const map: Record<string, string> = {}
    for (const tag of this.categories()) {
      map[tag.slug] = tag.label
    }
    return map
  })

  protected readonly categoryGlossarySlugs = computed(() =>
    this.categories().map((t) => t.slug),
  )

  protected readonly filterTriggerVisible = computed(() => !!this.season() && (
    this.categoryGlossarySlugs().length > 0 ||
    this.participantOptions().length > 1 ||
    this.statsEventFilterOptions().length > 0
  ))

  private readonly categories = signal<TroupeCategory[]>([])
  protected readonly canExportSeasonStatistics = computed(() => {
    const permissions = this.seasonPermissions()
    return (
      this.platformAdmin() ||
      permissions?.isTroupeAdmin === true ||
      permissions?.isSeasonOrganizer === true
    )
  })

  async ngOnInit(): Promise<void> {
    try {
      const r = await this.auth.ensureHatcastSession()
      if (!r.ok || !r.data) {
        this.snack.open(
          'Votre session a expiré ou vous n’êtes pas connecté.',
          'OK',
          { duration: 6000 },
        )
        rememberCurrentUrlForPostLogin(this.router)
        await this.router.navigate(['/connexion'], { replaceUrl: true })
        return
      }
      this.platformAdmin.set(r.data.platformAdmin === true)
      this.routeSubscription = this.route.paramMap
        .pipe(
          map((p) => ({
            troupeSlug: p.get('troupeSlug') ?? '',
            seasonSlug: p.get('seasonSlug') ?? '',
          })),
          distinctUntilChanged(
            (a, b) => a.troupeSlug === b.troupeSlug && a.seasonSlug === b.seasonSlug,
          ),
        )
        .subscribe(({ troupeSlug, seasonSlug }) => {
          void this.loadTroupeAndSeason(troupeSlug, seasonSlug)
        })
      this.selectedParticipantIds.subscribe(() => void this.loadStatistics())
      this.selectedStatsEventIds.subscribe(() => void this.loadStatistics())
    } finally {
      this.loadingSession.set(false)
    }
  }

  ngOnDestroy(): void {
    this.routeSubscription.unsubscribe()
    this.seasonLoadRequestId++
    this.statisticsLoadRequestId++
  }

  private resetSeasonState(): void {
    this.statisticsLoadRequestId++
    this.season.set(null)
    this.seasonPermissions.set(null)
    this.participantSelectors.set([])
    this.selectedParticipantIds.set([])
    this.selectedStatsEventIds.set([])
    this.statisticsData.set(null)
    this.loadingStatistics.set(false)
    this.statisticsEmptyReason.set(null)
    this.statsDetailsExpanded.set(false)
    this.statsScope.set('families')
    this.statsOptions.set([])
    this.statsCategoryFilter.set(defaultStatsCategoryFilter())
    this.categories.set([])
  }

  private async loadTroupeAndSeason(troupeSlug: string, seasonSlug: string): Promise<void> {
    const requestId = ++this.seasonLoadRequestId
    if (!troupeSlug || !seasonSlug) {
      this.resetSeasonState()
      return
    }
    this.resetSeasonState()
    this.loadingSeason.set(true)
    const resolved = await this.troupeSeasonResolver.resolveSeasonInTroupe(
      troupeSlug,
      seasonSlug,
    )
    if (requestId !== this.seasonLoadRequestId) {
      return
    }
    if (resolved.kind === 'no-membership' || resolved.kind === 'not-found') {
      this.loadingSeason.set(false)
      await navigateAwayFromUnreachableSeason(
        this.router,
        resolved.kind,
        seasonSlug,
        this.troupeContext,
      )
      return
    }
    if (resolved.kind === 'error' || resolved.kind === 'ambiguous') {
      this.loadingSeason.set(false)
      this.snack.open('Impossible de charger la saison.', 'OK', { duration: 6000 })
      return
    }
    this.loadingSeason.set(false)
    if ((resolved.season.guestSeasonWorkspaceMode ?? 'FULL') !== 'FULL') {
      await this.router.navigate(['/agenda'], {
        replaceUrl: true,
        queryParams: { troupeId: resolved.troupe.id, seasonId: resolved.season.id },
      })
      return
    }
    void this.switcher.ensureReady(resolved.troupe.id)
    this.troupeId.set(resolved.troupe.id)
    this.troupeName.set(resolved.troupe.name)
    this.troupeSlug.set(resolved.troupe.slug)
    this.logoSource.set(resolved.troupe)
    rememberLastVisitedSeasonSlug(resolved.season.slug, resolved.troupe.id)
    rememberLastVisitedTroupeSlug(resolved.troupe.slug)
    rememberLastMemberEntryPath(
      saisonMemberEntryPath(resolved.troupe.slug, resolved.season.slug),
    )
    const participant = this.route.snapshot.queryParamMap.get('participant')
    this.selectedParticipantIds.set(participant?.split(',').filter(Boolean) ?? [])
    this.season.set(resolved.season)
    await Promise.all([
      this.loadSeasonPermissions(resolved.season.id, requestId),
      this.loadParticipantSelectors(resolved.season.id, requestId),
      this.loadCategories(resolved.troupe.id, requestId),
      this.loadStatistics(),
    ])
  }

  private async loadParticipantSelectors(seasonId: string, requestId: number): Promise<void> {
    const r = await this.participantApi.listSeasonParticipantSelectors(seasonId)
    if (requestId !== this.seasonLoadRequestId) {
      return
    }
    if (r.ok && r.data) {
      this.participantSelectors.set(r.data)
    }
  }

  private async loadCategories(troupeId: string, requestId: number): Promise<void> {
    const r = await this.troupeApi.listCategories(troupeId)
    if (requestId !== this.seasonLoadRequestId) {
      return
    }
    this.categories.set(r.ok && r.data ? r.data : [])
  }

  private async loadSeasonPermissions(seasonId: string, requestId: number): Promise<void> {
    const r = await this.organizerApi.mySeasonPermissions(seasonId)
    if (requestId !== this.seasonLoadRequestId) {
      return
    }
    this.seasonPermissions.set(r.ok && r.data ? r.data : null)
  }

  protected onStatsCategoryFilterChange(compartments: StatsCategoryFilter): void {
    this.statsCategoryFilter.set(compartments)
    if (this.seasonView() === 'stats' && this.season()) {
      void this.loadStatistics()
    }
  }

  private async loadStatistics(): Promise<void> {
    const s = this.season()
    if (!s) {
      return
    }
    const compartments = this.statsCategoryFilter()
    if (compartments.kind === 'none') {
      this.statisticsLoadRequestId++
      this.statisticsData.set(null)
      this.statisticsEmptyReason.set('none-selected')
      this.loadingStatistics.set(false)
      return
    }

    const requestId = ++this.statisticsLoadRequestId
    const seasonId = s.id
    this.loadingStatistics.set(true)
    this.statisticsEmptyReason.set(null)
    try {
      const queryValue = categoriesToQueryValue(compartments)
      const categories =
        queryValue === 'all'
          ? ('all' as const)
          : queryValue === ''
            ? []
            : queryValue!.split(',')

      const r = await this.statisticsApi.loadStatistics(seasonId, {
        eventIds: this.selectedStatsEventIds(),
        participantId: resolveApiParticipantId(this.selectedParticipantIds()),
        categories,
      })
      if (requestId !== this.statisticsLoadRequestId) {
        return
      }
      if (!r.ok || !r.data) {
        this.statisticsData.set(null)
        this.statisticsEmptyReason.set(null)
        this.snack.open('Impossible de charger les statistiques.', 'OK', { duration: 6000 })
        return
      }
      if (!this.selectedStatsEventIds().length) {
        this.statsOptions.set(r.data.events.map(({ id, title, startsAt, monthKey, templateType }) =>
          ({ id, title, startsAt, monthKey, templateType })))
      }
      if (!r.data.events.length && !r.data.activities?.length) {
        this.statisticsData.set(r.data)
        this.statisticsEmptyReason.set('no-data')
      } else {
        this.statisticsData.set(r.data)
        this.statisticsEmptyReason.set(null)
      }
      if (r.data.events.length || r.data.activities?.length) {
        this.resetStaleStatsEventFilter([...r.data.events, ...(r.data.activities ?? [])])
      }
    } finally {
      if (requestId === this.statisticsLoadRequestId) {
        this.loadingStatistics.set(false)
      }
    }
  }

  protected async exportSeasonStatisticsCsv(): Promise<void> {
    const s = this.season()
    if (!s) {
      return
    }
    if (!this.canExportSeasonStatistics()) {
      this.snack.open('Vous ne pouvez pas exporter ces statistiques.', 'OK', { duration: 5000 })
      return
    }
    const r = await this.statisticsApi.loadStatistics(s.id, { categories: 'all' })
    if (!r.ok || !r.data) {
      this.snack.open('Impossible de charger les statistiques.', 'OK', { duration: 6000 })
      return
    }
    const data = r.data
    if (data.rows.length === 0 || (!data.events.length && !data.activities?.length)) {
      this.snack.open('Aucune donnée à exporter.', 'OK', { duration: 4000 })
      return
    }
    const csv = buildStatisticsCsv(
      data,
      {
        showJeuDetails: true,
        showDecorumDetails: true,
        showBenevoleDetails: true,
        expandedMonths: new Set(),
      },
      {
        groupsLabel: statsCategoriesExportLabel({ kind: 'all' }, this.categoryLabels()),
      },
    )
    const slug = this.slug() || 'saison'
    const date = new Date().toISOString().slice(0, 10)
    downloadStatisticsCsv(`statistiques-${slug}-${date}.csv`, csv)
  }

  private resetStaleStatsEventFilter(
    events: SeasonStatisticsResponse['events'],
  ): void {
    const allowed = new Set(events.map((e) => e.id))
    const next = this.selectedStatsEventIds().filter((id) => allowed.has(id))
    if (next.length !== this.selectedStatsEventIds().length) {
      this.selectedStatsEventIds.set(next)
    }
  }

}
