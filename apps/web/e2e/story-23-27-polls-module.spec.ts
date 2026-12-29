import { expect, test } from '@playwright/test'
import { prepareE2ePage } from './helpers/e1.ui'
import { assertNoHorizontalOverflow } from './helpers/e1-layout'
import { isStagingE2e } from './helpers/e1-staging'

test('suspends and resumes polls for one association with existing answers', async ({ page, browser, baseURL }) => {
  test.skip(isStagingE2e(), 'Creates fictional consultations on isolated local E2E servers only')
  test.setTimeout(120_000)
  await prepareE2ePage(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const groupName = `Association recette ${Date.now()}`
  const response = await page.request.post('/v1/troupes', { data: { name: groupName, creationProfile: 'ASSOCIATION' } })
  expect(response.ok()).toBeTruthy()
  const group = await response.json()
  expect(group.pollsEnabled).toBe(true)
  expect(group.spectaclesEnabled).toBe(false)
  expect((await page.request.post(`/v1/troupes/${group.id}/members`, {
    data: { email: 'angie@seed.improbots.test', baselineRole: 'MEMBER' },
  })).ok()).toBeTruthy()
  const groupRoute = `/troupes/${group.slug}`
  const endpoint = `/v1/troupes/${group.id}/polls`
  const question = 'Quel repas pour la rencontre ?'
  const deadlineDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' })
    .format(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000))
  const publication = await page.request.post(endpoint, {
    data: { question, choices: ['Pizza', 'Buffet'], multiple: false, deadlineDate, deadlineTime: '18:00' },
  })
  expect(publication.ok()).toBeTruthy()
  const poll = await publication.json()
  const detailRoute = `${groupRoute}/sondages/${poll.id}`
  const memberContext = await browser.newContext({ baseURL, storageState: 'e2e/.auth/member.json', ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 }, colorScheme: 'dark',
    ...(process.env.PLAYWRIGHT_RECORD_VIDEO === '1' ? { recordVideo: { dir: 'test-results/polls-module-member-video' } } : {}),
  })
  try {
    const member = await memberContext.newPage()
    await prepareE2ePage(member)
    await member.goto('/accueil')
    await expect(member.getByTestId('todo-action-poll').filter({ hasText: question })).toBeVisible()
    await member.goto(detailRoute)
    await member.getByRole('radio', { name: 'Pizza' }).check()
    await expect(member.getByTestId('poll-save-status')).toHaveText('Ta réponse a été enregistrée.')
    const before = await (await member.request.get(`${endpoint}/${poll.id}`)).json()
    await page.goto(`${groupRoute}/admin/parametres`)
    const module = page.getByRole('switch', { name: 'Sondages', exact: true })
    const spectacles = page.getByRole('switch', { name: 'Spectacles', exact: true })
    await expect(module).toHaveAttribute('aria-checked', 'true')
    await expect(spectacles).toHaveAttribute('aria-checked', 'false')
    await assertNoHorizontalOverflow(page)
    await module.click()
    await expect(page.getByRole('dialog')).toContainText('Les réponses et les dates restent conservées.')
    await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click()
    await expect(module).toHaveAttribute('aria-checked', 'true')
    await module.click()
    await page.getByRole('dialog').getByRole('button', { name: 'Désactiver', exact: true }).click()
    await expect(module).toHaveAttribute('aria-checked', 'false')
    await page.reload()
    await expect(module).toHaveAttribute('aria-checked', 'false')
    await expect(spectacles).toHaveAttribute('aria-checked', 'false')
    await member.getByRole('radio', { name: 'Buffet' }).check()
    await expect(member.getByRole('alert')).toContainText('Le module Sondages est désactivé')
    await expect(member.getByRole('heading', { name: 'Résultats', exact: true })).toHaveCount(0)
    await member.getByRole('button', { name: 'Retour', exact: true }).click()
    await expect(member).toHaveURL(new RegExp(`${groupRoute}$`))
    await member.locator('[data-testid=member-apps]:visible').click()
    await expect(member.getByRole('menu')).toBeVisible()
    await expect(member.getByRole('menuitem', { name: 'Sondages', exact: true })).toHaveCount(0)
    await member.goto('/accueil')
    await expect(member.getByTestId('todo-next-poll-card').filter({ hasText: question })).toHaveCount(0)
    await member.goto('/agenda')
    await expect(member.getByText(question, { exact: true })).toHaveCount(0)
    expect((await member.request.get(`${endpoint}/${poll.id}`)).status()).toBe(403)
    const targets = await (await page.request.get('/v1/polls/targets')).json()
    expect(targets.some((target: { id: string }) => target.id === group.id)).toBe(false)
    await page.goto(`${groupRoute}/sondages/nouveau`)
    await expect(page.getByRole('alert')).toContainText('Le module Sondages est désactivé')
    await page.goto(`${groupRoute}/admin/parametres`)
    await page.setViewportSize({ width: 1280, height: 850 })
    await expect(module).toHaveAttribute('aria-checked', 'false')
    await assertNoHorizontalOverflow(page)
    await module.click()
    await expect(module).toHaveAttribute('aria-checked', 'true')
    await page.goto(groupRoute)
    await page.locator('[data-testid=member-apps]:visible').click()
    await expect(page.getByRole('menuitem', { name: 'Sondages', exact: true })).toBeVisible()
    await member.goto(detailRoute)
    await expect(member.getByRole('radio', { name: 'Pizza' })).toBeChecked()
    const after = await (await member.request.get(`${endpoint}/${poll.id}`)).json()
    expect(after).toEqual(before)
    await expect(member.getByRole('heading', { name: 'Résultats', exact: true })).toBeVisible()
  } finally {
    await memberContext.close()
  }
})
