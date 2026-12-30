import { Injectable } from '@angular/core'

import { csrfHeaders } from '../http/hatcast-csrf'
import type { PagedEventsResponse } from '../events/event-api.service'
import type { MySeasonPermissions } from '../permissions/organizer-api.service'
import type { ParticipantSelector } from '../participants/participant-api.service'
import type { TroupeAdminSummary } from '../troupes/troupe-api.service'
import type { TroupeCategory } from '../troupes/troupe-api.service'

export type GuestSeasonWorkspaceMode = 'NONE' | 'EVENTS_ONLY' | 'AGENDA_ONLY' | 'FULL'

export interface SeasonResponse {
  id: string
  troupeId: string
  slug: string
  title: string
  description: string | null
  startDate: string | null
  endDate: string | null
  archived: boolean
  active: boolean
  eventCount: number
  participantCount: number
  createdAt: string
  updatedAt: string
  guestSeasonWorkspaceMode?: GuestSeasonWorkspaceMode | null
}

export interface SeasonArchive {
  season: SeasonResponse
  participants: string[]
  organizers: string[]
  events: {
    title: string
    startsAt: string
    validated: boolean
    roles: { role: string; name: string | null }[]
  }[]
  history: { occurredAt: string; action: import('../audit/audit-api.service').AuditActionType }[]
}

export interface PagedSeasonsResponse {
  content: SeasonResponse[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface CreateSeasonBody {
  title: string
  description?: string | null
  startDate?: string | null
  endDate?: string | null
}

export interface UpdateSeasonBody {
  title?: string | null
  description?: string | null
  startDate?: string | null
  endDate?: string | null
}

export interface PlatformAdminSeasonResolution {
  troupe: TroupeAdminSummary
  season: SeasonResponse
}

export interface SeasonWorkspaceResponse {
  permissions: MySeasonPermissions
  participantSelectors: ParticipantSelector[]
  categories: TroupeCategory[]
  upcomingEvents: PagedEventsResponse
}

export type SeasonWorkspaceView = 'agenda'

@Injectable({ providedIn: 'root' })
export class SeasonApiService {
  async getArchives(troupeId: string): Promise<SeasonResponse[] | null> {
    return this.readArchive<SeasonResponse[]>(troupeId, '')
  }

  async getArchive(troupeId: string, seasonId: string): Promise<SeasonArchive | null> {
    return this.readArchive<SeasonArchive>(troupeId, '/' + encodeURIComponent(seasonId))
  }

  private async readArchive<T>(troupeId: string, suffix: string): Promise<T | null> {
    try {
      const response = await fetch(`/v1/troupes/${encodeURIComponent(troupeId)}/admin/archives${suffix}`, {
        credentials: 'include',
        cache: 'no-store',
      })
      return response.ok ? await response.json() as T : null
    } catch {
      return null
    }
  }

  async getSeason(seasonId: string): Promise<{ ok: boolean; status: number; data?: SeasonResponse }> {
    try {
      const res = await fetch(`/v1/seasons/${encodeURIComponent(seasonId)}`, {
        credentials: 'include',
      })
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as SeasonResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async getSeasonBySlug(
    troupeId: string,
    slug: string,
  ): Promise<{ ok: boolean; status: number; data?: SeasonResponse }> {
    try {
      const res = await fetch(
        `/v1/troupes/${encodeURIComponent(troupeId)}/seasons/by-slug/${encodeURIComponent(slug)}`,
        { credentials: 'include' },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as SeasonResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async getSeasonWorkspace(
    seasonId: string,
    options: {
      view?: SeasonWorkspaceView
      eventPage?: number
      eventSize?: number
    } = {},
  ): Promise<{ ok: boolean; status: number; data?: SeasonWorkspaceResponse }> {
    const q = new URLSearchParams({
      view: options.view ?? 'agenda',
      eventPage: String(options.eventPage ?? 0),
      eventSize: String(options.eventSize ?? 50),
    })
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/workspace?${q}`,
        { credentials: 'include' },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as SeasonWorkspaceResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  /** Résout une saison par slugs troupe + saison (invités sans adhésion dans la liste troupes). */
  async resolveSeasonByTroupeAndSeasonSlug(
    troupeSlug: string,
    seasonSlug: string,
  ): Promise<{ ok: boolean; status: number; data?: PlatformAdminSeasonResolution }> {
    try {
      const res = await fetch(
        `/v1/troupes/by-slug/${encodeURIComponent(troupeSlug)}/seasons/by-slug/${encodeURIComponent(seasonSlug)}`,
        { credentials: 'include' },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as PlatformAdminSeasonResolution
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  /** Admin plateforme : résout une saison par slug dans toutes les troupes. */
  async resolveAdminSeasonBySlug(
    slug: string,
  ): Promise<{ ok: boolean; status: number; data?: PlatformAdminSeasonResolution[] }> {
    try {
      const res = await fetch(
        `/v1/admin/seasons/by-slug/${encodeURIComponent(slug)}`,
        { credentials: 'include' },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as PlatformAdminSeasonResolution[]
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async listSeasons(
    troupeId: string,
    page: number,
    size: number,
  ): Promise<{ ok: boolean; status: number; data?: PagedSeasonsResponse }> {
    const q = new URLSearchParams({ page: String(page), size: String(size) })
    try {
      const res = await fetch(`/v1/troupes/${encodeURIComponent(troupeId)}/seasons?${q}`, {
        credentials: 'include',
      })
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as PagedSeasonsResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async createSeason(
    troupeId: string,
    body: CreateSeasonBody,
  ): Promise<{ ok: boolean; status: number; data?: SeasonResponse }> {
    try {
      const res = await fetch(`/v1/troupes/${encodeURIComponent(troupeId)}/seasons`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...csrfHeaders(),
        },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as SeasonResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async updateSeason(
    seasonId: string,
    body: UpdateSeasonBody,
  ): Promise<{ ok: boolean; status: number; data?: SeasonResponse }> {
    try {
      const res = await fetch(`/v1/seasons/${encodeURIComponent(seasonId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...csrfHeaders(),
        },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as SeasonResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  archiveSeason(seasonId: string) {
    return this.changeSeasonState(seasonId, 'archive')
  }

  activateSeason(seasonId: string) {
    return this.changeSeasonState(seasonId, 'activate')
  }

  reactivateSeason(seasonId: string) {
    return this.changeSeasonState(seasonId, 'reactivate')
  }

  private async changeSeasonState(
    seasonId: string,
    action: 'archive' | 'activate' | 'reactivate',
  ): Promise<{ ok: boolean; status: number; data?: SeasonResponse }> {
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/actions/${action}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { ...csrfHeaders() },
        },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as SeasonResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async deleteSeason(seasonId: string): Promise<{ ok: boolean; status: number }> {
    try {
      const res = await fetch(`/v1/seasons/${encodeURIComponent(seasonId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { ...csrfHeaders() },
      })
      if (res.status !== 204) {
        return { ok: false, status: res.status }
      }
      return { ok: true, status: res.status }
    } catch {
      return { ok: false, status: 0 }
    }
  }
}
