import { Injectable } from '@angular/core'

import type { EventAvailabilitySummary } from '../availability/availability-api.service'
import type { CompositionResponse } from '../composition/composition-api.service'
import type { AvailabilityStatus } from '../availability/availability-status'
import type { MySeasonPermissions } from '../permissions/organizer-api.service'
import type { OrganizerResponse } from '../permissions/organizer-api.service'
import type { ParticipantSelector } from '../participants/participant-api.service'
import type { TroupeCategory } from '../troupes/troupe-api.service'
import type { TeamStatusBadge } from '../composition/composition-lifecycle'
import { csrfHeaders } from '../http/hatcast-csrf'

export interface PublicListing {
  title: string
  description: string
  location: string
  startsAt: string
  endsAt?: string | null
}

export interface ThumbnailLibraryEntry {
  id: string
  name: string
  editable: boolean
  temporary: boolean
}

export interface ThumbnailLibrary {
  entries: ThumbnailLibraryEntry[]
  selectedId: string | null
  defaultId: string | null
}

export interface EventSchedule {
  startDate: string
  startTime: string | null
  endDate: string | null
  endTime: string | null
}

export type AvailabilityCounts = Record<AvailabilityStatus, number>

export interface EventResponse {
  id: string
  seasonId: string
  slug: string
  title: string
  description: string | null
  bookingUrl?: string | null
  location: string | null
  startsAt: string
  schedule?: EventSchedule | null
  archived: boolean
  templateType: string
  drawAllowed?: boolean
  eventNature?: string
  participationMode?: string
  availabilityCounts?: AvailabilityCounts | null
  roleSlots: Record<string, number>
  roleCapacities?: Record<string, number> | null
  rolePoll?: boolean
  manualSelection?: boolean
  simpleTeamCapacity?: number | null
  roleCatalog?: import('./event-types').GroupRoleCatalog
  eventTypeCatalog?: import('./event-types').GroupEventTypeCatalog
  createdAt: string
  updatedAt: string
  myAvailabilityStatus?: AvailabilityStatus
  participantFocus?: {
    availabilityStatus: AvailabilityStatus
    compositionRoleKey?: string | null
    roleDefinition?: import('./event-types').GroupRoleDefinition | null
    inTeam: boolean
    slotParticipationStatus?: 'pending' | 'confirmed' | 'declined' | null
  }
  compositionLifecycle?: string
  teamStatusBadge?: TeamStatusBadge
  compositionPublishedAt?: string | null
  /** Null = draft (availability collection closed). */
  availabilityOpenedAt?: string | null
  publicListingEligible?: boolean
  publicListing?: PublicListing | null
  /** Null = principal category (ADR-0013). */
  category?: string | null
}

