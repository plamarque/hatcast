import { expect, test, type Page } from '@playwright/test'
import type { TroupeListItem } from '../../src/app/core/troupes/troupe-api.service'
import { assertMobileViewport, assertNoHorizontalOverflow } from '../helpers/e1-layout'
import { saisonWorkspacePath, troupeHubPath } from '../helpers/e1-routes'
import { prepareE1Run, resolveE1Context } from '../helpers/e1-staging'
import { memberBottomShellTab, MEMBER_SHELL_TAB } from '../helpers/member-nav.ui'

// Keep the three original destinations under test, and check the additional
// poll link against the signed-in member's actual group settings.
async function assertMemberMenu(page: Page, troupeSlug: string) {
  const response = await page.request.get('/v1/troupes')
  expect(response.ok()).toBe(true)
  const groups: TroupeListItem[] = await response.json()
  const group = groups.find(item => item.slug === troupeSlug)
  expect(group).toBeDefined()
  const polls = group!.pollsEnabled !== false
  const menu = page.getByRole('menu')
  const entries = menu.getByRole('menuitem')
  await expect(entries).toHaveCount(polls ? 4 : 3)
  if (polls) {
    await expect(entries.nth(1)).toHaveAccessibleName('Sondages')
    await expect(entries.nth(1)).toHaveAttribute('href', troupeHubPath(troupeSlug) + '/sondages')
  } else {
    await expect(menu.getByRole('menuitem', { name: 'Sondages' })).toHaveCount(0)
  }
  return { troupe: entries.first(), agenda: entries.nth(polls ? 2 : 1), stats: entries.last() }
}

/** Uses the isolated E1 fixture; menu clicks must navigate without page.goto fallbacks. */
test.describe('E1 — compact troupe navigation (mobile)', () => {
  test.beforeEach(async ({ page, request }) => { await prepareE1Run(page, request) })

  test('E1-MEM-040 — three matching destinations and troupe navigation', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    await assertMobileViewport(page)
    await page.goto(saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug))
    await expect(page.locator('app-season-header')).toBeVisible({ timeout: 45_000 })
    await page.goto('/agenda')
    const trigger = memberBottomShellTab(page, MEMBER_SHELL_TAB.troupe)
    await trigger.click()
    const { troupe, agenda, stats } = await assertMemberMenu(page, fx.troupeSlug)
    await expect(troupe).toHaveAttribute('href', troupeHubPath(fx.troupeSlug))
    await expect(agenda).toHaveAttribute('href', `${saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug)}?view=agenda`)
    await expect(stats).toHaveAccessibleName('Statistiques')
    await expect(stats).toHaveAttribute('href', `${saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug)}?view=stats`)
    await assertNoHorizontalOverflow(page)
    await troupe.click()
    await expect(page).toHaveURL(troupeHubPath(fx.troupeSlug))
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  test('E1-MEM-041 — missing memory uses a membership and offers three entries', async ({ page, request }) => {
    await resolveE1Context(request)
    await page.goto('/agenda')
    await page.evaluate(() => {
      localStorage.removeItem('lastVisitedTroupeSlug')
      localStorage.removeItem('lastVisitedSeason')
      localStorage.removeItem('lastVisitedSeasonByTroupe')
    })
    await memberBottomShellTab(page, MEMBER_SHELL_TAB.troupe).click()
    const first = page.getByRole('menu').getByRole('menuitem').first()
    await expect(first).toHaveAttribute('href', /^\/troupes\/[^/]+$/)
    const slug = (await first.getAttribute('href'))!.split('/').pop()!
    await assertMemberMenu(page, slug)
    expect(await page.evaluate(() => localStorage.getItem('lastVisitedTroupeSlug'))).toBeNull()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(memberBottomShellTab(page, MEMBER_SHELL_TAB.troupe)).toBeFocused()
  })

  test('E1-MEM-042 — agenda and statistics navigate to explicit season views', async ({ page, request }) => {
    const fx = await resolveE1Context(request)
    await page.goto(saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug))
    await expect(page.locator('app-season-header')).toBeVisible({ timeout: 45_000 })
    await memberBottomShellTab(page, MEMBER_SHELL_TAB.troupe).click()
    await page.getByRole('menu').getByRole('menuitem', { name: 'Statistiques', exact: true }).click()
    await expect(page).toHaveURL(`${saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug)}?view=stats`)
    await memberBottomShellTab(page, MEMBER_SHELL_TAB.troupe).click()
    await (await assertMemberMenu(page, fx.troupeSlug)).agenda.click()
    await expect(page).toHaveURL(`${saisonWorkspacePath(fx.troupeSlug, fx.seasonSlug)}?view=agenda`)
  })
})
