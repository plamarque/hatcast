import { buildStatisticsCsv } from './season-statistics-export'
import type { SeasonStatisticsResponse } from '../../core/seasons/season-statistics-api.service'

describe('season-statistics-export', () => {
  it('exports the same general role counts and distinct event totals supplied for the table', () => {
    const key = 'role_0000000009_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const data: SeasonStatisticsResponse = {
      participants: [{ id: 'p1', displayName: 'Alice' }], monthKeys: [], events: [],
      roleCatalog: { [key]: { position: 9, archived: true, label: 'Photo', pluralLabel: 'Photo', masculineLabel: 'Photo', feminineLabel: 'Photo', masculinePluralLabel: 'Photo', femininePluralLabel: 'Photo' } },
      rows: [{ participantId: 'p1', displayName: 'Alice', annual: {}, monthSummary: {}, byMonth: {}, eventCells: {}, eventCellDetails: {},
        roleCounts: { [key]: { selections: 1, dispos: 3, declines: 1 } }, activityTotal: { selections: 2, dispos: 4, declines: 1 } }],
    }
    const csv = buildStatisticsCsv(data, { showJeuDetails: false, showDecorumDetails: false, showBenevoleDetails: false, expandedMonths: new Set() })
    expect(csv).toContain('Rôle : Photo,Total des activités')
    expect(csv).toContain('1/3 (50%),2 sélections · 4 dispos · 1 retrait')
    data.roleCatalog![key].label = '=HYPERLINK("x")'
    data.rows[0].displayName = '=1+1'
    data.events = [{ id:'e1', title:'=Event', slug:'e1', startsAt:'2026-03-15T19:00:00Z', templateType:'custom', category:null, monthKey:'2026-03' }]
    data.rows[0].eventCells = { e1: '=Role' }
    const safeCsv = buildStatisticsCsv(data, { showJeuDetails: false, showDecorumDetails: false, showBenevoleDetails: false, expandedMonths: new Set() })
    expect(safeCsv).toContain("'=1+1")
    expect(safeCsv).toContain("'=Event")
    expect(safeCsv).toContain("'=Role")
    expect(safeCsv).toContain('Rôle : =HYPERLINK')
    expect(safeCsv).toContain('1/3 (50%),2 sélections · 4 dispos · 1 retrait')
  })
  it('includes per-event availability cells like V1 exportToExcel', () => {
    const data: SeasonStatisticsResponse = {
      participants: [{ id: 'p1', displayName: 'Alice' }],
      monthKeys: ['2026-03'],
      events: [
        {
          id: 'e1',
          title: 'Match mars',
          slug: 'match-mars',
          startsAt: '2026-03-10T19:00:00Z',
          templateType: 'match',
          category: null,
          monthKey: '2026-03',
        },
      ],
      rows: [
        {
          participantId: 'p1',
          displayName: 'Alice',
          annual: { totalJeu: { selections: 1, dispos: 2, declines: 0 } },
          monthSummary: { '2026-03': { selections: 1, dispos: 1, declines: 0 } },
          byMonth: {},
          eventCells: { e1: 'Dispo (J, MC)' },
          eventCellDetails: {},
        },
      ],
    }

    const csv = buildStatisticsCsv(
      data,
      {
        showJeuDetails: false,
        showDecorumDetails: false,
        showBenevoleDetails: false,
        expandedMonths: new Set(),
      },
      { groupsLabel: 'Toutes' },
    )

    expect(csv).toContain('Catégories: Toutes')
    expect(csv).toContain('Match mars')
    expect(csv).toContain('Dispo (J, MC)')
    expect(csv).toContain('1/2 (50%)')
  })
})
