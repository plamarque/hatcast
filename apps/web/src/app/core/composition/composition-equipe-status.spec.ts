import { describe, expect, it } from 'vitest'

import { emptyRoleSlots } from '../events/event-types'
import type { CompositionResponse } from './composition-api.service'
import { resolveCompositionEquipeStatus, resolveCompositionEquipeStatusFromEvent } from './composition-equipe-status'

function comp(overrides: Partial<CompositionResponse> = {}): CompositionResponse {
  return {
    publishedAt: null,
    validatedAt: null,
    visibility: 'organizerDraft',
    slots: [],
    ...overrides,
  }
}

describe('resolveCompositionEquipeStatus', () => {
  const roleSlots = { ...emptyRoleSlots(), player: 2 }

  it('returns À composer when no assignees', () => {
    const status = resolveCompositionEquipeStatus({
      composition: comp(),
      canManageComposition: true,
      roleSlots,
    })
    expect(status?.label).toBe('À composer')
    expect(status?.type).toBe('none')
  })

  it('guides manual-only compositions without a draw or gap-draw instruction', () => {
    const status = resolveCompositionEquipeStatus({ composition: comp(), canManageComposition: true, roleSlots, drawAllowed: false })
    expect(status?.managerGuideline).toContain('choisir un participant')
    expect(status?.managerGuideline).not.toContain('Tirer au sort')
    const fallback = resolveCompositionEquipeStatusFromEvent({ compositionLifecycle: 'gapsToFill', roleSlots, drawAllowed: false }, true)
    expect(fallback?.managerGuideline).toContain('choisir un participant')
    expect(fallback?.managerGuideline).not.toContain('tirage')
  })

  it('returns En préparation for draft with selection', () => {
    const status = resolveCompositionEquipeStatus({
      composition: comp({
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participationStatus: 'pending',
          },
        ],
      }),
      canManageComposition: true,
      roleSlots,
    })
    expect(status?.label).toBe('En préparation')
    expect(status?.type).toBe('draft')
  })

  it('returns À compléter before À vérifier when empty slot exists', () => {
    const status = resolveCompositionEquipeStatus({
      composition: comp({
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participationStatus: 'declined',
          },
        ],
      }),
      canManageComposition: true,
      roleSlots,
    })
    expect(status?.label).toBe('À compléter')
    expect(status?.type).toBe('slots_to_complete')
  })

  it('returns À vérifier when validated with declined assignee and no empty slots', () => {
    const status = resolveCompositionEquipeStatus({
      composition: comp({
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participationStatus: 'confirmed',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participationStatus: 'declined',
          },
        ],
      }),
      canManageComposition: true,
      roleSlots,
    })
    expect(status?.label).toBe('À vérifier')
    expect(status?.type).toBe('has_declined')
  })

  it('returns Confirmations en cours when validated and not all confirmed', () => {
    const status = resolveCompositionEquipeStatus({
      composition: comp({
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participationStatus: 'confirmed',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participationStatus: 'pending',
          },
        ],
      }),
      canManageComposition: true,
      roleSlots,
    })
    expect(status?.label).toBe('Confirmations en cours')
    expect(status?.type).toBe('pending_confirmation')
  })

  it('returns Équipe complète when validated and all confirmed', () => {
    const status = resolveCompositionEquipeStatus({
      composition: comp({
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participationStatus: 'confirmed',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participationStatus: 'confirmed',
          },
        ],
      }),
      canManageComposition: true,
      roleSlots,
    })
    expect(status?.label).toBe('Équipe complète')
    expect(status?.type).toBe('complete')
    expect(status?.tone).toBe('success')
  })

  it('returns null managerGuideline for members on draft', () => {
    const status = resolveCompositionEquipeStatus({
      composition: comp({
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participationStatus: 'pending',
          },
        ],
      }),
      canManageComposition: false,
      roleSlots,
    })
    expect(status?.managerGuideline).toBeNull()
    expect(status?.label).toBe('En préparation')
  })

  it('returns managerGuideline for organizers on draft', () => {
    const status = resolveCompositionEquipeStatus({
      composition: comp({
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participationStatus: 'pending',
          },
        ],
      }),
      canManageComposition: true,
      roleSlots,
    })
    expect(status?.managerGuideline).toContain('En préparation')
    expect(status?.managerGuideline).toContain('Publier')
  })

  it('omits publish CTA from draft guideline when suppressPublishCtaInGuideline', () => {
    const status = resolveCompositionEquipeStatus({
      composition: comp({
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participationStatus: 'pending',
          },
        ],
      }),
      canManageComposition: true,
      roleSlots,
      suppressPublishCtaInGuideline: true,
    })
    expect(status?.managerGuideline).toContain('En préparation')
    expect(status?.managerGuideline).not.toContain('Publier')
  })

  it('quotes exact toolbar button labels in manager guidelines', () => {
    const none = resolveCompositionEquipeStatus({
      composition: comp(),
      canManageComposition: true,
      roleSlots,
    })
    expect(none?.managerGuideline).toContain('« Tirer au sort »')
    expect(none?.managerGuideline).not.toMatch(/[🫵✨📢🔓🔧✅🧠⚠️⏳🔒🎉]/)

    const complete = resolveCompositionEquipeStatus({
      composition: comp({
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          { roleKey: 'player', slotIndex: 0, participantId: 'p-1', participationStatus: 'confirmed' },
          { roleKey: 'player', slotIndex: 1, participantId: 'p-2', participationStatus: 'confirmed' },
        ],
      }),
      canManageComposition: true,
      roleSlots,
    })
    expect(complete?.managerGuideline).toContain('« Annoncer la compo »')
    expect(complete?.managerGuideline).toContain('« Déverrouiller »')

    const pending = resolveCompositionEquipeStatus({
      composition: comp({
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          { roleKey: 'player', slotIndex: 0, participantId: 'p-1', participationStatus: 'confirmed' },
          { roleKey: 'player', slotIndex: 1, participantId: 'p-2', participationStatus: 'pending' },
        ],
      }),
      canManageComposition: true,
      roleSlots,
    })
    expect(pending?.managerGuideline).toContain('« Annoncer la compo »')
    expect(pending?.managerGuideline).toContain('revenir en édition')
    expect(pending?.managerGuideline).not.toContain('masquer')
  })
})

