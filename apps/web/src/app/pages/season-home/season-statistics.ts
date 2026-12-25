import { Component, computed, inject, input, signal, effect, ElementRef, viewChild, afterNextRender, Injector } from '@angular/core'
import { BreakpointObserver } from '@angular/cdk/layout'
import { toSignal } from '@angular/core/rxjs-interop'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatTooltipModule } from '@angular/material/tooltip'

import { roleEmoji } from '../../shared/event-roles/event-roles'
import { groupRoleKeys, isCustomRoleKey } from '../../core/events/event-types'
import { MemberProfileService } from '../../core/member-profile/member-profile.service'
import type {
  ParticipantStatisticsRow,
  SeasonStatisticsResponse,
  StatCounts,
  StatisticsEventCell,
} from '../../core/seasons/season-statistics-api.service'
import { ParticipationEventCell } from '../../shared/participation/participation-event-cell'
import { UserAvatarComponent } from '../../shared/user-avatar/user-avatar'
import { StatRatioDisplay } from './stat-ratio-display'
import { genderStatisticsEventCell, monthLabel, formatActivityTotal, satisfaction } from './season-statistics.utils'

export type StatisticsColumnVisibility = {
  showJeuDetails: boolean
  showDecorumDetails: boolean
  showBenevoleDetails: boolean
  expandedMonths: Set<string>
}

export type StatisticsEmptyReason = 'none-selected' | 'no-data' | null

@Component({
  selector: 'app-season-statistics',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    StatRatioDisplay,
    UserAvatarComponent,
    ParticipationEventCell,
  ],
  templateUrl: './season-statistics.html',
  styleUrl: './season-statistics.scss',
})
export class SeasonStatistics {
  protected readonly mobile = toSignal(inject(BreakpointObserver).observe('(max-width: 480px)'))
  readonly scope = input<'families' | 'activityTotal'>('families')
  protected readonly families = [
    { key: 'totalJeu', label: 'Jeu' },
    { key: 'totalDecorum', label: 'Décorum' },
    { key: 'totalBenevole', label: 'Bénévolat' },
  ]
  protected readonly columns = computed(() => this.scope() === 'families'
    ? this.families : [{ key: 'activityTotal', label: 'Tous rôles' }])
  protected readonly headers = computed(() => [{ key: 'name', label: 'Membre' }, ...this.columns()])
  protected readonly mobileEvents = computed(() => this.scope() === 'families'
    ? this.events() : this.data()?.activities ?? [])
  protected readonly selected = signal<ParticipantStatisticsRow | null>(null)
  protected readonly family = signal('totalJeu')
  protected readonly sort = signal('totalJeu')
  protected readonly descending = signal(false)
  protected readonly satisfaction = satisfaction
  private readonly injector = inject(Injector)
  private readonly backButton = viewChild('backButton', { read: ElementRef<HTMLButtonElement> })
  private origin?: HTMLButtonElement
  private originTop = 0

  constructor() {
    effect(() => {
      this.mobile()
      this.data()
      this.selected.set(null)
    })
    effect(() => {
      this.selected.set(null)
      this.sort.set(this.columns()[0].key)
      this.descending.set(false)
    })
  }

  protected counts(row: ParticipantStatisticsRow, key: string): StatCounts {
    return (key === 'activityTotal' ? row.activityTotal : row.annual[key])
      ?? { selections: 0, dispos: 0, declines: 0 }
  }

  protected readonly sortedRows = computed(() => {
    const key = this.sort()
    const direction = this.descending() ? -1 : 1
    return [...this.rows()].sort((a, b) => {
      if (key === 'name') return direction * a.displayName.localeCompare(b.displayName, 'fr')
      const left = satisfaction(this.counts(a, key)).rate
      const right = satisfaction(this.counts(b, key)).rate
      if (left === null || right === null) return Number(left === null) - Number(right === null)
      return direction * (left - right)
    })
  })

