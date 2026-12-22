/**
 * V2 presets — mostly aligned with [legacy/src/services/storage.js] (V1).
 * Exception: `match.coach = 1` (V2 default) vs legacy V1 `COACH: 0` on match.
 * Historical events imported with coach:0 stay as-is until edited (story 3.22).
 */

export const ROLE_KEYS = [
  'player',
  'volunteer',
  'mc',
  'dj',
  'referee',
  'assistant_referee',
  'lighting',
  'coach',
  'stage_manager',
] as const

export type HistoricalRoleKey = (typeof ROLE_KEYS)[number]
export type RoleKey = HistoricalRoleKey | `role_${string}`

export interface GroupRoleDefinition {
  position: number
  label: string
  masculineLabel: string
  feminineLabel: string
  pluralLabel: string
  masculinePluralLabel: string
  femininePluralLabel: string
  archived: boolean
  emoji?: string | null
  wishEventId?: string | null
  scope?: 'SHOW' | 'CHOICE' | 'LEGACY_SHARED'
}

export type GroupRoleCatalog = Record<string, GroupRoleDefinition>
export type GroupRoleLabels = Omit<GroupRoleDefinition, 'position' | 'archived' | 'wishEventId' | 'scope'>

export function isCustomRoleKey(key: string): key is `role_${string}` {
  return /^role_[0-9]{10}_[a-f0-9]{32}$/.test(key)
}

export function groupRoleKeys(catalog?: GroupRoleCatalog): RoleKey[] {
  if (!catalog) return [...ROLE_KEYS]
  return Object.keys(catalog).sort((a, b) => catalog[a].position - catalog[b].position).filter((key): key is RoleKey => (ROLE_KEYS as readonly string[]).includes(key) || isCustomRoleKey(key))
}

export const EVENT_NATURES = ['SHOW', 'EVENT', 'TRAINING', 'STAGE', 'ANNOUNCEMENT'] as const
export type EventNature = (typeof EVENT_NATURES)[number]
export const EVENT_NATURE_LABELS: Record<EventNature, string> = {
  EVENT: 'Événement', ANNOUNCEMENT: 'Annonce', STAGE: 'Stage', TRAINING: 'Atelier', SHOW: 'Spectacle',
}
export const EVENT_NATURE_ICONS: Record<EventNature, string> = {
  EVENT: '📅', ANNOUNCEMENT: '📣', STAGE: '🎓', TRAINING: '🏃', SHOW: '🎭',
}

export interface GroupEventTypeDefinition {
  position: number
  label: string
  roleSlots: RoleSlots
  archived: boolean
  nature?: EventNature
  choiceCapacities?: RoleSlots | null
}
export type GroupEventTypeCatalog = Record<string, GroupEventTypeDefinition>
export type GroupEventTypeRequest = Pick<GroupEventTypeDefinition, 'label' | 'roleSlots' | 'choiceCapacities'> & { nature: EventNature; newChoices?: { label: string; capacity: number | null }[] }

export function typeNature(catalog: GroupEventTypeCatalog | undefined, key: string): EventNature {
  return catalog?.[key]?.nature ?? 'SHOW'
}

export function eventTypeChoices(catalog?: GroupEventTypeCatalog, current?: string, nature: string = 'SHOW'): string[] {
  if (!catalog) return nature === 'SHOW' ? [...TEMPLATE_DISPLAY_ORDER] : []
  return Object.keys(catalog).sort((a, b) => catalog[a].position - catalog[b].position)
    .filter(key => (typeNature(catalog, key) === nature || (nature !== 'SHOW' && nature !== 'EVENT' && key === current && typeNature(catalog, key) === 'EVENT')) && (!catalog[key].archived || key === current))
}

export type EventTypeId =
  | 'cabaret'
  | 'longform'
  | 'freeform'
  | 'match'
  | 'catch'
  | 'deplacement'
  | 'survey'
  | 'custom'

export const EVENT_TYPE_IDS: EventTypeId[] = [
  'cabaret',
  'longform',
  'freeform',
  'match',
  'catch',
  'deplacement',
  'survey',
  'custom',
]

export const TEMPLATE_DISPLAY_ORDER: EventTypeId[] = [
  'cabaret',
  'longform',
  'freeform',
  'match',
  'catch',
  'deplacement',
  'survey',
  'custom',
]

