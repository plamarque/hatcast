import { expect, test } from '@playwright/test'
import { prepareE2ePage } from './helpers/e1.ui'
import { assertNoHorizontalOverflow } from './helpers/e1-layout'
import { isStagingE2e } from './helpers/e1-staging'

test('creates an association, reuses choices and restores the Spectacles module', async ({ page }) => {
  test.skip(isStagingE2e(), 'Creates fictional groups on isolated local E2E servers only')
  await prepareE2ePage(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/troupes')
  await page.getByRole('button', { name: 'Créer un groupe', exact: true }).click()
  await expect(page.getByRole('radio', { name: 'Association', exact: true })).toBeChecked()
  await page.getByLabel('Nom du groupe').fill(`Association recette ${Date.now()}`)
  const created = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/v1/troupes'))
  await page.getByRole('button', { name: 'Créer', exact: true }).click()
  const response = await created
  expect(response.ok()).toBeTruthy()
  const group = await response.json()
  expect(group.spectaclesEnabled).toBe(false)
  await page.goto(`/troupes/${group.slug}/admin/parametres`)
  const module = page.getByRole('switch', { name: 'Spectacles', exact: true })
  await expect(module).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByText('Formats de spectacle', { exact: true })).toHaveCount(0)
  await assertNoHorizontalOverflow(page)
  await page.getByRole('button', { name: /Types d’événements/ }).first().click()
  await expect(page.getByText('Événement standard', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Ajouter un type' }).click()
  await expect(page.getByRole('dialog').getByRole('combobox')).toHaveCount(0)
  await page.getByLabel('Nom du type').fill('Stage du samedi')
  for (const [index, label] of ['Groupe A', 'Groupe B'].entries()) {
    await page.getByRole('button', { name: 'Créer un choix' }).click()
    await page.locator(`input[name=choice-${index}]`).fill(label)
    await page.locator(`input[name=capacity-${index}]`).fill('15')
  }
  await assertNoHorizontalOverflow(page)
  const firstSave = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/event-types'))
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  const firstResponse = await firstSave
  expect(firstResponse.ok()).toBeTruthy()
  const firstCatalog = await firstResponse.json()
  const type = Object.values(firstCatalog).find((definition: any) => definition.label === 'Stage du samedi') as any
  expect(type.nature).toBe('EVENT')
  const firstKey = Object.keys(type.roleSlots)[0]
  await expect(page.getByText('Stage du samedi', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Ajouter un type' }).click()
  await page.getByLabel('Nom du type').fill('Stage du mardi')
  await page.getByRole('button', { name: 'Reprendre un choix existant' }).click()
  await page.getByRole('menuitem').filter({ hasText: 'Groupe A' }).click()
  await page.getByLabel('Nombre de places : Groupe A').fill('12')
  const secondSave = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/event-types'))
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  const secondResponse = await secondSave
  expect(secondResponse.ok()).toBeTruthy()
  const secondCatalog = Object.values(await secondResponse.json()) as any[]
  expect(secondCatalog.find(t => t.label === 'Stage du samedi').choiceCapacities[firstKey]).toBe(15)
  expect(secondCatalog.find(t => t.label === 'Stage du mardi').choiceCapacities[firstKey]).toBe(12)
  await expect(page.getByText('Stage du mardi', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Paramètres', exact: true }).click()
  await module.click()
  await expect(page.getByText('Formats de spectacle', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Formats de spectacle/ }).click()
  await expect(page.getByText('Cabaret', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Paramètres', exact: true }).click()
  await module.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Désactiver', exact: true }).click()
  await expect(module).toHaveAttribute('aria-checked', 'false')
  await page.reload()
  await expect(module).toHaveAttribute('aria-checked', 'false')
  await page.setViewportSize({ width: 1280, height: 850 })
  await assertNoHorizontalOverflow(page)
  await page.getByRole('button', { name: /Types d’événements/ }).first().click()
  await expect(page.getByText('Stage du mardi', { exact: true })).toBeVisible()
})