  protected changeSort(key: string): void {
    this.descending.set(this.sort() === key && !this.descending())
    this.sort.set(key)
  }

  protected openDetail(row: ParticipantStatisticsRow, key: string, event: Event): void {
    this.origin = event.currentTarget as HTMLButtonElement
    this.originTop = this.origin.getBoundingClientRect().top
    this.family.set(key)
    this.selected.set(row)
    afterNextRender(() => {
      const back = this.backButton()?.nativeElement
      back?.focus({ preventScroll: true })
      back?.scrollIntoView({ block: 'center' })
    }, { injector: this.injector })
  }

  protected closeDetail(): void {
    this.selected.set(null)
    afterNextRender(() => {
      this.origin?.focus({ preventScroll: true })
      if (this.origin) {
        this.origin.scrollIntoView({ block: 'center' })
        const scroll = this.origin.closest('mat-sidenav-content, mat-drawer-content, .member-shell__content')
        const offset = this.origin.getBoundingClientRect().top - this.originTop
        if (scroll && scroll.scrollHeight > scroll.clientHeight) scroll.scrollBy(0, offset)
        else window.scrollBy(0, offset)
      }
    }, { injector: this.injector })
  }

  protected readonly details = computed(() => {
    const row = this.selected()
    if (!row) return []
    const key = this.family()
    return this.mobileEvents().flatMap(event => {
      const counts = row.byEvent?.[event.id]?.[key]
      if (!counts) return []
      const statuses: string[] = []
      if (counts.selections) {
        const cell = row.eventCellDetails?.[event.id]
        const role = cell?.roleKey && (key === 'activityTotal' || row.byEvent?.[event.id]?.[this.roleColumn(cell.roleKey)]?.selections)
        statuses.push(role ? cell.label : 'Sélection')
      }
      if (counts.declines) statuses.push('Retrait')
      if (counts.dispos && !counts.selections && !counts.declines) statuses.push('Dispo sans sélection')
      return [{ event, status: statuses.join(' · ') }]
    }).sort((a, b) => b.event.startsAt.localeCompare(a.event.startsAt))
  })

  private roleColumn(role: string): string {
    if (role === 'player') return 'totalJeu'
    if (['mc', 'dj', 'referee', 'assistant_referee', 'coach'].includes(role)) return 'totalDecorum'
    if (['stage_manager', 'lighting', 'volunteer'].includes(role)) return 'totalBenevole'
    return ''
  }

  protected date(value: string): string {
    return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' })
  }

  readonly data = input<SeasonStatisticsResponse | null>(null)
  readonly loading = input(false)
  readonly detailsExpanded = input(false)
  readonly emptyReason = input<StatisticsEmptyReason>(null)
  readonly troupeId = input<string | null>(null)
  readonly seasonId = input<string | null>(null)

  private readonly memberProfile = inject(MemberProfileService)

  protected readonly jeuExpanded = signal(false)
  protected readonly decorumExpanded = signal(false)
  protected readonly benevoleExpanded = signal(false)
  protected readonly expandedMonths = signal<Set<string>>(new Set())

  protected readonly formatActivityTotal = formatActivityTotal
  protected readonly roleCatalog = computed(() => this.data()?.roleCatalog)
  protected readonly roleColumns = computed(() => {
    const catalog = this.data()?.roleCatalog
    return catalog ? groupRoleKeys(catalog).map(key => ({ key, label: catalog[key].label, emoji: isCustomRoleKey(key) ? roleEmoji(key, catalog) : null })) : []
  })
  protected readonly rows = computed(() => this.data()?.rows ?? [])
  protected readonly monthKeys = computed(() => this.data()?.monthKeys ?? [])
  protected readonly events = computed(() => this.data()?.events ?? [])