describe('resolveCompositionEquipeStatusFromEvent', () => {
  const roleSlots = { ...emptyRoleSlots(), player: 2 }

  it('returns null during preparing / collecte phase', () => {
    expect(
      resolveCompositionEquipeStatusFromEvent(
        { compositionLifecycle: 'preparing', roleSlots },
        true,
      ),
    ).toBeNull()
  })

  it('maps awaitingConfirmations without GET /composition', () => {
    const status = resolveCompositionEquipeStatusFromEvent(
      { compositionLifecycle: 'awaitingConfirmations', roleSlots },
      true,
    )
    expect(status?.label).toBe('Confirmations en cours')
    expect(status?.managerGuideline).toContain('Annoncer la compo')
  })

  it('maps complete lifecycle', () => {
    const status = resolveCompositionEquipeStatusFromEvent(
      { compositionLifecycle: 'complete', roleSlots },
      true,
    )
    expect(status?.label).toBe('Équipe complète')
    expect(status?.tone).toBe('success')
  })

  it('maps gapsToFill lifecycle', () => {
    const status = resolveCompositionEquipeStatusFromEvent(
      { compositionLifecycle: 'gapsToFill', roleSlots },
      true,
    )
    expect(status?.label).toBe('À compléter')
    expect(status?.tone).toBe('warning')
  })

  it('maps draftComposition lifecycle', () => {
    const status = resolveCompositionEquipeStatusFromEvent(
      { compositionLifecycle: 'draftComposition', roleSlots },
      true,
    )
    expect(status?.label).toBe('En préparation')
    expect(status?.managerGuideline).toContain('« Publier »')
  })

  it('suppresses publish CTA in draft guideline when requested', () => {
    const status = resolveCompositionEquipeStatusFromEvent(
      { compositionLifecycle: 'draftComposition', roleSlots },
      true,
      true,
    )
    expect(status?.managerGuideline).not.toContain('Publier la compo')
    expect(status?.managerGuideline).toContain('Partagez-la aux responsables')
  })

  it('returns null for unknown lifecycle', () => {
    expect(
      resolveCompositionEquipeStatusFromEvent(
        { compositionLifecycle: 'unknownFutureState', roleSlots },
        true,
      ),
    ).toBeNull()
  })

  it('returns null when no required role slots', () => {
    expect(
      resolveCompositionEquipeStatusFromEvent(
        { compositionLifecycle: 'awaitingConfirmations', roleSlots: emptyRoleSlots() },
        true,
      ),
    ).toBeNull()
  })

  it('hides manager guideline for members without manage permission', () => {
    const status = resolveCompositionEquipeStatusFromEvent(
      { compositionLifecycle: 'awaitingConfirmations', roleSlots },
      false,
    )
    expect(status?.label).toBe('Confirmations en cours')
    expect(status?.managerGuideline).toBeNull()
  })
})
