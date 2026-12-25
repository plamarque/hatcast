import { expect, test } from '@playwright/test'

import { assertMobileViewport, assertNoHorizontalOverflow } from '../helpers/e1-layout'
import {
  anyMemberProfileUrlPattern,
  saisonEventPath,
  seasonWorkspaceUrlPattern,
} from '../helpers/e1-routes'
import { prepareE1Run, resolveE1Context } from '../helpers/e1-staging'
import {
  clickTroupeHubSeasonChartBlock,
  countPastStatisticsEvents,
  expectTroupeHubDashboardSections,
  expectTroupeHubLegacyChromeAbsent,
  expectTroupeHubMetricTiles,
  expectTroupeHubPersonnesStrip,
  expectTroupeHubSeasonChartStatusBlocks,
  expectTroupeHubSeasonChartMobileGeometry,
  expectTroupeHubSeasonChartVisible,
  fetchSeasonStatisticsEvents,
  gotoTroupeHub,
  newestPastStatisticsEvent,
  openTroupeHubSeasonStatsFromChart,
  openTroupeHubTeaserWorkspace,
  selectTroupeHubSeason,
} from '../helpers/troupe-hub.ui'

/** Story 17.42 — hub dashboard collectif (complète E1-MEM-040 nav shell). */
test.describe('E1 — membre hub Ma troupe dashboard (mobile)', () => {
  test.beforeEach(async ({ page, request }) => {
    await prepareE1Run(page, request)
  })

  test('E1-MEM-043 — dashboard saison : tuiles Spectacles · Compos · Personnes', async ({
    page,
    request,
  }) => {
    const fx = await resolveE1Context(request)
    await assertMobileViewport(page)

    await gotoTroupeHub(page, fx.troupeSlug)
    await selectTroupeHubSeason(page, request, fx.seasonId)
    await expectTroupeHubDashboardSections(page)
    await expectTroupeHubMetricTiles(page)
    await expectTroupeHubLegacyChromeAbsent(page)
    await assertNoHorizontalOverflow(page)
  })

  test('E1-MEM-044 — section Personnes : avatars ou overflow +N', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    await assertMobileViewport(page)

    await gotoTroupeHub(page, fx.troupeSlug)
    await selectTroupeHubSeason(page, request, fx.seasonId)
    await expectTroupeHubDashboardSections(page)
    await expectTroupeHubPersonnesStrip(page)

    const personnesSection = page.locator('.troupe-hub__section').filter({
      has: page.getByRole('heading', { name: 'Personnes', exact: true }),
    })
    const enabledAvatar = personnesSection.locator('.troupe-hub__avatar-btn:not([disabled])').first()
    const overflow = personnesSection.locator('.troupe-hub__avatar-overflow').first()
    if ((await enabledAvatar.count()) > 0) {
      await enabledAvatar.click()
      await expect(page).toHaveURL(anyMemberProfileUrlPattern(), { timeout: 30_000 })
      return
    }
    if ((await overflow.count()) > 0) {
      await overflow.click()
      await expect(page).toHaveURL(seasonWorkspaceUrlPattern(fx.troupeSlug, fx.seasonSlug), {
        timeout: 30_000,
      })
    }
  })

  test('E1-MEM-045 — navigation saison visible avec ou sans prochains spectacles', async ({
    page,
    request,
  }) => {
    const fx = await resolveE1Context(request)
    await assertMobileViewport(page)

    await gotoTroupeHub(page, fx.troupeSlug)
    await selectTroupeHubSeason(page, request, fx.seasonId)
    await expectTroupeHubDashboardSections(page)

    const teaserSection = page.locator('.troupe-hub__section').filter({
      has: page.getByRole('heading', { name: 'Prochains événements', exact: true }),
    })
    const emptyTeaser = teaserSection.getByText('Aucun événement à venir cette saison.')
    if ((await emptyTeaser.count()) === 0) {
      const cardCount = await teaserSection.locator('.agenda-card').count()
      expect(cardCount).toBeGreaterThan(0)
      expect(cardCount).toBeLessThanOrEqual(3)
    }

    await openTroupeHubTeaserWorkspace(page, fx.troupeSlug, fx.seasonSlug)
    await assertNoHorizontalOverflow(page)
  })

  test('E1-MEM-046 — mini-chart saison sous les tuiles métriques', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    const statsEvents = await fetchSeasonStatisticsEvents(request, fx.seasonId)
    await assertMobileViewport(page)
    await gotoTroupeHub(page, fx.troupeSlug)
    await selectTroupeHubSeason(page, request, fx.seasonId)
    await expectTroupeHubDashboardSections(page)
    await expectTroupeHubMetricTiles(page)
    if (countPastStatisticsEvents(statsEvents) < 3) {
      await expect(page.locator('.troupe-hub__season-chart')).toHaveCount(0)
      return
    }
    await expectTroupeHubSeasonChartVisible(page)
    await expectTroupeHubSeasonChartStatusBlocks(page)
    await expectTroupeHubSeasonChartMobileGeometry(page, fx.troupeSlug, fx.seasonSlug)
    await assertNoHorizontalOverflow(page)
  })

  test('E1-MEM-047 — Statistiques → grille stats saison sans condition de mini-chart', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    await assertMobileViewport(page)
    await gotoTroupeHub(page, fx.troupeSlug)
    await selectTroupeHubSeason(page, request, fx.seasonId)
    await expectTroupeHubDashboardSections(page)
    await openTroupeHubSeasonStatsFromChart(page, fx.troupeSlug, fx.seasonSlug)
    const grid = page.locator('.mobile-table .grid')
    if (await grid.isVisible()) {
      const first = grid.locator('.line:not(.heading) button').first()
      await first.click()
      await expect(page.getByText('Demandes satisfaites', { exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Retour au tableau' }).click()
      await expect(first).toBeVisible()
      await assertNoHorizontalOverflow(page)
    }
  })

  test('E1-MEM-048 — bloc mini-chart → détail spectacle', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    const statsEvents = await fetchSeasonStatisticsEvents(request, fx.seasonId)
    test.skip(
      countPastStatisticsEvents(statsEvents) < 3,
      'Season has fewer than 3 past events — mini-chart hidden',
    )
    const pastEvent = newestPastStatisticsEvent(statsEvents)
    test.skip(!pastEvent?.slug, 'No past event slug available for navigation')

    await assertMobileViewport(page)
    await gotoTroupeHub(page, fx.troupeSlug)
    await selectTroupeHubSeason(page, request, fx.seasonId)
    await expectTroupeHubDashboardSections(page)
    await expectTroupeHubSeasonChartVisible(page)
    await clickTroupeHubSeasonChartBlock(page, pastEvent!.title)
    await expect(page).toHaveURL(
      saisonEventPath(fx.troupeSlug, fx.seasonSlug, pastEvent!.slug),
      { timeout: 30_000 },
    )
    await expect(page.locator('app-event-detail')).toBeVisible({ timeout: 30_000 })
  })
})
