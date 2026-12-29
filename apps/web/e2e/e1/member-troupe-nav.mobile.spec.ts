import { expect, test, type Page } from '@playwright/test'
import type { TroupeListItem } from '../../src/app/core/troupes/troupe-api.service'
import { assertMobileViewport, assertNoHorizontalOverflow } from '../helpers/e1-layout'
import { saisonWorkspacePath, troupeHubPath } from '../helpers/e1-routes'
import { prepareE1Run, resolveE1Context } from '../helpers/e1-staging'
import { memberBottomShellTab, MEMBER_SHELL_TAB } from '../helpers/member-nav.ui'

// Check the troupe and statistics destinations and the optional
// poll link against the signed-in member's actual group settings.
async function assertMemberMenu(page: Page, troupeSlug: string) {
  const response = await page.request.get('/v1/troupes')
  expect(response.ok()).toBe(true)
  const groups: TroupeListItem[] = await response.json()
  const group = groups.find(item => item.slug === troupeSlug)
  expect(group).toBeDefined()
  const polls = group!.pollsEnabled !== false
  const grid = page.locator('.member-apps')
  const stats = grid.getByRole('menuitem', { name: 'Statistiques', exact: true })
  await expect(stats).toBeVisible()
  const pollLink = grid.getByRole('menuitem', { name: 'Sondages' })
  await expect(pollLink).toHaveCount(polls ? 1 : 0)
  if (polls) await expect(pollLink).toHaveAttribute('href', troupeHubPath(troupeSlug) + '/sondages')
  await grid.locator('.member-apps__troupe').click()
  const troupeMenu = page.locator('.mat-mdc-menu-panel:not(.member-apps)').getByRole('menuitem')
  await expect(troupeMenu).toHaveCount(1)
  return { troupe: troupeMenu.first(), stats }
}

/** Uses the isolated E1 fixture; menu clicks must navigate without page.goto fallbacks. */
// Les intitulés historiques identifient les scénarios dans la couverture approuvée.
test.describe('E1 — compact troupe navigation (mobile)', () => {
  test.beforeEach(async ({ page, request }) => { await prepareE1Run(page, request) })

  // troupe and statistics destinations and troupe navigation.
  test('E1-MEM-040 — three matching destinations and troupe navigation', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    await assertMobileViewport(page)
    await page.goto(saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug))
    await expect(page.locator('app-user-agenda')).toBeVisible({ timeout: 45_000 })
    await page.goto('/agenda')
    const trigger = memberBottomShellTab(page, MEMBER_SHELL_TAB.troupe)
    await trigger.click()
    const { troupe, stats } = await assertMemberMenu(page, fx.troupeSlug)
    await expect(troupe).toHaveAttribute('href', troupeHubPath(fx.troupeSlug))
    await expect(stats).toHaveAccessibleName('Statistiques')
    await expect(stats).toHaveAttribute('href', `/statistiques/${fx.troupeSlug}/${fx.seasonSlug}`)
    await assertNoHorizontalOverflow(page)
    await troupe.click()
    await expect(page).toHaveURL(troupeHubPath(fx.troupeSlug))
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  // missing memory uses a membership and offers the troupe link.
  test('E1-MEM-041 — missing memory uses a membership and offers three entries', async ({ page, request }) => {
    await resolveE1Context(request)
    await page.goto('/agenda')
    await page.evaluate(() => {
      localStorage.removeItem('lastVisitedTroupeSlug')
      localStorage.removeItem('lastVisitedSeason')
      localStorage.removeItem('lastVisitedSeasonByTroupe')
    })
    await memberBottomShellTab(page, MEMBER_SHELL_TAB.troupe).click()
    const trigger = page.locator('.member-apps__troupe')
    await expect(trigger).toBeVisible()
    await trigger.click()
    const first = page.locator('.mat-mdc-menu-panel:not(.member-apps)').getByRole('menuitem')
    await expect(first).toHaveCount(1)
    await expect(first).toHaveAttribute('href', /^\/troupes\/[^/]+$/)
    expect(await page.evaluate(() => localStorage.getItem('lastVisitedTroupeSlug'))).toBeNull()
    await page.keyboard.press('Escape')
    await expect(first).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(memberBottomShellTab(page, MEMBER_SHELL_TAB.troupe)).toBeFocused()
  })

  // statistics and agenda have separate destinations.
  test('E1-MEM-042 — agenda and statistics navigate to explicit season views', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    await page.goto(saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug))
    await expect(page.locator('app-user-agenda')).toBeVisible({ timeout: 45_000 })
    await memberBottomShellTab(page, MEMBER_SHELL_TAB.troupe).click()
    await page.getByRole('menu').getByRole('menuitem', { name: 'Statistiques', exact: true }).click()
    await expect(page).toHaveURL(`/statistiques/${fx.troupeSlug}/${fx.seasonSlug}`)
    await expect(page.locator('app-season-header')).toBeVisible()
    await memberBottomShellTab(page, MEMBER_SHELL_TAB.agenda).click()
    await expect(page.locator('app-user-agenda')).toBeVisible()
    await page.getByTestId('filter-trigger').click()
    await page.getByText('Passés', { exact: true }).click()
    await expect(page).toHaveURL(/\/agenda\?.*view=history/)
  })
})
