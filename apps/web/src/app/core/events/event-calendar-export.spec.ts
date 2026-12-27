import { describe, expect, it } from 'vitest'

import {
  buildCalendarDescription,
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildIcsUid,
  buildOutlookCalendarUrl,
  computeCalendarEndInstant,
  escapeIcsText,
  foldIcsLine,
  formatIcsUtcInstant,
  isEventPastForCalendar,
  sanitizeIcsFilename,
} from './event-calendar-export'

const context = {
  origin: 'https://hatcast.app',
  troupeSlug: 'improbots',
  seasonSlug: '2025-2026',
}

const baseEvent = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  slug: 'spectacle-du-15',
  title: 'Cabaret du samedi',
  description: 'Une soirée impro',
  location: 'Théâtre ABC, Paris',
  startsAt: '2026-07-15T17:00:00.000Z',
  templateType: 'cabaret',
}

describe('event-calendar-export', () => {
  it('handles Paris dates in year one', () => {
    const event = { ...baseEvent, startsAt: '0001-01-01T11:50:39Z', schedule: { startDate: '0001-01-01', startTime: '12:00', endDate: '0001-01-01', endTime: '13:00' } }
    expect(buildIcsContent(event, context)).toContain('DTEND:00010101T125039Z')
  })

  it('handles the historical Paris offset including seconds', () => {
    const event = { ...baseEvent, startsAt: '1900-01-01T11:50:39Z', schedule: { startDate: '1900-01-01', startTime: '12:00', endDate: '1900-01-01', endTime: '13:00' } }
    expect(buildIcsContent(event, context)).toContain('DTEND:19000101T125039Z')
  })

  it('rejects an unrepresentable exclusive end beyond year 9999', () => {
    const event = { ...baseEvent, schedule: { startDate: '9999-12-31', startTime: null, endDate: '9999-12-31', endTime: null } }
    for (const exportEvent of [buildIcsContent, buildGoogleCalendarUrl, buildOutlookCalendarUrl]) {
      expect(() => exportEvent(event, context)).toThrow('non représentable')
    }
  })

  it('exports unknown hours as an inclusive multiday all-day event', () => {
    const event = { ...baseEvent, schedule: { startDate: '2026-03-28', startTime: null, endDate: '2026-03-29', endTime: null } }
    expect(buildIcsContent(event, context)).toContain('DTSTART;VALUE=DATE:20260328\r\nDTEND;VALUE=DATE:20260330')
    expect(new URL(buildGoogleCalendarUrl(event, context)).searchParams.get('dates')).toBe('20260328/20260330')
    const outlook = new URL(buildOutlookCalendarUrl(event, context)).searchParams
    expect(outlook.get('allday')).toBe('true')
    expect(outlook.get('enddt')).toBe('2026-03-30')
  })

  it('exports a known midnight and end across the Paris daylight saving change', () => {
    const event = { ...baseEvent, startsAt: '2026-03-27T23:00:00Z', schedule: { startDate: '2026-03-28', startTime: '00:00', endDate: '2026-03-29', endTime: '18:00' } }
    expect(buildIcsContent(event, context)).toContain('DTSTART:20260327T230000Z\r\nDTEND:20260329T160000Z')
    expect(new URL(buildGoogleCalendarUrl(event, context)).searchParams.get('dates')).toBe('20260327T230000Z/20260329T160000Z')
    expect(new URL(buildOutlookCalendarUrl(event, context)).searchParams.get('enddt')).toBe('2026-03-29T16:00:00.000Z')
  })

  it('uses four elapsed hours from a known midnight across the Paris clock change', () => {
    const event = { ...baseEvent, startsAt: '2026-03-28T23:00:00Z', schedule: { startDate: '2026-03-29', startTime: '00:00', endDate: '2026-03-29', endTime: null } }
    expect(buildIcsContent(event, context)).toContain('DTSTART:20260328T230000Z\r\nDTEND:20260329T030000Z')
    expect(new URL(buildGoogleCalendarUrl(event, context)).searchParams.get('dates')).toBe('20260328T230000Z/20260329T030000Z')
    const outlook = new URL(buildOutlookCalendarUrl(event, context)).searchParams
    expect(outlook.get('allday')).toBe('false')
    expect(outlook.get('enddt')).toBe('2026-03-29T03:00:00.000Z')
    expect(buildCalendarDescription(event, context)).toContain('Heure de début : 00:00')
  })

  describe('escapeIcsText', () => {
    it('escapes RFC 5545 special characters', () => {
      expect(escapeIcsText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne')
    })
  })

  describe('foldIcsLine', () => {
    it('folds lines longer than 75 octets with CRLF + space', () => {
      const long = 'a'.repeat(80)
      const folded = foldIcsLine(long)
      expect(folded).toContain('\r\n ')
      const firstLine = folded.split('\r\n')[0]
      expect(new TextEncoder().encode(firstLine).length).toBeLessThanOrEqual(75)
    })

    it('does not split UTF-8 multibyte sequences', () => {
      const line = 'é'.repeat(40)
      const folded = foldIcsLine(line)
      expect(folded.replace(/\r\n /g, '')).toBe(line)
    })
  })

  describe('computeCalendarEndInstant (+4h DST)', () => {
    it('adds 4 hours during summer (DST Europe context — instant UTC)', () => {
      const end = computeCalendarEndInstant('2026-07-15T17:00:00.000Z')
      expect(end.toISOString()).toBe('2026-07-15T21:00:00.000Z')
    })

    it('adds 4 hours during winter', () => {
      const end = computeCalendarEndInstant('2026-01-15T18:00:00.000Z')
      expect(end.toISOString()).toBe('2026-01-15T22:00:00.000Z')
    })

    it('crosses midnight boundary', () => {
      const end = computeCalendarEndInstant('2026-03-01T22:30:00.000Z')
      expect(end.toISOString()).toBe('2026-03-02T02:30:00.000Z')
    })
  })

  describe('formatIcsUtcInstant', () => {
    it('formats UTC with Z suffix', () => {
      expect(formatIcsUtcInstant(new Date('2026-07-15T17:00:00.000Z'))).toBe(
        '20260715T170000Z',
      )
    })
  })

  describe('buildIcsUid / PRODID', () => {
    it('uses event UUID and origin hostname', () => {
      expect(buildIcsUid(baseEvent.id, context.origin)).toBe(
        `${baseEvent.id}@hatcast.app`,
      )
    })

    it('includes V2 PRODID and no X-ALT-DESC', () => {
      const ics = buildIcsContent(baseEvent, context)
      expect(ics).toContain('PRODID:-//HatCast//V2//FR')
      expect(ics).not.toContain('X-ALT-DESC')
      expect(ics).not.toContain('@impropick.com')
      expect(ics).toContain(`UID:${baseEvent.id}@hatcast.app`)
    })
  })

  describe('buildIcsContent', () => {
    it('includes DTSTART/DTEND in UTC with Z suffix', () => {
      const ics = buildIcsContent(baseEvent, context)
      expect(ics).toContain('DTSTART:20260715T170000Z')
      expect(ics).toContain('DTEND:20260715T210000Z')
    })

    it('omits confirmed team from description', () => {
      const ics = buildIcsContent(baseEvent, context)
      expect(ics).not.toMatch(/ÉQUIPE CONFIRMÉE/i)
      expect(ics).toContain('Type :')
      expect(ics).toContain('/saison/improbots/2025-2026/event/spectacle-du-15')
    })

    it('escapes location in ICS', () => {
      const ics = buildIcsContent(
        { ...baseEvent, location: 'Salle; A, B' },
        context,
      )
      expect(ics).toContain('LOCATION:Salle\\; A\\, B')
    })
  })

  describe('buildCalendarDescription', () => {
    it('builds canonical event URL via buildEventUrls', () => {
      const desc = buildCalendarDescription(baseEvent, context)
      expect(desc).toContain('https://hatcast.app/saison/improbots/2025-2026/event/spectacle-du-15')
      expect(desc).toContain('Type :')
    })
  })

  describe('buildGoogleCalendarUrl', () => {
    it('uses UTC instants in dates param', () => {
      const url = buildGoogleCalendarUrl(baseEvent, context)
      expect(url).toContain('calendar.google.com')
      expect(url).toContain('dates=20260715T170000Z%2F20260715T210000Z')
    })
  })

  describe('buildOutlookCalendarUrl', () => {
    it('uses ISO instants for startdt/enddt', () => {
      const url = buildOutlookCalendarUrl(baseEvent, context)
      expect(url).toContain('outlook.live.com')
      expect(url).toContain('startdt=2026-07-15T17%3A00%3A00.000Z')
      expect(url).toContain('enddt=2026-07-15T21%3A00%3A00.000Z')
    })
  })

  describe('sanitizeIcsFilename', () => {
    it('sanitizes title and uses date prefix from startsAt', () => {
      expect(sanitizeIcsFilename('Mon show !', '2026-07-15T17:00:00.000Z')).toBe(
        'Mon_show__2026-07-15.ics',
      )
    })
  })

  describe('isEventPastForCalendar', () => {
    it('returns true when startsAt is before now', () => {
      expect(
        isEventPastForCalendar('2020-01-01T12:00:00.000Z', new Date('2026-01-01T00:00:00.000Z')),
      ).toBe(true)
    })

    it('returns false for future events', () => {
      expect(
        isEventPastForCalendar('2030-01-01T12:00:00.000Z', new Date('2026-01-01T00:00:00.000Z')),
      ).toBe(false)
    })
  })
})
