import { computed, inject, Injectable, signal } from '@angular/core'
import { SeasonApiService, type SeasonResponse } from '../seasons/season-api.service'
import { TroupeApiService, type TroupeListItem } from '../troupes/troupe-api.service'
import { getLastVisitedTroupeSlug } from './last-visited-troupe-storage'
import { getLastVisitedSeasonSlugForTroupe } from './last-visited-season-storage'
import { canOpenSeason, canOpenSeasonStatistics, orderedActiveSeasons, orderedMemberTroupes } from './member-troupe-selection'
import { seasonStatisticsPath } from './troupe-routes'

class ResolutionError extends Error {}
const definitive = (status: number): boolean => status === 403 || status === 404

/** Read-only snapshot: opening navigation never selects business context or writes visit memory. */
@Injectable({ providedIn: 'root' })
export class MemberTroupeMenuService {
  private readonly troupeApi = inject(TroupeApiService)
  private readonly seasonApi = inject(SeasonApiService)
  private generation = 0
  private rememberedTroupe: string | null = null
  private rememberedSeason: string | null = null
  readonly troupe = signal<TroupeListItem | null>(null)
  readonly season = signal<SeasonResponse | null>(null)
  readonly loading = signal(false)
  readonly error = signal<string | null>(null)
  readonly troupeReady = signal(false)
  readonly seasonReady = signal(false)
  readonly troupeLabel = computed(() => this.troupe()?.name ??
    (this.loading() ? 'Chargement…' : this.error() ? 'Indisponible' : 'Mes associations'))
  readonly seasonLabel = computed(() => this.season()?.title ??
    (this.loading() ? 'Chargement…' : this.error() ? 'Saison indisponible' : 'Aucune saison'))
  readonly troupeLink = computed(() => this.troupe() ? ['/troupes', this.troupe()!.slug] : ['/troupes'])
  readonly seasonLink = computed(() => {
    const troupe = this.troupe()
    const season = this.season()
    return troupe && season ? seasonStatisticsPath(troupe.slug, season.slug) : null
  })
  readonly statisticsReady = computed(() => this.seasonReady() && !!this.season() && canOpenSeasonStatistics(this.season()!))

  /** Drop the previous account's snapshot and any pending resolutions. */
  reset(): void {
    this.generation++
    this.rememberedTroupe = null
    this.rememberedSeason = null
    this.troupe.set(null)
    this.season.set(null)
    this.troupeReady.set(false)
    this.seasonReady.set(false)
    this.loading.set(false)
    this.error.set(null)
  }

  async refresh(): Promise<void> {
    const generation = ++this.generation
    this.loading.set(true)
    this.error.set(null)
    this.troupeReady.set(false)
    this.seasonReady.set(false)
    const remembered = getLastVisitedTroupeSlug()
    if (remembered !== this.rememberedTroupe && remembered !== this.troupe()?.slug) {
      this.troupe.set(null)
      this.season.set(null)
    }
    this.rememberedTroupe = remembered
    const currentTroupe = this.troupe()
    const seasonMemory = currentTroupe ? getLastVisitedSeasonSlugForTroupe(currentTroupe.id) : null
    if (seasonMemory !== this.rememberedSeason && seasonMemory !== this.season()?.slug) {
      this.season.set(null)
    }
    try {
      const troupe = await this.resolveTroupe(remembered)
      if (generation !== this.generation) return
      if (troupe?.id !== this.troupe()?.id) this.season.set(null)
      this.troupe.set(troupe)
      this.troupeReady.set(true)
      if (!troupe) {
        this.season.set(null)
        return
      }
      this.rememberedSeason = getLastVisitedSeasonSlugForTroupe(troupe.id)
      const season = await this.resolveSeason(troupe, this.rememberedSeason)
      if (generation !== this.generation) return
      this.season.set(season)
      this.seasonReady.set(!!season)
    } catch {
      if (generation === this.generation) this.error.set('Navigation indisponible. Réessaie en rouvrant le menu du groupe.')
    } finally {
      if (generation === this.generation) this.loading.set(false)
    }
  }

  private async resolveTroupe(remembered: string | null): Promise<TroupeListItem | null> {
    if (remembered) {
      const result = await this.troupeApi.resolveTroupeContextBySlug(remembered)
      if (result.ok && result.data && result.data.membership.status === 'ACTIVE') return result.data
      if (!result.ok && !definitive(result.status)) throw new ResolutionError()
    }
    const result = await this.troupeApi.listMyTroupes({ force: true })
    if (!result.ok || !result.data) throw new ResolutionError()
    return orderedMemberTroupes(result.data)[0] ?? null
  }

  private async resolveSeason(troupe: TroupeListItem, remembered: string | null): Promise<SeasonResponse | null> {
    if (remembered) {
      const result = await this.seasonApi.getSeasonBySlug(troupe.id, remembered)
      if (result.ok && result.data?.troupeId === troupe.id && canOpenSeason(result.data)) return result.data
      if (!result.ok && !definitive(result.status)) throw new ResolutionError()
    }
    const seasons: SeasonResponse[] = []
    for (let page = 0, pages = 1; page < pages; page++) {
      const result = await this.seasonApi.listSeasons(troupe.id, page, 50)
      if (!result.ok || !result.data) throw new ResolutionError()
      seasons.push(...result.data.content.filter((season) => season.troupeId === troupe.id))
      pages = result.data.totalPages
    }
    for (const season of orderedActiveSeasons(seasons)) {
      const result = await this.seasonApi.getSeasonBySlug(troupe.id, season.slug)
      if (result.ok && result.data?.troupeId === troupe.id && canOpenSeason(result.data)) return result.data
      if (!result.ok && !definitive(result.status)) throw new ResolutionError()
    }
    return null
  }
}