  protected readonly emptyMessage = computed(() => {
    const reason = this.emptyReason()
    if (reason === 'none-selected') {
      return 'Sélectionnez au moins une catégorie pour afficher les statistiques.'
    }
    if (reason === 'no-data') {
      return 'Aucune donnée pour les catégories sélectionnées sur cette saison.'
    }
    if (!this.data() || this.rows().length === 0) {
      return 'Pas encore de données pour cette saison.'
    }
    return null
  })

  protected toggleJeu(): void {
    this.jeuExpanded.update((v) => !v)
  }

  protected toggleDecorum(): void {
    this.decorumExpanded.update((v) => !v)
  }

  protected toggleBenevole(): void {
    this.benevoleExpanded.update((v) => !v)
  }

  protected toggleMonth(monthKey: string): void {
    this.expandedMonths.update((set) => {
      const next = new Set(set)
      if (next.has(monthKey)) {
        next.delete(monthKey)
      } else {
        next.add(monthKey)
      }
      return next
    })
  }

  protected isMonthExpanded(monthKey: string): boolean {
    return this.detailsExpanded() || this.expandedMonths().has(monthKey)
  }

  protected monthEvents(monthKey: string) {
    return this.events().filter((e) => e.monthKey === monthKey)
  }

  protected monthLabel(key: string): string {
    return monthLabel(key)
  }

  protected annualCounts(
    row: ParticipantStatisticsRow,
    key: string,
  ): StatCounts | undefined {
    return row.annual[key]
  }

  protected monthSummary(
    row: ParticipantStatisticsRow,
    monthKey: string,
  ): StatCounts | undefined {
    return row.monthSummary[monthKey]
  }

  protected eventCellDetail(
    row: ParticipantStatisticsRow,
    eventId: string,
  ): StatisticsEventCell {
    const detail = row.eventCellDetails?.[eventId]
    if (detail) {
      return genderStatisticsEventCell(detail, row.gender ?? null, this.data()?.roleCatalog)
    }
    const legacy = row.eventCells[eventId] ?? '—'
    return {
      status: 'neutral',
      label: legacy,
      roleKey: null,
      tooltip: legacy,
    }
  }

  protected canOpenMemberProfile(row: ParticipantStatisticsRow): boolean {
    return !!row.userSlug?.trim()
  }

  protected memberProfileAriaLabel(row: ParticipantStatisticsRow): string {
    return `Voir la saison en un clin d'œil de ${row.displayName}`
  }

  protected readonly profileUnavailableTooltip =
    'Profil indisponible — aucun compte lié'

  protected openMemberProfile(row: ParticipantStatisticsRow): void {
    const userSlug = row.userSlug?.trim()
    if (!userSlug) {
      return
    }
    this.memberProfile.navigateToMemberGlance({
      userSlug,
      troupeId: this.troupeId() ?? undefined,
      seasonId: this.seasonId() ?? undefined,
    })
  }

  protected jeuDetailsVisible(): boolean {
    return this.detailsExpanded() || this.jeuExpanded()
  }

  protected decorumDetailsVisible(): boolean {
    return this.detailsExpanded() || this.decorumExpanded()
  }

  protected benevoleDetailsVisible(): boolean {
    return this.detailsExpanded() || this.benevoleExpanded()
  }

  protected anyBandDetailsVisible(): boolean {
    return (
      this.jeuDetailsVisible() ||
      this.decorumDetailsVisible() ||
      this.benevoleDetailsVisible()
    )
  }

  /** Exposed for parent export. */
  columnVisibility(): StatisticsColumnVisibility {
    return {
      showJeuDetails: this.jeuDetailsVisible(),
      showDecorumDetails: this.decorumDetailsVisible(),
      showBenevoleDetails: this.benevoleDetailsVisible(),
      expandedMonths: this.expandedMonthKeys(),
    }
  }

  expandedMonthKeys(): Set<string> {
    if (this.detailsExpanded()) {
      return new Set(this.monthKeys())
    }
    return this.expandedMonths()
  }
}