export interface PagedEventsResponse {
  content: EventResponse[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface NewWishOption {
  label: string
  capacity?: number | null
  reusable?: boolean
  addToType?: boolean
  typeCapacity?: number | null
}

export interface CreateEventBody {
  choiceCatalogAware?: boolean
  eventNature?: string
  participationMode?: string
  title: string
  startsAt?: string
  schedule?: EventSchedule
  description?: string | null
  bookingUrl?: string | null
  location?: string | null
  templateType?: string
  roleSlots?: Record<string, number>
  roleCapacities?: Record<string, number>
  newWishes?: NewWishOption[]
  slug?: string
  category?: string | null
}

export interface UpdateEventBody {
  eventTypeCatalogAware?: boolean
  participationMode?: string
  title?: string | null
  startsAt?: string | null
  schedule?: EventSchedule
  description?: string | null
  bookingUrl?: string | null
  location?: string | null
  templateType?: string
  roleSlots?: Record<string, number>
  roleCapacities?: Record<string, number>
  newWishes?: NewWishOption[]
  reusableWishKeys?: string[]
  renamedWishLabels?: Record<string, string>
  slug?: string
  /** Send JSON `null` to clear; omit field to leave unchanged. */
  category?: string | null
}

export type EventListScope = 'all' | 'upcoming' | 'past'

export type EventPageTab = 'infos' | 'dispos' | 'equipe'

export interface EventPageResponse {
  event: EventResponse
  permissions: MySeasonPermissions
  participantSelectors: ParticipantSelector[]
  organizers?: OrganizerResponse[]
  categories?: TroupeCategory[]
  availabilitySummary?: EventAvailabilitySummary | null
  composition?: CompositionResponse
  /** True when at least one eligible participant has not answered (Relance dispos). */
  hasUnknownAvailability?: boolean
}

export type EventMutationResult = {
  ok: boolean
  status: number
  data?: EventResponse
  errorMessage?: string
}

async function readApiErrorMessage(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { message?: string }
    const message = body.message?.trim()
    return message || undefined
  } catch {
    return undefined
  }
}

@Injectable({ providedIn: 'root' })
export class EventApiService {
  async getEventBySlug(
    seasonId: string,
    eventSlug: string,
  ): Promise<{ ok: boolean; status: number; data?: EventResponse }> {
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/events/by-slug/${encodeURIComponent(eventSlug)}`,
        { credentials: 'include' },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as EventResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async getEvent(
    seasonId: string,
    eventId: string,
  ): Promise<{ ok: boolean; status: number; data?: EventResponse }> {
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/events/${encodeURIComponent(eventId)}`,
        { credentials: 'include' },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as EventResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async getEventPage(
    seasonId: string,
    eventRef: string,
    options: {
      tab?: EventPageTab
      includeChances?: boolean
      bySlug?: boolean
    } = {},
  ): Promise<{ ok: boolean; status: number; data?: EventPageResponse }> {
    const tab = options.tab ?? 'infos'
    const q = new URLSearchParams({ tab })
    if (options.includeChances) {
      q.set('includeChances', 'true')
    }
    const path = options.bySlug
      ? `/v1/seasons/${encodeURIComponent(seasonId)}/events/by-slug/${encodeURIComponent(eventRef)}/page?${q}`
      : `/v1/seasons/${encodeURIComponent(seasonId)}/events/${encodeURIComponent(eventRef)}/page?${q}`
    try {
      const res = await fetch(path, { credentials: 'include' })
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as EventPageResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async listEvents(
    seasonId: string,
    page: number,
    size: number,
    scope: EventListScope,
    options: { participantId?: string | null } = {},
  ): Promise<{ ok: boolean; status: number; data?: PagedEventsResponse }> {
    const q = new URLSearchParams({
      page: String(page),
      size: String(size),
      scope,
    })
    if (options.participantId) {
      q.set('participantId', options.participantId)
    }
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/events?${q}`,
        { credentials: 'include' },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as PagedEventsResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async createEvent(seasonId: string, body: CreateEventBody): Promise<EventMutationResult> {
    try {
      const res = await fetch(`/v1/seasons/${encodeURIComponent(seasonId)}/events`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...csrfHeaders(),
        },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        return { ok: false, status: res.status, errorMessage: await readApiErrorMessage(res) }
      }
      const data = (await res.json()) as EventResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async updateEvent(
    seasonId: string,
    eventId: string,
    body: UpdateEventBody,
  ): Promise<EventMutationResult> {
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/events/${encodeURIComponent(eventId)}`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...csrfHeaders(),
          },
          body: JSON.stringify(body),
        },
      )
      if (!res.ok) {
        return { ok: false, status: res.status, errorMessage: await readApiErrorMessage(res) }
      }
      const data = (await res.json()) as EventResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async startSelection(seasonId: string, eventId: string, capacity?: number) {
    return this.eventAction(seasonId, eventId, 'start-selection', capacity)
  }

  async archiveEvent(seasonId: string, eventId: string) {
    return this.eventAction(seasonId, eventId, 'archive')
  }

  private async eventAction(
    seasonId: string,
    eventId: string,
    action: 'archive' | 'start-selection',
    capacity?: number,
  ): Promise<{ ok: boolean; status: number; data?: EventResponse }> {
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/events/${encodeURIComponent(eventId)}/actions/${action}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { ...csrfHeaders(), ...(capacity == null ? {} : { 'Content-Type': 'application/json' }) },
          ...(capacity == null ? {} : { body: JSON.stringify({ capacity }) }),
        },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as EventResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async unarchiveEvent(
    seasonId: string,
    eventId: string,
  ): Promise<{ ok: boolean; status: number; data?: EventResponse }> {
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/events/${encodeURIComponent(eventId)}/actions/unarchive`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { ...csrfHeaders() },
        },
      )
      if (!res.ok) {
        return { ok: false, status: res.status }
      }
      const data = (await res.json()) as EventResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async openAvailability(
    seasonId: string,
    eventId: string,
    publicListing?: PublicListing,
  ): Promise<EventMutationResult> {
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/events/${encodeURIComponent(eventId)}/actions/open-availability`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { ...csrfHeaders(), ...(publicListing && { 'Content-Type': 'application/json' }) },
          body: publicListing ? JSON.stringify(publicListing) : undefined,
        },
      )
      if (!res.ok) {
        return { ok: false, status: res.status, errorMessage: await readApiErrorMessage(res) }
      }
      const data = (await res.json()) as EventResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  /**
   * open-availability can succeed server-side while the client sees a timeout or empty body
   * (slow composition enrichment). Refetch the event before reporting failure.
   */
  async openAvailabilityResilient(
    seasonId: string,
    eventId: string,
    publicListing?: PublicListing,
  ): Promise<EventMutationResult> {
    const open = await this.openAvailability(seasonId, eventId, publicListing)
    const matchesListing = (event: EventResponse): boolean => {
      if (!publicListing) return true
      const actual = event.publicListing
      return !!actual && actual.title === publicListing.title &&
        actual.description === publicListing.description && actual.location === publicListing.location &&
        Date.parse(actual.startsAt) === Date.parse(publicListing.startsAt) &&
        (actual.endsAt ? Date.parse(actual.endsAt) : null) === (publicListing.endsAt ? Date.parse(publicListing.endsAt) : null)
    }
    if (open.ok && open.data?.availabilityOpenedAt && matchesListing(open.data)) {
      return open
    }
    const refetch = await this.getEvent(seasonId, eventId)
    if (refetch.ok && refetch.data?.availabilityOpenedAt && matchesListing(refetch.data)) {
      return { ok: true, status: refetch.status, data: refetch.data }
    }
    if (!open.ok) {
      return open
    }
    return {
      ok: false,
      status: open.status,
      errorMessage: open.errorMessage ?? 'Publication impossible.',
    }
  }

