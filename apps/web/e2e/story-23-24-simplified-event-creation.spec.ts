import { expect, test, type Page } from '@playwright/test'
import { E1_SEED } from './fixtures/e1-cutover.constants'
import { prepareE2ePage } from './helpers/e1.ui'
import { assertNoHorizontalOverflow } from './helpers/e1-layout'
import { isStagingE2e } from './helpers/e1-staging'

const season = `/saison/${E1_SEED.troupeSlug}/${E1_SEED.seasonSlug}`

async function fillDetails(page: Page, title: string) {
  await page.locator('input[formControlName=title]').fill(title)
  const date = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  await page.getByLabel('Date de début', { exact: true }).fill(new Intl.DateTimeFormat('fr-FR').format(date))
  await page.getByLabel('Date de début', { exact: true }).press('Tab')
}

async function save(page: Page) {
  const response = page.waitForResponse(r => r.request().method() === 'POST' && /\/v1\/seasons\/[^/]+\/events$/.test(r.url()))
  await page.getByRole('button', { name: 'Créer', exact: true }).click()
  const saved = await response
  expect(saved.ok()).toBeTruthy()
  await expect(page).toHaveURL(/\/event\/[^/?]+/)
  return saved.json()
}

async function pause(page: Page) {
  if (process.env.PLAYWRIGHT_RECORD_VIDEO === '1') await page.waitForTimeout(1100)
}