export const EVENT_TYPE_LABELS: Record<EventTypeId, string> = {
  cabaret: 'Cabaret',
  longform: 'Long Form',
  freeform: 'Free Form',
  match: 'Match',
  catch: 'Catch',
  deplacement: 'Déplacement',
  survey: 'Simple sondage',
  custom: 'Autre',
}

export const EVENT_TYPE_ICONS: Record<EventTypeId, string> = {
  match: '⚔️',
  catch: '🥊',
  cabaret: '🎪',
  longform: '⏱️',
  freeform: '🦋',
  deplacement: '🚌',
  survey: '📊',
  custom: '❓',
}

export const ROLE_LABELS: Record<RoleKey, string> = {
  player: 'Comédien·nes',
  volunteer: 'Bénévoles',
  mc: 'MC',
  dj: 'DJ',
  referee: 'Arbitre',
  assistant_referee: 'Assistant.es',
  lighting: 'Lumière',
  coach: 'Coach',
  stage_manager: 'Régisseur.euses',
}

export const ROLE_EMOJIS: Record<RoleKey, string> = {
  player: '🎭',
  volunteer: '🤝',
  mc: '🎤',
  dj: '🎧',
  referee: '🙅',
  assistant_referee: '💁',
  lighting: '🔦',
  coach: '🧢',
  stage_manager: '🎬',
}

export const ROLE_DISPLAY_ORDER: RoleKey[] = [
  'player',
  'dj',
  'mc',
  'volunteer',
  'referee',
  'assistant_referee',
  'lighting',
  'coach',
  'stage_manager',
]

/** V1 `ROLE_PRIORITY_ORDER` — draw order (Dispos « Tous », composition draw). */
export const ROLE_PRIORITY_ORDER: RoleKey[] = [
  'referee',
  'dj',
  'mc',
  'player',
  'assistant_referee',
  'coach',
  'stage_manager',
  'lighting',
  'volunteer',
]

export const DEFAULT_CREATE_EVENT_TYPE: EventTypeId = 'cabaret'

export const ROLE_TEMPLATES: Record<EventTypeId, Record<RoleKey, number>> = {
  match: {
    player: 5,
    mc: 1,
    dj: 0,
    volunteer: 5,
    referee: 1,
    assistant_referee: 2,
    lighting: 0,
    coach: 1,
    stage_manager: 0,
  },
  catch: {
    player: 9,
    mc: 1,
    dj: 1,
    volunteer: 0,
    referee: 0,
    assistant_referee: 0,
    lighting: 0,
    coach: 0,
    stage_manager: 0,
  },
  cabaret: {
    player: 5,
    mc: 1,
    dj: 1,
    volunteer: 0,
    referee: 0,
    assistant_referee: 0,
    lighting: 0,
    coach: 0,
    stage_manager: 0,
  },
  longform: {
    player: 4,
    mc: 1,
    dj: 1,
    volunteer: 0,
    referee: 0,
    assistant_referee: 0,
    lighting: 0,
    coach: 0,
    stage_manager: 0,
  },
  freeform: {
    player: 5,
    mc: 1,
    dj: 1,
    volunteer: 0,
    referee: 0,
    assistant_referee: 0,
    lighting: 0,
    coach: 0,
    stage_manager: 0,
  },
  deplacement: {
    player: 5,
    mc: 0,
    dj: 0,
    volunteer: 0,
    referee: 0,
    assistant_referee: 0,
    lighting: 0,
    coach: 0,
    stage_manager: 0,
  },
  survey: {
    player: 0,
    mc: 0,
    dj: 0,
    volunteer: 0,
    referee: 0,
    assistant_referee: 0,
    lighting: 0,
    coach: 0,
    stage_manager: 0,
  },
  custom: {
    player: 0,
    mc: 0,
    dj: 0,
    volunteer: 0,
    referee: 0,
    assistant_referee: 0,
    lighting: 0,
    coach: 0,
    stage_manager: 0,
  },
}

export type RoleSlots = Record<string, number>

export function emptyRoleSlots(): RoleSlots {
  return Object.fromEntries(ROLE_KEYS.map((k) => [k, 0]))
}

export const ROLE_COUNT_MAX = 100

export function normalizeRoleSlots(raw: RoleSlots | null | undefined): RoleSlots {
  const base = emptyRoleSlots()
  if (!raw) return base
  for (const key of [...ROLE_KEYS, ...Object.keys(raw).filter(isCustomRoleKey)]) {
    const v = raw[key]
    if (typeof v === 'number' && Number.isFinite(v)) {
      base[key] = clampRoleCount(v)
    }
  }
  return base
}

