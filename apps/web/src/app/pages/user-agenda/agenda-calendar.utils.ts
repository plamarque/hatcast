import type { UserAgendaItem } from '../../core/agenda/user-agenda-api.service'
import { AGENDA_TIME_ZONE } from '../season-home/season-events.utils'

const parisDate = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: AGENDA_TIME_ZONE,
})

export function agendaDate(instant = new Date()): string {
  return parisDate.format(instant)
}

export function civilDate(date: string): Date {
  return new Date(date + 'T12:00:00Z')
}

export function shiftDay(date: string, days: number): string {
  const d = civilDate(date)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function monthStart(date: string, offset = 0): string {
  const d = civilDate(date.slice(0, 7) + '-01')
  d.setUTCMonth(d.getUTCMonth() + offset)
  return d.toISOString().slice(0, 10)
}

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions): string {
  return civilDate(date).toLocaleDateString('fr-FR', { ...options, timeZone: 'UTC' })
}

export function eventStart(event: UserAgendaItem): string {
  return agendaDate(new Date(event.startsAt))
}

export function eventEnd(event: UserAgendaItem): string {
  return event.endDate ?? eventStart(event)
}

export function coversDay(event: UserAgendaItem, day: string): boolean {
  return eventStart(event) <= day && eventEnd(event) >= day
}

export function monthDays(date: string): (string | null)[] {
  const first = monthStart(date)
  const offset = (civilDate(first).getUTCDay() + 6) % 7
  const days: (string | null)[] = Array.from({ length: offset }, () => null)
  for (let day = first; day < monthStart(first, 1); day = shiftDay(day, 1)) {
    days.push(day)
  }
  return days
}
