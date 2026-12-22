import { describe, expect, it } from 'vitest'

import {
  canValidateComposition,
  EQUIPE_ACTION_LABELS,
  resolveEquipePrimaryAction,
  resolveEquipeToolbarLayout,
  shouldPutShareInOverflow,
  type EquipeActionFlags,
} from './composition-equipe-actions'

function flags(overrides: Partial<EquipeActionFlags> = {}): EquipeActionFlags {
  return {
    canValidate: false,
    canFillGaps: false,
    canAnnounceComposition: false,
    canDraw: false,
    canUnlock: false,
    canShareDraw: false,
    hasAssignedSlot: false,
    ...overrides,
  }
}

describe('resolveEquipePrimaryAction', () => {
  it('returns publish when canValidate', () => {
    expect(resolveEquipePrimaryAction(flags({ canValidate: true, hasAssignedSlot: true }))).toBe(
      'publish',
    )
  })

  it('returns fill before announce when both apply', () => {
    expect(
      resolveEquipePrimaryAction(
        flags({ canFillGaps: true, canAnnounceComposition: true, hasAssignedSlot: true }),
      ),
    ).toBe('fill')
  })

  it('offers automatic allocation as the primary workshop action, then keeps publication primary', () => {
    expect(resolveEquipeToolbarLayout(flags({ canAllocateWorkshop: true })).primary).toBe('allocate')
    expect(resolveEquipeToolbarLayout(flags({ canAllocateWorkshop: true, canValidate: true, canShareDraw: true })))
      .toEqual({ primary: 'publish', grid: ['publish', 'allocate', 'share'], overflow: [] })
  })

  it('returns draw for empty composition', () => {
    expect(resolveEquipePrimaryAction(flags({ canDraw: true, hasAssignedSlot: false }))).toBe('draw')
  })

  it('returns draw when slots exist but validate is not available', () => {
    expect(
      resolveEquipePrimaryAction(flags({ canDraw: true, hasAssignedSlot: true })),
    ).toBe('draw')
  })
})

describe('shouldPutShareInOverflow', () => {
  it('keeps share in grid during draft publish + draw', () => {
    expect(
      shouldPutShareInOverflow(
        flags({
          canShareDraw: true,
          canValidate: true,
          canDraw: true,
          hasAssignedSlot: true,
        }),
      ),
    ).toBe(false)
  })

  it('keeps share in grid when only share and draw are visible', () => {
    expect(
      shouldPutShareInOverflow(flags({ canShareDraw: true, canDraw: true, hasAssignedSlot: false })),
    ).toBe(false)
  })

  it('puts share in overflow when three other toolbar actions are visible', () => {
    expect(
      shouldPutShareInOverflow(
        flags({
          canShareDraw: true,
          canValidate: true,
          canDraw: true,
          canUnlock: true,
          hasAssignedSlot: true,
        }),
      ),
    ).toBe(true)
  })
})

describe('canValidateComposition', () => {
  it('returns false when composition is locked or interaction blocked', () => {
    const composition = {
      publishedAt: null,
      validatedAt: null,
      visibility: 'organizerDraft' as const,
      slots: [{ roleKey: 'player', slotIndex: 0, participantId: 'p-1', participationStatus: 'pending' as const }],
    }

    expect(
      canValidateComposition({
        canManageComposition: true,
        composition,
      }),
    ).toBe(true)

    expect(
      canValidateComposition({
        canManageComposition: true,
        composition: { ...composition, validatedAt: '2026-01-01T00:00:00.000Z' },
      }),
    ).toBe(false)

    expect(
      canValidateComposition({
        canManageComposition: true,
        composition,
        compositionInteractionBlocked: true,
      }),
    ).toBe(false)
  })
})

describe('EQUIPE_ACTION_LABELS', () => {
  it('matches event-equipe-tab toolbar button copy', () => {
    expect(EQUIPE_ACTION_LABELS.publish).toBe('Publier')
    expect(EQUIPE_ACTION_LABELS.draw).toBe('Tirer au sort')
    expect(EQUIPE_ACTION_LABELS.announce).toBe('Annoncer la compo')
    expect(EQUIPE_ACTION_LABELS.fill).toBe('Compléter')
    expect(EQUIPE_ACTION_LABELS.unlock).toBe('Déverrouiller')
    expect(EQUIPE_ACTION_LABELS.share).toBe('Partager')
  })
})

describe('resolveEquipeToolbarLayout', () => {
  it('shows publish, draw and share in grid for draft toolbar', () => {
    const layout = resolveEquipeToolbarLayout(
      flags({
        canValidate: true,
        canDraw: true,
        canShareDraw: true,
        hasAssignedSlot: true,
      }),
    )
    expect(layout.primary).toBe('publish')
    expect(layout.grid).toEqual(['publish', 'draw', 'share'])
    expect(layout.overflow).toEqual([])
  })

  it('keeps announce primary with unlock secondary', () => {
    const layout = resolveEquipeToolbarLayout(
      flags({
        canAnnounceComposition: true,
        canUnlock: true,
        hasAssignedSlot: true,
      }),
    )
    expect(layout.primary).toBe('announce')
    expect(layout.grid).toEqual(['announce', 'unlock'])
    expect(layout.overflow).toEqual([])
  })

  it('shows only draw in grid for empty composition', () => {
    const layout = resolveEquipeToolbarLayout(flags({ canDraw: true }))
    expect(layout.primary).toBe('draw')
    expect(layout.grid).toEqual(['draw'])
    expect(layout.overflow).toEqual([])
  })
})
