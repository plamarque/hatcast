import { Injectable, inject } from '@angular/core'

import { canOpenSeason, orderedActiveSeasons } from '../navigation/member-troupe-selection'
import { OrganizerApiService } from '../permissions/organizer-api.service'
import { canEditSeasonEvents } from '../permissions/organizer-permissions'
import { SeasonApiService, type SeasonResponse } from '../seasons/season-api.service'
import { TroupeApiService } from '../troupes/troupe-api.service'

export type EventCreationKind = 'SHOW' | 'EVENT'

export interface AgendaEventCreationTarget {
  troupeId: string
  troupeName: string
  troupeSlug: string
  seasonId: string
  seasonTitle: string
  seasonSlug: string
  spectaclesEnabled?: boolean
}

@Injectable({ providedIn: 'root' })
export class AgendaEventCreationService {
  private readonly troupes = inject(TroupeApiService)
  private readonly seasons = inject(SeasonApiService)
  private readonly organizers = inject(OrganizerApiService)

  async listTargets(platformAdmin: boolean): Promise<AgendaEventCreationTarget[]> {
    const result = await this.troupes.listMyTroupes({ force: true })
    const troupes = result.ok ? (result.data ?? []).filter(troupe =>
      troupe.membership.status === 'ACTIVE' && troupe.membership.baselineRole !== 'EXTERNE',
    ) : []
    const candidates = new Map<string, { id: string; name: string; slug: string; spectaclesEnabled?: boolean }>(troupes.map(troupe => [troupe.id, troupe]))
    if (platformAdmin) {
      const discovery = await this.troupes.listDiscoverTroupes()
      if (discovery.ok) {
        for (const troupe of discovery.data ?? []) candidates.set(troupe.id, troupe)
      }
    }
    const targets = await Promise.all([...candidates.values()].map(async troupe => {
      const seasons: SeasonResponse[] = []
      for (let page = 0, pages = 1; page < pages; page++) {
        const result = await this.seasons.listSeasons(troupe.id, page, 50)
        if (!result.ok || !result.data) break
        seasons.push(...result.data.content.filter(season => season.troupeId === troupe.id))
        pages = result.data.totalPages
      }
      const eligible = orderedActiveSeasons(seasons)
      const options = await Promise.all(eligible.map(async season => {
        const permissions = await this.organizers.mySeasonPermissions(season.id)
        if (!permissions.ok || !permissions.data || !canEditSeasonEvents(permissions.data)) return null
        return {
          troupeId: troupe.id, troupeName: troupe.name, troupeSlug: troupe.slug,
          seasonId: season.id, seasonTitle: season.title, seasonSlug: season.slug,
          spectaclesEnabled: troupe.spectaclesEnabled,
        }
      }))
      return options.filter(option => option !== null)
    }))
    return targets.flat()
  }

  async canOpenTarget(target: AgendaEventCreationTarget): Promise<boolean> {
    const [season, permissions] = await Promise.all([
      this.seasons.getSeason(target.seasonId),
      this.organizers.mySeasonPermissions(target.seasonId),
    ])
    return !!(season.ok && season.data && season.data.troupeId === target.troupeId &&
      canOpenSeason(season.data) && permissions.ok && permissions.data &&
      canEditSeasonEvents(permissions.data))
  }
}