export function clampRoleCount(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(ROLE_COUNT_MAX, Math.max(0, Math.round(n)))
}

export function applyTemplate(typeId: EventTypeId): RoleSlots {
  return normalizeRoleSlots(ROLE_TEMPLATES[typeId])
}

/** Apply historical format defaults without reoffering archived or losing custom needs. */
export function applyGroupRoleTemplate(typeId: EventTypeId, existing: RoleSlots, catalog?: GroupRoleCatalog): RoleSlots {
  const preset = applyTemplate(typeId)
  for (const key of Object.keys(existing).filter(isCustomRoleKey)) preset[key] = existing[key]
  for (const key of ROLE_KEYS) {
    if (catalog?.[key]?.archived) preset[key] = Math.min(preset[key] ?? 0, existing[key] ?? 0)
  }
  return preset
}

export function roleSlotsEqual(a: RoleSlots, b: RoleSlots): boolean {
  return [...new Set([...Object.keys(a), ...Object.keys(b), ...ROLE_KEYS])].every((k) => (a[k] ?? 0) === (b[k] ?? 0))
}

export function detectTemplateFromRoles(slots: RoleSlots): EventTypeId {
  for (const typeId of EVENT_TYPE_IDS) {
    if (roleSlotsEqual(slots, ROLE_TEMPLATES[typeId])) {
      return typeId
    }
  }
  return 'custom'
}

export function rolesWithSlots(roleSlots: RoleSlots): RoleKey[] {
  return [...ROLE_PRIORITY_ORDER, ...Object.keys(roleSlots).filter(isCustomRoleKey).sort()].filter((k) => (roleSlots[k] ?? 0) > 0)
}

export function rolesRequiredForEvent(roleSlots: RoleSlots): RoleKey[] {
  return rolesWithSlots(roleSlots)
}

export function totalSlots(roleSlots: RoleSlots): number {
  return Object.values(roleSlots).reduce((a, b) => a + b, 0)
}

export function isDeplacementType(typeId: string): boolean {
  return typeId === 'deplacement'
}

/** ADR 0013 — category `deplacements` or legacy deplacement format (story 3.6 / 17.10). */
export function isDeplacementEvent(
  templateType: string,
  category?: string | null,
): boolean {
  return category === 'deplacements' || templateType === 'deplacement'
}

export function jeuSubColumn(
  templateType: string,
): 'match' | 'cabaret' | 'longform' | 'autre' | null {
  if (templateType === 'deplacement') return null
  if (templateType === 'match') return 'match'
  if (templateType === 'cabaret') return 'cabaret'
  if (templateType === 'longform') return 'longform'
  if (['freeform', 'catch', 'custom', 'survey'].includes(templateType)) return 'autre'
  return 'autre'
}

export function getEventTypeIcon(typeId: string): string {
  if (typeId in EVENT_TYPE_ICONS) {
    return EVENT_TYPE_ICONS[typeId as EventTypeId]
  }
  return EVENT_TYPE_ICONS.custom
}

export function getEventTypeLabel(typeId: string, catalog?: GroupEventTypeCatalog): string {
  if (catalog?.[typeId]) return catalog[typeId].label
  if (typeId in EVENT_TYPE_LABELS) {
    return EVENT_TYPE_LABELS[typeId as EventTypeId]
  }
  return EVENT_TYPE_LABELS.custom
}

/** Visual identity of an activity; independent of role templates and participation mode. */
export const ACTIVITY_PRESENTATION = {
  EVENT: { icon: EVENT_NATURE_ICONS.EVENT, label: EVENT_NATURE_LABELS.EVENT },
  ANNOUNCEMENT: { icon: EVENT_NATURE_ICONS.ANNOUNCEMENT, label: EVENT_NATURE_LABELS.ANNOUNCEMENT },
  STAGE: { icon: EVENT_NATURE_ICONS.STAGE, label: EVENT_NATURE_LABELS.STAGE },
  TRAINING: { icon: EVENT_NATURE_ICONS.TRAINING, label: EVENT_NATURE_LABELS.TRAINING },
} as const

export function activityPresentation(nature: string | null | undefined): { icon: string; label: string } | null {
  if (nature && Object.hasOwn(ACTIVITY_PRESENTATION, nature)) {
    return ACTIVITY_PRESENTATION[nature as keyof typeof ACTIVITY_PRESENTATION]
  }
  return null
}
