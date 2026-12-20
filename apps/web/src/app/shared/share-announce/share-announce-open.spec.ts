import { MatDialog } from '@angular/material/dialog'
import { describe, expect, it, vi } from 'vitest'

import { emptyRoleSlots } from '../../core/events/event-types'
import { ShareAnnounceDialog } from './share-announce-dialog'
import { openAvailabilityNudgeDialog, openEventAnnounceDialog } from './share-announce-open'

describe('openEventAnnounceDialog', () => {
  it('opens ShareAnnounceDialog with event intent', () => {
    const dialogOpen = vi.fn().mockReturnValue({ afterClosed: () => ({ subscribe: vi.fn() }) })
    const dialog = { open: dialogOpen } as unknown as MatDialog

    openEventAnnounceDialog(dialog, {
      seasonId: 'season-1',
      seasonSlug: 'saison-a',
      troupeSlug: 'troupe-a',
      event: {
        id: 'event-1',
        seasonId: 'season-1',
        slug: 'event-1',
        title: 'Apérock',
        description: null,
        location: null,
        startsAt: '2026-05-12T19:00:00.000Z',
        archived: false,
        templateType: 'custom',
        roleSlots: emptyRoleSlots(),
        createdAt: '',
        updatedAt: '',
        availabilityOpenedAt: '2026-01-01T00:00:00.000Z',
      },
    })

    expect(dialogOpen).toHaveBeenCalledWith(
      ShareAnnounceDialog,
      expect.objectContaining({
        data: expect.objectContaining({
          intent: 'event',
          eventId: 'event-1',
          eventTitle: 'Apérock',
        }),
      }),
    )
  })
})

it('propagates informational mode and end date to the share dialog', () => {
  const open = vi.fn()
  openEventAnnounceDialog({ open } as unknown as MatDialog, {
    seasonId: 's', seasonSlug: 's', troupeSlug: 't',
    event: {
      id: 'e', seasonId: 's', slug: 'e', title: 'Week-end', description: null, location: null,
      startsAt: '2026-12-18T10:00:00Z', archived: false, templateType: 'custom',
      roleSlots: emptyRoleSlots(), createdAt: '', updatedAt: '', participationMode: 'INFORMATION',
      schedule: { startDate: '2026-12-18', endDate: '2026-12-19', startTime: null, endTime: null },
    },
  })
  expect(open).toHaveBeenCalledWith(ShareAnnounceDialog, expect.objectContaining({
    data: expect.objectContaining({ informational: true, eventEndDate: '2026-12-19' }),
  }))
})

describe('openAvailabilityNudgeDialog', () => {
  it('opens ShareAnnounceDialog with availability_nudge intent', () => {
    const dialogOpen = vi.fn().mockReturnValue({ afterClosed: () => ({ subscribe: vi.fn() }) })
    const dialog = { open: dialogOpen } as unknown as MatDialog

    openAvailabilityNudgeDialog(dialog, {
      seasonId: 'season-1',
      seasonSlug: 'saison-a',
      troupeSlug: 'troupe-a',
      event: {
        id: 'event-1',
        seasonId: 'season-1',
        slug: 'event-1',
        title: 'Apérock',
        description: null,
        location: null,
        startsAt: '2026-05-12T19:00:00.000Z',
        archived: false,
        templateType: 'custom',
        roleSlots: emptyRoleSlots(),
        createdAt: '',
        updatedAt: '',
        availabilityOpenedAt: '2026-01-01T00:00:00.000Z',
      },
    })

    expect(dialogOpen).toHaveBeenCalledWith(
      ShareAnnounceDialog,
      expect.objectContaining({
        data: expect.objectContaining({
          intent: 'availability_nudge',
          eventId: 'event-1',
        }),
      }),
    )
  })
})

describe('openShareAnnounceDialog close value', () => {
  it('does not subscribe to afterClosed for dispatch snack', () => {
    const subscribe = vi.fn()
    const dialogOpen = vi.fn().mockReturnValue({ afterClosed: () => ({ subscribe }) })
    const dialog = { open: dialogOpen } as unknown as MatDialog

    openEventAnnounceDialog(dialog, {
      seasonId: 'season-1',
      seasonSlug: 'saison-a',
      troupeSlug: 'troupe-a',
      event: {
        id: 'event-1',
        seasonId: 'season-1',
        slug: 'event-1',
        title: 'Apérock',
        description: null,
        location: null,
        startsAt: '2026-05-12T19:00:00.000Z',
        archived: false,
        templateType: 'custom',
        roleSlots: emptyRoleSlots(),
        createdAt: '',
        updatedAt: '',
        availabilityOpenedAt: '2026-01-01T00:00:00.000Z',
      },
    })

    expect(subscribe).not.toHaveBeenCalled()
  })
})
