import { effectiveMemberGender, type MemberGender } from '../../core/account/member-gender'
import type {
  StatCounts,
  StatisticsEventCell,
} from '../../core/seasons/season-statistics-api.service'
import { getRoleLabel, type RoleKey } from '../../shared/event-roles/event-roles'

export type { StatCounts }

export function formatActivityTotal(counts: StatCounts | undefined): string {
  if (!counts) return '—'
  return `${counts.selections} sélection${counts.selections === 1 ? '' : 's'} · ${counts.dispos} dispo${counts.dispos === 1 ? '' : 's'} · ${counts.declines} retrait${counts.declines === 1 ? '' : 's'}`
}

/** Re-export V1 sel/dispo formulas for tests and CSV (story 3.6). */
export function effectiveDispos(dispos: number, declines: number): number {
  return Math.max(0, dispos - declines)
}

export function statPercent(
  selections: number,
  dispos: number,
  declines: number,
): number | null {
  const effective = effectiveDispos(dispos, declines)
  if (effective <= 0 && selections <= 0) {
    return null
  }
  const denominator = Math.max(effective, selections)
  if (denominator <= 0) {
    return null
  }
  return Math.min(100, Math.round((selections / denominator) * 100))
}

export function statTooltip(
  selections: number,
  dispos: number,
  declines: number,
): string {
  if (dispos === 0) {
    return 'Aucune dispo dans cette catégorie'
  }
  if (declines === 0) {
    return `${selections} sélection${selections !== 1 ? 's' : ''} sur ${dispos} dispo${dispos !== 1 ? 's' : ''}`
  }
  return `${selections} sélection${selections !== 1 ? 's' : ''} sur ${dispos} dispos (dont ${declines} retrait${declines !== 1 ? 's' : ''})`
}

export function formatStatExportValue(
  selections: number,
  dispos: number,
  declines: number,
): string {
  if (selections === 0 && dispos === 0) {
    return ''
  }
  const pct = statPercent(selections, dispos, declines)
  if (dispos > 0) {
    return pct !== null ? `${selections}/${dispos} (${pct}%)` : `${selections}/${dispos}`
  }
  return selections > 0 ? String(selections) : ''
}

export function formatStatCell(counts: StatCounts | undefined): {
  ratio: string
  percent: string | null
  tooltip: string
  empty: boolean
} {
  if (!counts) {
    return { ratio: '—', percent: null, tooltip: 'Aucune dispo dans cette catégorie', empty: true }
  }
  const { selections, dispos, declines } = counts
  const denominator = Math.max(effectiveDispos(dispos, declines), selections)
  if (denominator <= 0 && selections <= 0) {
    return { ratio: '—', percent: null, tooltip: statTooltip(0, 0, 0), empty: true }
  }
  const pct = statPercent(selections, dispos, declines)
  return {
    ratio: `${selections}/${denominator}`,
    percent: pct !== null ? `(${pct}%)` : null,
    tooltip: statTooltip(selections, dispos, declines),
    empty: false,
  }
}

/** Applies participant gender to role label/tooltip on stats event cells. */
export function genderStatisticsEventCell(
  cell: StatisticsEventCell,
  gender?: MemberGender | null,
  catalog?: import('../../core/events/event-types').GroupRoleCatalog,
): StatisticsEventCell {
  const roleKey = cell.roleKey as RoleKey | null | undefined
  if (!roleKey) {
    return cell
  }
  const roleLabel = getRoleLabel(roleKey, effectiveMemberGender(gender), false, catalog)
  switch (cell.status) {
    case 'pending':
      return {
        ...cell,
        label: roleLabel,
        tooltip: `${roleLabel} — En attente de confirmation`,
      }
    case 'selected':
      return { ...cell, label: roleLabel, tooltip: roleLabel }
    case 'declined':
      if (cell.label.startsWith('Retrait (')) {
        return { ...cell, tooltip: `${roleLabel} — Retrait` }
      }
      return {
        ...cell,
        label: roleLabel,
        tooltip: `${roleLabel} — Retrait`,
      }
    default:
      return cell
  }
}

export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m) {
    return monthKey
  }
  const date = new Date(y, m - 1, 1)
  return date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
}

export function satisfaction(counts: StatCounts) {
  const rate = statPercent(counts.selections, counts.dispos, counts.declines)
  if (rate === null) return { rate, label: 'Sans dispo', tone: 'neutral' }
  if (rate < 30) return { rate, label: 'Faible', tone: 'low' }
  if (rate < 60) return { rate, label: 'Moyen', tone: 'medium' }
  return { rate, label: 'Bon', tone: 'good' }
}
