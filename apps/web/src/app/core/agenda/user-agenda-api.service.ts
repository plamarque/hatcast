import { Injectable } from '@angular/core'

import type { AvailabilityStatus } from '../availability/availability-status'
import type { TeamStatusBadge } from '../composition/composition-lifecycle'
import type { PollGroup, PollSummary } from '../polls/poll-api.service'

export interface UserAgendaItem {
  eventId: string
  eventSlug: string
  title: string
  startsAt: string
  startTimeKnown?: boolean | null
  endDate?: string | null
  participationMode?: string
  availabilityCounts?: import('../events/event-api.service').AvailabilityCounts | null
  eventNature?: string
  rolePoll?: boolean
  simpleTeamCapacity?: number | null
  location: string | null
  description?: string | null
  troupeId: string
  troupeName: string
  troupeSlug: string
  seasonId: string
  seasonSlug: string
  seasonTitle: string
  myAvailabilityStatus: AvailabilityStatus | null
  teamStatusBadge?: TeamStatusBadge | null
  participantFocus?: {
    availabilityStatus: AvailabilityStatus
    compositionRoleKey?: string | null
    roleDefinition?: import('../events/event-types').GroupRoleDefinition | null
    inTeam: boolean
    slotParticipationStatus?: 'pending' | 'confirmed' | 'declined' | null
  } | null
}

export interface UserAgendaTroupeFilter {
  id: string
  name: string
  slug: string
}

export interface UserAgendaSeasonFilter {
  historyAllowed?: boolean
  id: string
  title: string
  slug: string
  troupeId: string
}

export interface UserAgendaParticipationFilters {
  troupes: UserAgendaTroupeFilter[]
  seasons: UserAgendaSeasonFilter[]
}

export interface UserAgendaResponse {
  content: UserAgendaItem[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  filterBarVisible: boolean
  noParticipation: boolean
  participationFilters?: UserAgendaParticipationFilters | null
  /** Standalone poll deadlines, separate from paginated season events. */
  pollDeadlines?: PollSummary[]
  pollGroups?: PollGroup[]
  /** Event scopes when a poll member needs the filter catalog beyond the legacy visible bar. */
  pollEventFilters?: UserAgendaParticipationFilters | null
  previousEventDate?: string | null
}

export interface UserAgendaListParams {
  page?: number
  size?: number
  scope?: 'upcoming' | 'range'
  fromDate?: string
  toDate?: string
  includePreviousEvent?: boolean
  troupeId?: string
  seasonId?: string
}

@Injectable({ providedIn: 'root' })
export class UserAgendaApiService {
  async listAgenda(
    params: UserAgendaListParams = {},
  ): Promise<{ ok: boolean; status: number; data?: UserAgendaResponse }> {
    const q = new URLSearchParams({
      page: String(params.page ?? 0),
      size: String(params.size ?? 50),
      scope: params.scope ?? 'upcoming',
    })
    if (params.fromDate) q.set('fromDate', params.fromDate)
    if (params.toDate) q.set('toDate', params.toDate)
    if (params.includePreviousEvent) q.set('includePreviousEvent', 'true')
    if (params.troupeId) {
      q.set('troupeId', params.troupeId)
    }
    if (params.seasonId) {
      q.set('seasonId', params.seasonId)
    }

    try {
      const res = await fetch(`/v1/me/agenda?${q}`, { credentials: 'include' })
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as UserAgendaResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }
}
