import { Injectable } from '@angular/core'
import type { MemberGender } from '../account/member-gender'
import { csrfHeaders } from '../http/hatcast-csrf'

export const POLLS_DISABLED_MESSAGE = 'Le module Sondages est désactivé pour cette association.'

export interface PollGroup {
  id: string
  name: string
  slug: string
}

export interface PollSummary {
  id: string
  troupeId: string
  troupeName: string
  troupeSlug: string
  question: string
  multiple: boolean
  deadline: string | null
  closed: boolean
  answered: boolean
}

export interface PollChoice {
  id: string
  label: string
}

export interface PollVoter {
  userId: string
  displayName: string
  avatarUrl?: string | null
  gender?: MemberGender
}

export interface PollResults {
  respondentCount: number
  choices: { id: string; count: number; voters?: PollVoter[] }[]
}

export interface PollDetail extends PollSummary {
  choices: PollChoice[]
  myChoiceIds: string[]
  canAnswer: boolean
  canClose: boolean
  canEdit: boolean
  canReopen: boolean
  revision: number
  results: PollResults | null
}

export interface PollCollection {
  canCreate: boolean
  polls: PollSummary[]
}

export interface PollCreateRequest {
  question: string
  choices: string[]
  multiple: boolean
  deadlineDate: string | null
  deadlineTime: string | null
}

export interface PollUpdateRequest {
  question: string
  choices: { id: string | null; label: string }[]
  deadlineDate: string | null
  deadlineTime: string | null
  revision: number
}

export interface PollReopenRequest {
  deadlineDate: string | null
  deadlineTime: string | null
  revision: number
}

export class PollApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

@Injectable({ providedIn: 'root' })
export class PollApiService {
  listTargets(): Promise<PollGroup[]> {
    return this.request('/v1/polls/targets')
  }

  list(troupeId: string): Promise<PollCollection> {
    return this.request(this.path(troupeId))
  }

  create(troupeId: string, body: PollCreateRequest): Promise<PollDetail> {
    return this.request(this.path(troupeId), 'POST', body)
  }

  get(troupeId: string, pollId: string): Promise<PollDetail> {
    return this.request(this.path(troupeId, pollId))
  }

  respond(troupeId: string, pollId: string, choiceIds: string[], revision?: number): Promise<PollDetail> {
    return this.request(this.path(troupeId, pollId) + '/response', 'PUT', { choiceIds, revision })
  }

  update(troupeId: string, pollId: string, body: PollUpdateRequest): Promise<PollDetail> {
    return this.request(this.path(troupeId, pollId), 'PUT', body)
  }

  reopen(troupeId: string, pollId: string, body: PollReopenRequest): Promise<PollDetail> {
    return this.request(this.path(troupeId, pollId) + '/reopen', 'POST', body)
  }

  remind(troupeId: string, pollId: string, revision: number): Promise<{ eligible: number; sent: number }> {
    return this.request(this.path(troupeId, pollId) + '/remind', 'POST', { revision })
  }

  close(troupeId: string, pollId: string, revision?: number): Promise<PollDetail> {
    return this.request(this.path(troupeId, pollId) + '/close', 'POST', { revision })
  }

  private path(troupeId: string, pollId?: string): string {
    return '/v1/troupes/' + encodeURIComponent(troupeId) + '/polls' +
      (pollId ? '/' + encodeURIComponent(pollId) : '')
  }

  private async request<T>(path: string, method = 'GET', body?: object): Promise<T> {
    let response: Response
    try {
      response = await fetch(path, {
        credentials: 'include',
        method,
        ...(method !== 'GET' ? {
          headers: { ...csrfHeaders(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {}),
        } : {}),
      })
    } catch {
      throw new PollApiError(0, 'Connexion impossible. Réessaie.')
    }
    if (!response.ok) {
      const problem = await response.json().catch(() => null)
      const message = (response.status === 400 || response.status === 409 ||
        (response.status === 403 && problem?.message === POLLS_DISABLED_MESSAGE))
        ? problem?.detail || problem?.message
        : null
      throw new PollApiError(response.status, typeof message === 'string' && message.trim()
        ? message
        : response.status === 403 ? 'Tu n’as pas accès à ce sondage.'
          : response.status === 404 ? 'Ce sondage est introuvable.'
          : response.status === 409 ? 'Le sondage est clôturé.'
          : 'Impossible de réaliser cette action. Réessaie.')
    }
    return await response.json() as T
  }
}
