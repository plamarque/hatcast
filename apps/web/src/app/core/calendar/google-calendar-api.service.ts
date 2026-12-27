import { Injectable } from '@angular/core'
import { csrfHeaders } from '../http/hatcast-csrf'

export interface CalendarFollow {
  troupeId: string
  name: string
  state: 'available' | 'reader' | 'pending' | 'removal-pending'
  calendarId?: string
}
export interface CalendarConnection {
  connected: boolean
  account: string | null
  expired: boolean
  follows?: CalendarFollow[]
}
export type CalendarAvailability = 'free' | 'busy' | 'unknown-time' | 'unknown'

export interface CalendarConflict {
  title: string | null
  start: string
  end: string
  overlapStart: string
  overlapEnd: string
}

export interface CalendarResult {
  state: CalendarAvailability | 'expired' | 'error'
  conflicts?: CalendarConflict[]
  start?: string
  end?: string
  estimated?: boolean
}

@Injectable({ providedIn: 'root' })
export class GoogleCalendarApiService {
  async connection(troupeId?: string): Promise<CalendarConnection | null> {
    try {
      const response = await fetch('/v1/me/google-calendar' + this.query(troupeId), { credentials: 'include', cache: 'no-store' })
      return response.ok ? await response.json() as CalendarConnection : null
    } catch {
      return null
    }
  }

  private query(troupeId?: string): string {
    return troupeId ? '?troupeId=' + encodeURIComponent(troupeId) : ''
  }

  async connect(troupeId?: string, writer = false): Promise<boolean> {
    const path = writer
      ? '/v1/troupes/' + encodeURIComponent(troupeId!) + '/google-calendar-module/connect'
      : '/v1/me/google-calendar/connect' + this.query(troupeId)
    try {
      const response = await fetch(path, {
        method: 'POST', credentials: 'include', headers: csrfHeaders(),
      })
      if (!response.ok) return false
      const data = await response.json() as { url: string }
      if (!data.url.startsWith('https://accounts.google.com/')) return false
      window.location.assign(data.url)
      return true
    } catch {
      return false
    }
  }

  async follow(troupeId: string, follow: boolean): Promise<CalendarFollow | null> {
    try {
      const response = await fetch('/v1/me/google-calendar/follows/' + encodeURIComponent(troupeId), {
        method: follow ? 'PUT' : 'DELETE', credentials: 'include', headers: csrfHeaders(),
      })
      return response.ok ? await response.json() as CalendarFollow : null
    } catch {
      return null
    }
  }

  async retry(troupeId: string): Promise<string> {
    try {
      const response = await fetch('/v1/troupes/' + encodeURIComponent(troupeId) + '/google-calendar-module/retry', {
        method: 'POST', credentials: 'include', headers: csrfHeaders(),
      })
      if (response.ok) return (await response.json()).syncState
    } catch {
      return 'unknown'
    }
    return 'unknown'
  }

  async disconnect(): Promise<boolean> {
    try {
      return (await fetch('/v1/me/google-calendar', {
        method: 'DELETE', credentials: 'include', headers: csrfHeaders(),
      })).ok
    } catch {
      return false
    }
  }

  async availability(seasonId: string, eventId: string): Promise<CalendarResult> {
    const path = '/v1/seasons/' + encodeURIComponent(seasonId) + '/events/' + encodeURIComponent(eventId)
    try {
      const response = await fetch(path + '/google-calendar/availability', { credentials: 'include', cache: 'no-store' })
      if (response.status === 401) return { state: 'expired' }
      if (!response.ok) return { state: 'error' }
      return await response.json() as CalendarResult
    } catch {
      return { state: 'error' }
    }
  }
}