test('creates a standard event from Agenda and activates a team from simple availability', async ({ page }) => {
  test.skip(isStagingE2e(), 'Creates fictional data on isolated local E2E servers only')
  await prepareE2ePage(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Nouvel événement', exact: true }).click()
  const destination = page.getByRole('menuitem').filter({ hasText: /Les Improbots.*2026-2027/ })
  if (await destination.count()) await destination.click()
  await expect(page.getByRole('menuitem', { name: 'Spectacle', exact: true })).toBeVisible()
  await pause(page)
  await page.getByRole('menuitem', { name: 'Événement', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Créer un événement', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Activité', exact: true })).toHaveCount(0)
  await fillDetails(page, `Randonnée recette ${Date.now()}`)
  await page.getByText('Demander les disponibilités', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Ajouter un choix' })).toBeVisible()
  await assertNoHorizontalOverflow(page)
  await pause(page)
  const event = await save(page)
  expect(event.eventNature).toBe('EVENT')
  expect(event.participationMode).toBe('AVAILABILITY')
  expect(event.manualSelection).toBe(false)
  const url = `/v1/seasons/${event.seasonId}/events/${event.id}`
  await page.getByRole('button', { name: 'Publier', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publier', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Publier', exact: true })).toHaveCount(0)
  const response = await page.request.get(`${url}/availability/summary`)
  expect(response.ok()).toBeTruthy()
  const participants = (await response.json()).participants.slice(0, 23)
  const headers = { 'Content-Type': 'application/json' }
  for (const [index, participant] of participants.entries()) {
    const vote = await page.request.put(`${url}/availability/participants/${participant.participantId}`, {
      headers, data: { status: index < 20 ? 'available' : 'unavailable', roleKeys: [] },
    })
    expect(vote.ok()).toBeTruthy()
  }
  await page.reload()
  await expect(page.locator('.event-dispos__count--available strong')).toHaveText('20')
  await expect(page.locator('.event-dispos__count--unavailable strong')).toHaveText('3')
  await expect(page.getByRole('tab', { name: /Équipe/ })).toHaveCount(0)
  await pause(page)
  await page.getByRole('button', { name: 'Actions de l’événement' }).click()
  await page.getByRole('menuitem', { name: 'Constituer une équipe' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nombre de places').fill('12')
  await pause(page)
  await dialog.getByRole('button', { name: 'Activer' }).click()
  await expect(page.getByRole('tab', { name: /Équipe/ })).toBeVisible()
  await page.getByRole('tab', { name: /Équipe/ }).click()
  const grid = page.locator('.event-equipe-tab__grid')
  await expect(grid.locator('.event-equipe-tab__row')).toHaveCount(12)
  const assertTeamHeight = async () => {
    await expect.poll(() => grid.evaluate(element => {
      const wrapper = element.closest('.mat-mdc-tab-body-wrapper')!
      return element.getBoundingClientRect().bottom <= wrapper.getBoundingClientRect().bottom + 1
    })).toBe(true)
  }
  await assertTeamHeight()
  for (let index = 0; index < 12; index++) {
    const slot = page.locator(`[data-slot-key="role_simple_team:${index}"]`)
    await slot.click()
    const picker = page.getByRole('dialog')
    await expect(picker.getByRole('option').first()).toBeVisible()
    await pause(page)
    await picker.getByRole('option').first().click()
    await expect(slot).not.toContainText('Place disponible')
    await assertTeamHeight()
  }
  await expect(page.locator('.event-equipe-tab__workshop-count')).toHaveText('12 / 12')
  await expect(page.getByRole('button', { name: 'Tirer au sort' })).toHaveCount(0)
  await assertNoHorizontalOverflow(page)
  await pause(page)
  const validatedResponse = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/composition/validate'))
  await page.getByTestId('composition-actions-toolbar').getByRole('button', { name: 'Publier', exact: true }).click()
  const validation = await validatedResponse
  expect(validation.ok()).toBeTruthy()
  expect((await validation.json()).slots).toHaveLength(12)
  await pause(page)
  await page.reload()
  await expect(page.locator('.event-equipe-tab__workshop-count')).toHaveText('12 / 12')
  await assertTeamHeight()
  await pause(page)
})

test('a typed event may add a new choice to its type with a different default capacity', async ({ page }) => {
  test.skip(isStagingE2e(), 'Creates fictional data on isolated local E2E servers only')
  await prepareE2ePage(page)
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.goto('/agenda')
  const troupeId = 'a0000001-0000-4000-8000-000000000001'
  const typeLabel = `Atelier 23.24 ${Date.now()}`
  const typeResponse = await page.request.post(`/v1/troupes/${troupeId}/event-types`, {
    headers: { 'Content-Type': 'application/json' },
    data: { label: typeLabel, nature: 'EVENT', roleSlots: {}, choiceCapacities: {}, newChoices: [{ label: 'Groupe du matin', capacity: 15 }] },
  })
  expect(typeResponse.ok()).toBeTruthy()
  const catalog = await typeResponse.json()
  const typeKey = Object.keys(catalog).find(key => catalog[key].label === typeLabel)!
  await page.goto(`${season}/evenement/nouveau?kind=EVENT`)
  await expect(page.getByRole('heading', { name: 'Créer un événement' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Type d’événement' }).click()
  await expect(page.getByRole('option', { name: 'Événement standard', exact: true })).toBeVisible()
  await page.getByRole('option', { name: typeLabel, exact: true }).click()
  await expect(page.getByLabel('Places pour Groupe du matin')).toHaveValue('15')
  await fillDetails(page, 'Atelier du samedi')
  await page.getByRole('button', { name: 'Ajouter un choix' }).click()
  await page.getByRole('combobox', { name: 'Nouveau choix' }).fill('Groupe du soir')
  await page.getByRole('button', { name: 'Ajouter « Groupe du soir »' }).click()
  await page.getByLabel('Places pour Groupe du soir').fill('10')
  const addToType = page.getByRole('checkbox', { name: `Ajouter aussi Groupe du soir au type ${typeLabel}` })
  await expect(addToType).not.toBeChecked()
  await addToType.check()
  await page.getByLabel('Places dans le type pour Groupe du soir').fill('15')
  await pause(page)
  const event = await save(page)
  const choiceKey = Object.keys(event.roleCatalog).find(key => event.roleCatalog[key].label === 'Groupe du soir')!
  expect(event.roleCapacities[choiceKey]).toBe(10)
  expect(event.eventTypeCatalog[typeKey].choiceCapacities[choiceKey]).toBe(15)
  expect(event.eventNature).toBe('EVENT')
  await pause(page)
})

test('show creation and public listing share the compact date and time field', async ({ page }) => {
  test.skip(isStagingE2e(), 'Creates fictional data on isolated local E2E servers only')
  await prepareE2ePage(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${season}/evenement/nouveau?kind=SHOW`)
  await expect(page.getByRole('heading', { name: 'Créer un spectacle' })).toBeVisible()
  await fillDetails(page, `Spectacle recette ${Date.now()}`)
  await page.getByLabel('Heure de début (facultative)').fill('20:30')
  const assertDateTimeOnOneLine = async () => {
    const date = page.getByLabel('Date de début', { exact: true })
    const time = page.locator('input[formControlName=startTime]')
    await expect.poll(async () => {
      const dateBox = await date.boundingBox()
      const timeBox = await time.boundingBox()
      if (!dateBox || !timeBox) return false
      return Math.abs(dateBox.y + dateBox.height / 2 - timeBox.y - timeBox.height / 2) <= 2 &&
        dateBox.x + dateBox.width <= timeBox.x
    }).toBe(true)
    await assertNoHorizontalOverflow(page)
  }
  await assertDateTimeOnOneLine()
  const event = await save(page)
  expect(event.eventNature).toBe('SHOW')
  await page.getByRole('button', { name: 'Actions du spectacle' }).click()
  await page.getByRole('menuitem', { name: 'Modifier', exact: true }).click()
  await expect(page).toHaveURL(/\/modifier/)
  await expect(page.getByRole('heading', { name: 'Modifier le spectacle', exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByLabel('Heure de début (facultative)')).toHaveValue('20:30')
  await page.getByLabel('Heure de début (facultative)').fill('21:00')
  await assertDateTimeOnOneLine()
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(page).toHaveURL(/\/event\/[^/?]+(?:\?.*)?$/)
  await page.getByRole('button', { name: 'Publier', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Informations pour le site public' })).toBeVisible()
  await expect(page.getByRole('dialog').getByLabel('Heure de début (obligatoire)')).toHaveValue('21:00')
  for (const width of [390, 320, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await assertDateTimeOnOneLine()
  }
})
