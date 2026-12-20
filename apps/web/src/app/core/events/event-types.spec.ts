import { eventTypeChoices, getEventTypeLabel } from './event-types'
import { describe, expect, it } from 'vitest'

import {
  applyTemplate,
  detectTemplateFromRoles,
  jeuSubColumn,
  normalizeRoleSlots,
  rolesRequiredForEvent,
  ROLE_TEMPLATES,
} from './event-types'

describe('event-types', () => {
  it('round-trips custom counts in stable order after historical roles', () => {
    const first = 'role_0000000009_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const second = 'role_0000000010_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    const normalized = normalizeRoleSlots({ [second]: 2, mc: 1, [first]: 1 })
    expect(normalized[first]).toBe(1)
    expect(normalized[second]).toBe(2)
    expect(rolesRequiredForEvent(normalized)).toEqual(['mc', first, second])
    expect(detectTemplateFromRoles({ ...ROLE_TEMPLATES.cabaret, [first]: 1 })).toBe('custom')
  })
  it('applyTemplate returns match defaults including coach', () => {
    const slots = applyTemplate('match')
    expect(slots['coach']).toBe(1)
    expect(slots['player']).toBe(5)
    expect(slots['referee']).toBe(1)
  })

  it('applyTemplate returns cabaret defaults', () => {
    const slots = applyTemplate('cabaret')
    expect(slots['player']).toBe(5)
    expect(slots['mc']).toBe(1)
    expect(slots['dj']).toBe(1)
    expect(slots['referee']).toBe(0)
  })

  it('detectTemplateFromRoles recognizes match', () => {
    expect(detectTemplateFromRoles(ROLE_TEMPLATES.match)).toBe('match')
  })

  it('detectTemplateFromRoles falls back to custom', () => {
    const custom = { ...ROLE_TEMPLATES.cabaret, player: 6 }
    expect(detectTemplateFromRoles(custom)).toBe('custom')
  })

  it('rolesRequiredForEvent lists roles with count > 0 in draw order', () => {
    expect(rolesRequiredForEvent(ROLE_TEMPLATES.deplacement)).toEqual(['player'])
    expect(rolesRequiredForEvent(ROLE_TEMPLATES.match)).toEqual([
      'referee',
      'mc',
      'player',
      'assistant_referee',
      'coach',
      'volunteer',
    ])
  })

  it('jeuSubColumn maps types for historique categories', () => {
    expect(jeuSubColumn('match')).toBe('match')
    expect(jeuSubColumn('cabaret')).toBe('cabaret')
    expect(jeuSubColumn('deplacement')).toBeNull()
    expect(jeuSubColumn('catch')).toBe('autre')
  })

  it('normalizeRoleSlots fills missing keys with zero', () => {
    const n = normalizeRoleSlots({ player: 3 })
    expect(n['player']).toBe(3)
    expect(n['mc']).toBe(0)
  })
})

describe('group event type choices', () => {
  const catalog = {
    abc: { label: 'Hockey', position: 1, archived: false, roleSlots: { player: 6 } },
    def: { label: 'Ancien type', position: 0, archived: true, roleSlots: {} },
  }

  it('resolves group names and keeps archived choices only on their existing event', () => {
    expect(eventTypeChoices(catalog)).toEqual(['abc'])
    expect(eventTypeChoices(catalog, 'def')).toEqual(['def', 'abc'])
    expect(getEventTypeLabel('abc', catalog)).toBe('Hockey')
  })
})
