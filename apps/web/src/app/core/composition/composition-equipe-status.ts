import type { CompositionLifecycle } from './composition-lifecycle'
import type { CompositionResponse } from './composition-api.service'
import { quotedEquipeActionLabel } from './composition-equipe-actions'
import { normalizeRoleSlots, ROLE_DISPLAY_ORDER, isCustomRoleKey } from '../events/event-types'

export type CompositionEquipeStatusType =
  | 'none'
  | 'complete'
  | 'slots_to_complete'
  | 'has_declined'
  | 'pending_confirmation'
  | 'draft'

export type CompositionEquipeStatusTone = 'neutral' | 'success' | 'warning' | 'info'

export interface CompositionEquipeStatus {
  type: CompositionEquipeStatusType
  label: string
  tone: CompositionEquipeStatusTone
  /** Organizer guideline for Équipe tab (above slots); null for members. */
  managerGuideline: string | null
}

export interface CompositionEquipeStatusInput {
  composition: CompositionResponse | null
  canManageComposition: boolean
  roleSlots: Record<string, number>
  drawAllowed?: boolean
  manualSelection?: boolean
  /** When true, draft guideline omits publish CTA (shown in actions lead instead). */
  suppressPublishCtaInGuideline?: boolean
}

interface SlotView {
  participantId: string | null | undefined
  participationStatus: 'pending' | 'confirmed' | 'declined'
}

function requiredSlotKeys(roleSlots: Record<string, number>): Array<{ roleKey: string; slotIndex: number }> {
  const keys: Array<{ roleKey: string; slotIndex: number }> = []
  for (const roleKey of [...ROLE_DISPLAY_ORDER, ...Object.keys(roleSlots).filter(isCustomRoleKey).sort()]) {
    const count = roleSlots[roleKey] ?? 0
    for (let slotIndex = 0; slotIndex < count; slotIndex++) {
      keys.push({ roleKey, slotIndex })
    }
  }
  return keys
}

function slotAt(
  slots: CompositionResponse['slots'],
  roleKey: string,
  slotIndex: number,
): SlotView | null {
  const slot = slots.find((s) => s.roleKey === roleKey && s.slotIndex === slotIndex)
  if (!slot) {
    return null
  }
  return {
    participantId: slot.participantId,
    participationStatus: slot.participationStatus,
  }
}

function withGuideline(
  status: Omit<CompositionEquipeStatus, 'managerGuideline'>,
  guideline: string,
  canManageComposition: boolean,
): CompositionEquipeStatus {
  return {
    ...status,
    managerGuideline: canManageComposition ? guideline : null,
  }
}

/**
 * Event DTO fallback for status chrome on Infos (PERF-03) — no GET /composition.
 * Uses server `compositionLifecycle` only; omits slot-level states (À composer, À vérifier).
 */
export function resolveCompositionEquipeStatusFromEvent(
  event: { compositionLifecycle?: string; roleSlots?: Record<string, number>; drawAllowed?: boolean },
  canManageComposition: boolean,
  suppressPublishCtaInGuideline = false,
): CompositionEquipeStatus | null {
  const roleSlots = normalizeRoleSlots(event.roleSlots ?? {})
  if (requiredSlotKeys(roleSlots).length === 0) {
    return null
  }
  const lifecycle = event.compositionLifecycle as CompositionLifecycle | undefined
  if (!lifecycle || lifecycle === 'preparing') {
    return null
  }

  switch (lifecycle) {
    case 'complete':
      return withGuideline(
        { type: 'complete', label: 'Équipe complète', tone: 'success' },
        `Équipe complète : Utilisez ${quotedEquipeActionLabel('announce')} pour la diffusion, ou ${quotedEquipeActionLabel('unlock')} pour modifier la composition.`,
        canManageComposition,
      )
    case 'gapsToFill':
      return withGuideline(
        { type: 'slots_to_complete', label: 'À compléter', tone: 'warning' },
        event.drawAllowed === false ? 'À compléter : Cliquez dans un emplacement vide pour choisir un participant.' : `À compléter : La composition est validée mais certains emplacements sont vides. Cliquez dans un emplacement vide ou utilisez ${quotedEquipeActionLabel('fill')} pour un tirage sur les créneaux restants.`,
        canManageComposition,
      )
    case 'awaitingConfirmations':
      return withGuideline(
        { type: 'pending_confirmation', label: 'Confirmations en cours', tone: 'info' },
        `Confirmations en cours : Utilisez ${quotedEquipeActionLabel('announce')} pour informer les participants et recueillir leurs confirmations. La composition est visible par tous. ${quotedEquipeActionLabel('unlock')} permet de revenir en édition.`,
        canManageComposition,
      )
    case 'draftComposition': {
      const draftGuideline = suppressPublishCtaInGuideline
        ? `En préparation : Seuls les organisateur·ices et administrateur·ices voient cette composition. Partagez-la aux responsables si vous le désirez.`
        : `En préparation : Seuls les organisateur·ices et administrateur·ices voient cette composition. Partagez-la via ${quotedEquipeActionLabel('share')} si besoin, puis ${quotedEquipeActionLabel('publish')} pour la valider et l’annoncer.`
      return withGuideline(
        { type: 'draft', label: 'En préparation', tone: 'info' },
        draftGuideline,
        canManageComposition,
      )
    }
    default:
      return null
  }
}

