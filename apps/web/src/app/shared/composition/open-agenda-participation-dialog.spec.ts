import type { MatDialog } from '@angular/material/dialog'
import type { MatSnackBar } from '@angular/material/snack-bar'
import { of } from 'rxjs'
import { describe, expect, it, vi } from 'vitest'

import type { CompositionApiService } from '../../core/composition/composition-api.service'
import { openAgendaParticipationDialog } from './open-agenda-participation-dialog'

describe('workshop participation from the agenda', () => {
  function setup(visibility: 'validated' | 'organizerDraft') {
    const open = vi.fn(() => ({ afterClosed: () => of({ status: 'confirmed', note: null }) }))
    const updateSlotParticipation = vi.fn().mockResolvedValue({ ok: true })
    const getComposition = vi.fn().mockResolvedValue({ ok: true, data: {
      visibility, viewerParticipantIds: ['alex'],
      slots: [{ roleKey: 'coach', slotIndex: 4, participantId: 'alex', participationStatus: 'pending' }],
    } })
    const respond = () => openAgendaParticipationDialog(
      { open } as unknown as MatDialog,
      { getComposition, updateSlotParticipation } as unknown as CompositionApiService,
      { open: vi.fn() } as unknown as MatSnackBar,
      { seasonId: 'season', eventId: 'stage', eventTitle: 'Stage', eventStartsAt: '2032-01-03',
        roleKey: 'coach', currentStatus: 'pending' },
    )
    return { respond, open, updateSlotParticipation }
  }

  it('binds the answer to the occupant seen before opening the dialog', async () => {
    const { respond, updateSlotParticipation } = setup('validated')
    await respond()
    expect(updateSlotParticipation).toHaveBeenCalledWith('season', 'stage', 'coach', 4, 'confirmed', null, 'alex')
  })

  it('does not open a stale confirmation once the team has been unlocked', async () => {
    const { respond, open, updateSlotParticipation } = setup('organizerDraft')
    await respond()
    expect(open).not.toHaveBeenCalled()
    expect(updateSlotParticipation).not.toHaveBeenCalled()
  })
})
