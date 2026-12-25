import {
  effectiveDispos,
  formatStatExportValue,
  genderStatisticsEventCell,
  statPercent,
  satisfaction,
  statTooltip,
} from './season-statistics.utils'

describe('season-statistics.utils', () => {
  it('distinguishes no availability, zero selections and both satisfaction thresholds', () => {
    expect(satisfaction({ selections: 0, dispos: 1, declines: 1 }).rate).toBeNull()
    for (const [selections, label] of [[0, 'Faible'], [2, 'Faible'], [3, 'Moyen'], [5, 'Moyen'], [6, 'Bon']] as const) {
      expect(satisfaction({ selections, dispos: 11, declines: 1 }).label).toBe(label)
    }
  })

  it('computes effective dispos after declines', () => {
    expect(effectiveDispos(7, 2)).toBe(5)
  })

  it('caps stat percent at 100', () => {
    expect(statPercent(3, 2, 0)).toBe(100)
    expect(statPercent(2, 7, 0)).toBe(29)
  })

  it('formats export value like V1', () => {
    expect(formatStatExportValue(2, 7, 0)).toBe('2/7 (29%)')
    expect(formatStatExportValue(0, 0, 0)).toBe('')
  })

  it('builds tooltip with declines', () => {
    expect(statTooltip(1, 4, 2)).toContain('retrait')
  })

  it('genres stats event cell tooltip for female player', () => {
    const cell = genderStatisticsEventCell(
      {
        status: 'selected',
        label: 'Comédien·ne',
        roleKey: 'player',
        tooltip: 'Comédien·ne',
      },
      'female',
    )
    expect(cell.label).toBe('Comédienne')
    expect(cell.tooltip).toBe('Comédienne')
  })
})
