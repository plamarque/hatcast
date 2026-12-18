import { expect, test } from '@playwright/test'
import { openEventTab } from '../helpers/e1.ui'
import { isStagingE2e, prepareE1Run, resolveE1Context } from '../helpers/e1-staging'
import { resetE1CutoverFixture } from '../helpers/e2e-api'

test.use({ viewport: { width: 390, height: 844 }, video: {
  mode: process.env.PLAYWRIGHT_RECORD_VIDEO === '1' ? 'on' : 'retain-on-failure',
  size: { width: 390, height: 844 },
} })

test.describe('Story 23.6a — équité des spectacles', () => {
  test.beforeEach(async ({ page, request }) => { await prepareE1Run(page, request) })
  test('23.6a — sélection manuelle sans tirage, clavier et mobile', async ({ page, request }) => {
    test.skip(isStagingE2e(), 'Recette locale de la règle événement avant ouverture des activités')
    const fx = await resolveE1Context(request)
    const pauseForVideo = async () => { if (process.env.PLAYWRIGHT_RECORD_VIDEO === '1') await page.waitForTimeout(2400) }
    await openEventTab(page, fx, fx.eventDrawSlug, 'equipe')
    const draw = page.getByRole('button', { name: 'Tirer au sort' })
    await expect(draw).toBeVisible()
    if (process.env.PLAYWRIGHT_RECORD_VIDEO === '1') {
      await draw.scrollIntoViewIfNeeded()
      await pauseForVideo()
    }
    const activity = await resetE1CutoverFixture(request, true)
    await openEventTab(page, activity, activity.eventDrawSlug, 'equipe')
    await expect(page.getByText('Stage d’improvisation', { exact: true }).first()).toBeVisible()
    await pauseForVideo()
    const slot = page.locator('[data-slot-key="player:0"]')
    await expect(slot).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Tirer au sort' })).toHaveCount(0)
    await expect(page.locator('[data-testid="composition-role-pool-trigger"]')).toHaveCount(0)
    await slot.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('option').first()).toBeVisible()
    await expect(dialog.getByTestId('chance-breakdown-trigger')).toHaveCount(0)
    await expect(dialog).not.toContainText('%')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2)).toBe(true)
    await pauseForVideo()
    const name = (await dialog.getByRole('option').first().locator('.composition-slot-picker__name').innerText()).trim()
    await dialog.getByRole('option').first().click()
    await expect(dialog).toHaveCount(0)
    await expect(slot).toContainText(name)
    await pauseForVideo()
    if (process.env.PLAYWRIGHT_RECORD_VIDEO === '1') {
      await page.getByRole('button', { name: 'Publier', exact: true }).scrollIntoViewIfNeeded()
      await pauseForVideo()
    }
    await openEventTab(page, activity, activity.eventDrawSlug, 'dispos')
    await expect(page.locator('app-availability-poll')).toBeVisible()
    const role = page.getByRole('button', { name: /Voir les .* pour Comédien/i }).first()
    await expect(role).toBeEnabled()
    await role.click()
    await expect(page.locator('.poll-row__pool').first()).toBeVisible()
    await expect(page.locator('app-composition-pool-preview')).toHaveCount(0)
    await pauseForVideo()
    await resetE1CutoverFixture(request)
  })

})