/** Six-state Équipe badge — first match wins (composition-status-messages.md). */
export function resolveCompositionEquipeStatus(
  input: CompositionEquipeStatusInput,
): CompositionEquipeStatus | null {
  const { composition, canManageComposition, roleSlots, suppressPublishCtaInGuideline, drawAllowed = true } = input
  const required = input.manualSelection
    ? (composition?.slots ?? []).filter((slot) => slot.participantId != null)
    : requiredSlotKeys(roleSlots)
  if (required.length === 0) {
    return null
  }

  const slots = composition?.slots ?? []
  const hasSelection = slots.some((s) => s.participantId != null)
  const isValidated = composition?.validatedAt != null

  const filledRequired = required.filter((req) => {
    const slot = slotAt(slots, req.roleKey, req.slotIndex)
    return slot?.participantId != null
  })
  const hasEmptySlots = filledRequired.length < required.length
  /** Legacy rows: declined status with assignee still present (pre-6.7). Post-decline frees slot → `À compléter`. */
  const hasDeclinedInSlots = required.some((req) => {
    const slot = slotAt(slots, req.roleKey, req.slotIndex)
    return slot?.participantId != null && slot.participationStatus === 'declined'
  })
  const allFilledConfirmed =
    isValidated &&
    !hasEmptySlots &&
    !hasDeclinedInSlots &&
    required.every((req) => {
      const slot = slotAt(slots, req.roleKey, req.slotIndex)
      return slot?.participantId != null && slot.participationStatus === 'confirmed'
    })

  if (!hasSelection) {
    return withGuideline(
      {
        type: 'none',
        label: 'À composer',
        tone: 'neutral',
      },
      drawAllowed ? `À composer : Cliquez dans un emplacement pour choisir un participant, ou utilisez ${quotedEquipeActionLabel('draw')} pour une proposition automatique.` : 'À composer : Cliquez dans un emplacement pour choisir un participant.',
      canManageComposition,
    )
  }

  if (isValidated && allFilledConfirmed) {
    return withGuideline(
      {
        type: 'complete',
        label: 'Équipe complète',
        tone: 'success',
      },
      `Équipe complète : Utilisez ${quotedEquipeActionLabel('announce')} pour la diffusion, ou ${quotedEquipeActionLabel('unlock')} pour modifier la composition.`,
      canManageComposition,
    )
  }

  if (isValidated && hasEmptySlots) {
    return withGuideline(
      {
        type: 'slots_to_complete',
        label: 'À compléter',
        tone: 'warning',
      },
      drawAllowed ? `À compléter : La composition est validée mais certains emplacements sont vides. Cliquez dans un emplacement vide ou utilisez ${quotedEquipeActionLabel('fill')} pour un tirage sur les créneaux restants.` : 'À compléter : Cliquez dans un emplacement vide pour choisir un participant.',
      canManageComposition,
    )
  }

  if (isValidated && hasDeclinedInSlots) {
    return withGuideline(
      {
        type: 'has_declined',
        label: 'À vérifier',
        tone: 'warning',
      },
      'À vérifier : Des retraits sont enregistrés. Vérifiez les disponibilités et ajustez la composition si besoin.',
      canManageComposition,
    )
  }

  if (isValidated) {
    return withGuideline(
      {
        type: 'pending_confirmation',
        label: 'Confirmations en cours',
        tone: 'info',
      },
      `Confirmations en cours : Utilisez ${quotedEquipeActionLabel('announce')} pour informer les participants et recueillir leurs confirmations. La composition est visible par tous. ${quotedEquipeActionLabel('unlock')} permet de revenir en édition.`,
      canManageComposition,
    )
  }

  const draftGuideline = suppressPublishCtaInGuideline
    ? `En préparation : Seuls les organisateur·ices et administrateur·ices voient cette composition. Partagez-la aux responsables si vous le désirez.`
    : `En préparation : Seuls les organisateur·ices et administrateur·ices voient cette composition. Partagez-la via ${quotedEquipeActionLabel('share')} si besoin, puis ${quotedEquipeActionLabel('publish')} pour la valider et l’annoncer.`

  return withGuideline(
    {
      type: 'draft',
      label: 'En préparation',
      tone: 'info',
    },
    draftGuideline,
    canManageComposition,
  )
}
