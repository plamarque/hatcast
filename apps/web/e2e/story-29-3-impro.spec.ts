import { expect, test } from '@playwright/test'
import { prepareE2ePage } from './helpers/e1.ui'
import { assertNoHorizontalOverflow } from './helpers/e1-layout'
import { isStagingE2e } from './helpers/e1-staging'

test.skip(isStagingE2e(), 'Troupes fictives sur la pile isolée uniquement')

for (const mobile of [true, false]) {
  test('Applications et Départs d’impro — ' + (mobile ? 'mobile' : 'ordinateur'), async ({ page, browser, baseURL }) => {
    test.setTimeout(90_000)
    await prepareE2ePage(page)
    async function createGroup(name: string) {
      const response = await page.request.post('/v1/troupes', {
        data: { name: name + ' ' + Date.now(), creationProfile: 'ASSOCIATION' },
      })
      expect(response.ok()).toBe(true)
      const group = await response.json()
      expect(group.improEnabled).toBe(false)
      const membership = await page.request.post('/v1/troupes/' + group.id + '/members', {
        data: { email: 'angie@seed.improbots.test', baselineRole: 'MEMBER' },
      })
      expect(membership.ok()).toBe(true)
      return group
    }
    const first = await createGroup('Les Coulisses')
    const second = await createGroup('Les Joueurs')
    async function activate(enabled: boolean) {
      const response = await page.request.put('/v1/troupes/' + second.id + '/impro-module', { data: { enabled } })
      expect(response.ok()).toBe(true)
    }
    await activate(true)
    const context = await browser.newContext({
      baseURL, ignoreHTTPSErrors: true, storageState: 'e2e/.auth/member.json',
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      hasTouch: mobile, isMobile: mobile,
    })
    try {
      const member = await context.newPage()
      await prepareE2ePage(member)
      const trigger = member.locator('[data-testid=member-apps]:visible')
      const grid = member.locator('.member-apps')
      const game = grid.getByRole('menuitem', { name: 'Départs d’impro' })
      async function openGrid(name: string, enabled: boolean) {
        await member.goto('/accueil')
        await expect(member.locator('[aria-label="Mes stats"]:visible')).toBeVisible()
        await trigger.press('Enter')
        await expect(grid.locator('.member-apps__troupe')).toContainText(name)
        await expect(grid.getByRole('menuitem', { name: 'Sondages' })).toBeVisible()
        await expect(game).toHaveCount(enabled ? 1 : 0)
        await member.keyboard.press('Escape')
        await expect(trigger).toBeFocused()
      }
      for (const group of [first, second]) {
        await member.goto('/troupes/' + group.slug)
        await expect(member.locator('app-troupe-hub')).toContainText(group.name)
        await openGrid(group.name, group === second)
      }
      await trigger.click()
      await game.click()
      await expect(member).toHaveURL(/departs-impro$/)
      const rows = member.locator('.game li')
      for (const round of [1, 2]) {
        await member.getByRole('button', { name: 'Tirer 3 ingrédients' }).click()
        await expect(rows).toHaveCount(3)
        const previous = await rows.first().innerText()
        await rows.first().getByRole('button', { name: /Remplacer/ }).click()
        await member.getByRole('menuitem', { name: 'Au hasard' }).click()
        await expect(rows.first()).not.toHaveText(previous)
        await assertNoHorizontalOverflow(member)
        if (round === 1) {
          await member.getByRole('button', { name: 'Nouvelle impro' }).click()
          await expect(rows).toHaveCount(0)
        }
      }
      await activate(false)
      await openGrid(second.name, false)
      await member.goto('/departs-impro')
      await expect(member.getByRole('status')).toContainText('indisponible pour cette troupe')
      await activate(true)
      await openGrid(second.name, true)
    } finally {
      await context.close()
    }
  })
}