  async getThumbnailLibrary(path: string): Promise<ThumbnailLibrary> {
    const response = await fetch(path, { credentials: 'include', cache: 'no-store' })
    if (!response.ok) throw new Error(await readApiErrorMessage(response) ?? 'Impossible de charger la bibliothèque.')
    return response.json()
  }

  async changeThumbnailLibrary(path: string, method: 'POST' | 'PUT' | 'PATCH', payload: FormData | object): Promise<void> {
    const multipart = payload instanceof FormData
    const response = await fetch(path, {
      method,
      credentials: 'include',
      headers: { ...csrfHeaders(), ...(!multipart && { 'Content-Type': 'application/json' }) },
      body: multipart ? payload : JSON.stringify(payload),
    })
    if (!response.ok) throw new Error(await readApiErrorMessage(response) ?? 'Impossible de modifier la vignette.')
  }

  async updatePublicListing(
    seasonId: string,
    eventId: string,
    listing: PublicListing | null,
  ): Promise<EventMutationResult> {
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/events/${encodeURIComponent(eventId)}/public-listing`,
        {
          method: listing ? 'PUT' : 'DELETE',
          credentials: 'include',
          headers: { ...csrfHeaders(), ...(listing && { 'Content-Type': 'application/json' }) },
          body: listing ? JSON.stringify(listing) : undefined,
        },
      )
      if (!res.ok) {
        return { ok: false, status: res.status, errorMessage: await readApiErrorMessage(res) }
      }
      const data = (await res.json()) as EventResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }

  async closeAvailability(
    seasonId: string,
    eventId: string,
  ): Promise<EventMutationResult> {
    try {
      const res = await fetch(
        `/v1/seasons/${encodeURIComponent(seasonId)}/events/${encodeURIComponent(eventId)}/actions/close-availability`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { ...csrfHeaders() },
        },
      )
      if (!res.ok) {
        return { ok: false, status: res.status, errorMessage: await readApiErrorMessage(res) }
      }
      const data = (await res.json()) as EventResponse
      return { ok: true, status: res.status, data }
    } catch {
      return { ok: false, status: 0 }
    }
  }
}
