import { expect, test, type Page } from '@playwright/test'
import { E1_SEED, E2E_MEMBER_ID_TOKEN } from './fixtures/e1-cutover.constants'
import { prepareE2ePage } from './helpers/e1.ui'
import { assertNoHorizontalOverflow } from './helpers/e1-layout'
import { signInWithE2eToken } from './helpers/e2e-api'
import { isStagingE2e } from './helpers/e1-staging'

async function openEditor(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Nouvel événement', exact: true }).click()
  await expect(page.getByRole('menu').or(page.locator('app-event-form-page'))).toBeVisible()
  if (await page.getByRole('menu').isVisible()) {
    const target = page.getByRole('menuitem').filter({ hasText: /Les Improbots.*2026-2027/ })
    if (await target.count()) await target.click()
    await page.getByRole('menuitem', { name: 'Spectacle', exact: true }).click()
  }
  await expect(page).toHaveURL(new RegExp(`/saison/${E1_SEED.troupeSlug}/${E1_SEED.seasonSlug}/evenement/nouveau\\?`))
  await expect(page.locator('app-event-form-page')).toBeVisible()
  await expect(page.locator('app-member-nav')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Créer un spectacle' })).toBeVisible()
}

test('creates from Agenda and restores the calendar when cancelling', async ({ page }) => {
  test.skip(isStagingE2e(), 'Creates fictional data on isolated local E2E servers only')
  await prepareE2ePage(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/agenda')
  await expect(page.getByRole('button', { name: 'Nouvel événement', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Mois', exact: true }).click()
  const day = page.locator('[data-day]').first()
  await day.click()
  const selected = await day.getAttribute('data-day')
  await expect(day).toHaveAttribute('aria-pressed', 'true')
  await openEditor(page)
  await assertNoHorizontalOverflow(page)
  await page.locator('input[formControlName=title]').fill('Brouillon à annuler')
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Quitter', exact: true }).click()
  await expect(page).toHaveURL(/\/agenda(?:\?.*)?$/)
  await expect(page.locator(`[data-day="${selected}"]`)).toHaveAttribute('aria-pressed', 'true')
  await openEditor(page)
  const title = `Recette agenda 23.22 ${Date.now()}`
  await page.locator('input[formControlName=title]').fill(title)
  const date = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  await page.getByLabel('Date de début', { exact: true }).fill(new Intl.DateTimeFormat('fr-FR').format(date))
  await page.getByLabel('Date de début', { exact: true }).press('Tab')
  const saved = page.waitForResponse(response => response.request().method() === 'POST' && /\/v1\/seasons\/[^/]+\/events$/.test(response.url()))
  await page.getByRole('button', { name: 'Créer', exact: true }).click()
  const response = await saved
  expect(response.ok()).toBeTruthy()
  expect((await response.json()).title).toBe(title)
  await expect(page).toHaveURL(/\/event\/[^/?]+$/)
  await expect(page.locator('app-member-nav')).toBeVisible()
  await page.reload()
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible()
})

test('hides the action and denies a direct creation route for a regular member', async ({ page, baseURL }) => {
  test.skip(isStagingE2e(), 'Uses isolated local E2E identity fixture only')
  await prepareE2ePage(page)
  await page.context().clearCookies()
  await signInWithE2eToken(page.request, E2E_MEMBER_ID_TOKEN, baseURL!)
  await page.goto('/agenda')
  await expect(page.getByRole('heading', { name: 'Mon agenda' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Nouvel événement', exact: true })).toHaveCount(0)
  await page.goto(`/saison/${E1_SEED.troupeSlug}/${E1_SEED.seasonSlug}/evenement/nouveau?returnTo=agenda`)
  await expect(page.getByRole('alert')).toContainText('Vous ne pouvez pas créer')
  await page.getByRole('button', { name: 'Retour', exact: true }).click()
  await expect(page).toHaveURL(/\/agenda(?:\?.*)?$/)
})
