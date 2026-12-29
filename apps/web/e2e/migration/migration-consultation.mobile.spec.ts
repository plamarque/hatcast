import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

import { MIGRATION_MALICE_GOLDEN } from '../fixtures/migration-malice.constants'

import { assertMobileViewport } from '../helpers/e1-layout'
import { saisonEventPath, saisonWorkspacePath } from '../helpers/e1-routes'
import { expectActiviteJournalReady, prepareE2ePage } from '../helpers/e1.ui'
import { isStagingE2e } from '../helpers/e1-staging'
import {
  discoverMigrationMaliceContext,
  requiredMigrationMemberSlug,
} from '../helpers/migration-malice'
import {
  expectMemberMigrationStats,
  expectSeasonAgendaLoaded,
  gotoMigrationRoute,
} from '../helpers/migration-malice.ui'

const describeMigration = isStagingE2e() ? test.describe : test.describe.skip

describeMigration('MIG E2E — consultation Malice (mobile, staging)', () => {
  test.beforeEach(async ({ page }) => {
    await prepareE2ePage(page)
    await page.route('**/v1/advent/entry', route => route.fulfill({ status: 404 }))
  })

  test('MIG-E2E-001 — agenda saison + déplacement consultable', async ({ page, request }) => {
    const memberSlug = requiredMigrationMemberSlug()
    const fx = await discoverMigrationMaliceContext(request, memberSlug)
    await assertMobileViewport(page)

    await gotoMigrationRoute(page, `${saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug)}?view=agenda`)
    await expectSeasonAgendaLoaded(page)

    await gotoMigrationRoute(
      page,
      saisonEventPath(fx.troupeSlug, fx.seasonSlug, fx.deplacementEventSlug),
    )
    await expect(page.locator('app-event-detail')).toBeVisible({ timeout: 45_000 })
    await expect(page.locator('app-event-detail').getByRole('heading', { level: 1 })).toContainText(fx.deplacementEventTitle, {
      timeout: 15_000,
    })
  })

  test('MIG-E2E-002 — historique + onglet Activité sans erreur', async ({ page, request }) => {
    const memberSlug = requiredMigrationMemberSlug()
    const fx = await discoverMigrationMaliceContext(request, memberSlug)
    await assertMobileViewport(page)

    await gotoMigrationRoute(page, `${saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug)}?view=history`)
    await expect(page.locator('app-user-agenda')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.agenda-card').first()).toBeVisible({ timeout: 30_000 })

    await gotoMigrationRoute(page, saisonEventPath(fx.troupeSlug, fx.seasonSlug, fx.archivedEventSlug, { tab: 'activite' }))
    await expect(page.locator('app-event-activite-tab')).toBeVisible({ timeout: 30_000 })
    await expectActiviteJournalReady(page)
    const entries = page.locator('.audit-journal-list__entry')
    const empty = page.locator('.audit-journal-list__message')
    await expect(entries.first().or(empty)).toBeVisible({ timeout: 30_000 })
  })

  test('MIG-E2E-003 — Mes Stats KPIs (golden Patrice)', async ({ page, request, browser, baseURL }) => {
    const fx = await discoverMigrationMaliceContext(request, requiredMigrationMemberSlug())
    const admin = await browser.newContext({ baseURL, storageState: 'e2e/.auth/admin.json' })
    let goldenSlug: string
    try {
      const golden = JSON.parse(await readFile('../../scripts/v2/fixtures/malice-migration-golden.json', 'utf8')) as { memberStats: { normalizedEmail: string } }
      const response = await admin.request.get(`/v1/troupes/${fx.troupeId}/members?page=0&size=100`)
      expect(response.ok()).toBeTruthy()
      const members = await response.json() as { content: { email?: string; userSlug?: string }[] }
      const matches = members.content.filter(member => member.email?.toLowerCase() === golden.memberStats.normalizedEmail.toLowerCase())
      expect(matches).toHaveLength(1)
      expect(matches[0].userSlug).toBeTruthy()
      goldenSlug = matches[0].userSlug!
    } finally {
      await admin.close()
    }
    await assertMobileViewport(page)
    const query = new URLSearchParams({ troupeId: fx.troupeId, seasonId: fx.seasonId })
    await gotoMigrationRoute(page, `/membre/${encodeURIComponent(goldenSlug)}?${query}`)
    await expect(page.locator('h1.member-glance-page__title')).toBeVisible({ timeout: 45_000 })
    await expectMemberMigrationStats(page)
    const response = await page.request.get(`/v1/members/${encodeURIComponent(goldenSlug)}/season-glance?${query}`)
    expect(response.ok()).toBeTruthy()
    const result = await response.json() as { stats?: Record<string, { count: number }> }
    const expected = MIGRATION_MALICE_GOLDEN.memberStats
    expect(result.stats?.['availabilities']?.count).toBe(expected.availabilities)
    expect(result.stats?.['selections']?.count).toBe(expected.selections)
    expect(result.stats?.['declines']?.count).toBe(expected.declines)
  })
})
