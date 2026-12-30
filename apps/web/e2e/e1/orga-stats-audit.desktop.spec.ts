import { expect, test } from '@playwright/test'

import { expectAuditJournalReady, openSeasonStats } from '../helpers/e1.ui'
import { saisonAdminAuditPath, troupeAdminAuditPath, troupeHubPath } from '../helpers/e1-routes'
import { prepareE1Run, resolveE1Context } from '../helpers/e1-staging'
import {
  gotoTroupeHub,
} from '../helpers/troupe-hub.ui'

test.describe('E1 — orga stats saison & audit (desktop)', () => {
  test.beforeEach(async ({ page, request }) => {
    await prepareE1Run(page, request)
  })

  test('E1-ORG-010 — vue Statistiques saison', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    const table = await openSeasonStats(page, fx)
    await expect(table.locator('tbody tr').first()).toBeVisible({
      timeout: 30_000,
    })
  })

  test('E1-ORG-011 — journal audit saison', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    await page.goto(saisonAdminAuditPath(fx.troupeSlug, fx.seasonSlug), { waitUntil: 'domcontentloaded' })
    await expectAuditJournalReady(page)
    await expect(page.locator('.admin-audit__filters')).toBeVisible()
    await expect(page.locator('.audit-journal-list__entry, .audit-journal-list__message').first()).toBeVisible()
    await expect(page.locator('.audit-journal-list__message--error')).toHaveCount(0)
  })

  test('E1-ORG-012 — journal audit troupe', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    await page.goto(troupeHubPath(fx.troupeSlug))
    await page.locator('app-troupe-tabs').getByRole('link', { name: 'Journal' }).click()
    await expect(page).toHaveURL(new RegExp(troupeAdminAuditPath(fx.troupeSlug).replace(/\//g, '\\/')), {
      timeout: 30_000,
    })
    await expectAuditJournalReady(page)
  })

  test('E1-ORG-014 — hub troupe : onglets visibles en viewport <= 839px', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    await page.setViewportSize({ width: 839, height: 900 })
    await gotoTroupeHub(page, fx.troupeSlug)
    await expect(page.locator('app-troupe-tabs a')).toHaveCount(5)
    await page.locator('app-troupe-tabs').getByRole('link', { name: 'Membres' }).click()
    await expect(page.getByRole('link', { name: 'Gérer les membres' })).toBeVisible()
  })
})
