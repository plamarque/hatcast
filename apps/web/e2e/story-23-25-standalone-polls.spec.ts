import { expect, test, type Page } from '@playwright/test'
import { prepareE2ePage } from './helpers/e1.ui'
import { assertNoHorizontalOverflow } from './helpers/e1-layout'
import { isStagingE2e } from './helpers/e1-staging'

async function pause(page: Page) {
  if (process.env.PLAYWRIGHT_RECORD_VIDEO === '1') await page.waitForTimeout(1000)
}

test('standalone association polls, member response, deadline, results and closure', async ({ page, browser, baseURL }) => {
  test.skip(isStagingE2e(), 'Creates fictional groups and responses on isolated local E2E servers only')
  test.setTimeout(120_000)
  await prepareE2ePage(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const groupName = 'Association des improvisateurs ' + Date.now()
  const groupResponse = await page.request.post('/v1/troupes', {
    data: { name: groupName, creationProfile: 'ASSOCIATION' },
  })
  expect(groupResponse.ok()).toBeTruthy()
  const group = await groupResponse.json()
  expect(group.spectaclesEnabled).toBe(false)
  const addMember = await page.request.post(`/v1/troupes/${group.id}/members`, {
    data: { email: 'angie@seed.improbots.test', baselineRole: 'MEMBER' },
  })
  expect(addMember.ok()).toBeTruthy()
  const listRoute = `/troupes/${group.slug}/sondages`
  const endpoint = `/v1/troupes/${group.id}/polls`
  const question = 'Quel format pour le repas de fin d’année ?'
  const deadlineDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' })
    .format(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000))

  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Créer', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: 'Sondage', exact: true })).toBeVisible()
  await pause(page)
  await page.getByRole('menuitem', { name: 'Sondage', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Nouveau sondage|Créer un sondage/ })).toBeVisible()
  await expect(page.getByLabel('Question', { exact: false })).toBeVisible()
  const groupSelect = page.getByRole('combobox', { name: 'Association' })
  if (await groupSelect.count()) {
    await groupSelect.click()
    await page.getByRole('option', { name: groupName, exact: true }).click()
  }
  await page.getByLabel('Question', { exact: false }).fill(question)
  await page.getByLabel('Choix 1', { exact: true }).fill('Pizza')
  await page.getByLabel('Choix 2', { exact: true }).fill('Buffet partagé')
  await page.getByRole('radio', { name: 'Plusieurs choix', exact: true }).check()
  await page.getByRole('checkbox', { name: 'Fixer une échéance' }).check()
  await page.getByLabel('Date', { exact: true }).fill(deadlineDate)
  await page.getByLabel('Heure', { exact: true }).fill('18:00')
  await assertNoHorizontalOverflow(page)
  await page.setViewportSize({ width: 320, height: 800 })
  await assertNoHorizontalOverflow(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await pause(page)
  const published = page.waitForResponse(r => r.url().endsWith(endpoint) && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Publier le sondage' }).click()
  const publication = await published
  expect(publication.ok()).toBeTruthy()
  const poll = await publication.json()
  const detailRoute = listRoute + '/' + poll.id
  await page.waitForURL(new RegExp(poll.id))
  await expect(page.getByRole('heading', { name: question, exact: true })).toBeVisible()
  expect(poll.results.respondentCount).toBe(0)
  const remind = page.getByRole('button', { name: 'Relancer', exact: true })
  await expect(remind).toBeVisible()
  expect((await remind.boundingBox())!.height).toBeGreaterThanOrEqual(48)
  await assertNoHorizontalOverflow(page)
  await pause(page)
  await remind.click()
  await pause(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click()
  await expect(remind).toBeVisible()
  expect((await remind.boundingBox())!.height).toBeGreaterThanOrEqual(48)
  await assertNoHorizontalOverflow(page)
  await pause(page)
  await remind.click()
  await pause(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Relancer', exact: true }).click()
  await expect(page.getByTestId('poll-save-status')).toContainText('sur 2')
  await pause(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await remind.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await pause(page)
  await page.keyboard.press('Escape')
  await expect(remind).toBeFocused()
  await page.emulateMedia({ colorScheme: 'light' })
  await pause(page)

  const memberContext = await browser.newContext({
    baseURL, storageState: 'e2e/.auth/member.json', ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 }, colorScheme: 'dark',
    ...(process.env.PLAYWRIGHT_RECORD_VIDEO === '1' ? { recordVideo: { dir: 'test-results/polls-member-video' } } : {}),
  })
  try {
    const member = await memberContext.newPage()
    await prepareE2ePage(member)
    await member.goto('/accueil')
    const action = member.getByTestId('todo-action-poll').filter({ hasText: question })
    await expect(action).toBeVisible()
    await expect(action).toContainText('Répondre au sondage')
    const upcomingPoll = member.getByTestId('todo-next-poll-card').filter({ hasText: question })
    await expect(upcomingPoll).toContainText('À répondre')
    await pause(member)
    await action.click()
    await expect(member.getByRole('heading', { name: question, exact: true })).toBeVisible()
    await expect(member.getByRole('heading', { name: 'Résultats', exact: true })).toBeVisible()
    await member.getByRole('checkbox', { name: 'Pizza' }).check()
    await expect(member.getByTestId('poll-save-status')).toHaveText('Ta réponse a été enregistrée.')
    await member.getByRole('checkbox', { name: 'Buffet partagé' }).check()
    await expect(member.getByTestId('poll-save-status')).toHaveText('Ta réponse a été enregistrée.')
    await expect(member).toHaveURL(new RegExp(poll.id))
    await assertNoHorizontalOverflow(member)
    await pause(member)
    await member.getByRole('button', { name: 'Retour', exact: true }).click()
    await expect(member).toHaveURL(/\/accueil$/)
    await expect(action).toHaveCount(0)
    await expect(upcomingPoll).toContainText('Réponse enregistrée')
    await member.goto('/troupes/' + group.slug)
    await member.getByRole('link', { name: 'Voir les sondages' }).click()
    await expect(member).toHaveURL(new RegExp(listRoute + '$'))
    await expect(member.getByText(question, { exact: true })).toBeVisible()
    await member.getByText(question, { exact: true }).click()
    await expect(member.getByRole('checkbox', { name: 'Pizza' })).toBeChecked()
    await member.getByRole('checkbox', { name: 'Pizza' }).uncheck()
    await expect(member.getByTestId('poll-save-status')).toHaveText('Ta réponse a été enregistrée.')
    await expect.poll(async () => {
      const results = (await (await page.request.get(endpoint + '/' + poll.id)).json()).results
      return { respondentCount: results.respondentCount, choices: results.choices.map(({ id, count }: { id: string; count: number }) => ({ id, count })) }
    }).toEqual({
      respondentCount: 1,
      choices: [{ id: poll.choices[0].id, count: 0 }, { id: poll.choices[1].id, count: 1 }],
    })
    const namedResults = (await (await member.request.get(endpoint + '/' + poll.id)).json()).results
    const voterName = namedResults.choices[1].voters[0].displayName
    await member.getByRole('button', { name: /Voir les votants pour Buffet partagé/ }).first().click()
    await expect(member.locator('.poll-row__pool')).toContainText(voterName)
    await member.getByRole('checkbox', { name: 'Buffet partagé' }).uncheck()
    await expect(member.getByTestId('poll-save-status')).toHaveText('Ta réponse a été effacée.')
    await expect.poll(async () => (await (await page.request.get(endpoint + '/' + poll.id)).json()).results.respondentCount).toBe(0)
    await member.getByRole('checkbox', { name: 'Buffet partagé' }).check()
    await expect(member.getByTestId('poll-save-status')).toHaveText('Ta réponse a été enregistrée.')
    await member.goto('/agenda')
    const due = member.getByRole('link').filter({ hasText: question }).or(member.getByRole('button').filter({ hasText: question }))
    await expect(due).toBeVisible()
    await expect(due).toContainText('Réponse enregistrée')
    await expect(due).toHaveAttribute('aria-label', /Sondage/)
    const month = member.getByRole('button', { name: 'Mois', exact: true })
    if ((await month.getAttribute('aria-expanded')) !== 'true') await month.click()
    const dueDay = member.locator(`[data-day="${deadlineDate}"]`)
    await expect(member.locator('app-agenda-month .calendar-grid')).toBeVisible()
    if (await dueDay.count() === 0) {
      // The persisted selected period can be before or after the target date.
      const targetMonth = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long' })
        .format(new Date(deadlineDate + 'T12:00:00Z'))
      await member.locator('app-agenda-month .month-title').click()
      await member.getByRole('combobox', { name: 'Mois', exact: true }).click()
      await member.getByRole('option', { name: targetMonth, exact: true }).click()
      await member.getByRole('combobox', { name: 'Année', exact: true }).click()
      await member.getByRole('option', { name: deadlineDate.slice(0, 4), exact: true }).click()
      await member.getByRole('button', { name: 'Aller', exact: true }).click()
    }
    await expect(dueDay).toHaveAttribute('aria-label', /échéance de sondage/)
    await dueDay.click()
    await pause(member)
    await due.click()
    await expect(member.getByRole('heading', { name: question, exact: true })).toBeVisible()
    await member.setViewportSize({ width: 320, height: 800 })
    await assertNoHorizontalOverflow(member)
    await member.setViewportSize({ width: 390, height: 844 })

    await page.setViewportSize({ width: 1280, height: 850 })
    await page.goto(detailRoute)
    await expect(page.getByRole('heading', { name: 'Résultats', exact: true })).toBeVisible()
    await assertNoHorizontalOverflow(page)
    await pause(page)
    await expect(member.getByRole('button', { name: 'Actions du sondage' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Actions du sondage' }).click()
    await page.getByRole('menuitem', { name: 'Clôturer le sondage' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Clôturer', exact: true }).click()
    await expect(page.locator('app-agenda-poll-card app-poll-response-status')).toContainText('Clôturé')
    await pause(page)
    await member.reload()
    await expect(member.getByRole('heading', { name: 'Résultats', exact: true })).toBeVisible()
    await expect(member.getByRole('button', { name: 'Effacer ma réponse' })).toHaveCount(0)
    await pause(member)
    const lateVote = await member.request.put(endpoint + '/' + poll.id + '/response', {
      data: { choiceIds: [poll.choices[0].id] },
    })
    expect(lateVote.status()).toBe(409)
    const forbiddenCreate = await member.request.post(endpoint, {
      data: { question: 'Interdit', choices: ['A', 'B'], multiple: false },
    })
    expect(forbiddenCreate.status()).toBe(403)

    await page.getByRole('button', { name: 'Actions du sondage' }).click()
    await expect(page.getByRole('menuitem', { name: 'Modifier le sondage' })).toHaveCount(0)
    await page.getByRole('menuitem', { name: 'Réouvrir le sondage', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Réouvrir le sondage', exact: true })).toBeVisible()
    await page.getByRole('checkbox', { name: 'Fixer une échéance' }).uncheck()
    await page.getByRole('button', { name: 'Réouvrir le sondage', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Actions du sondage' })).toBeVisible()
    const reopened = await (await page.request.get(endpoint + '/' + poll.id)).json()
    expect(reopened.closed).toBe(false)
    expect(reopened.results.respondentCount).toBe(1)
    await member.reload()
    await expect(member.getByRole('heading', { name: 'Résultats', exact: true })).toBeVisible()
    await expect(member.getByRole('checkbox', { name: 'Buffet partagé' })).toBeChecked()

    await page.getByRole('button', { name: 'Actions du sondage' }).click()
    await expect(page.getByRole('menuitem', { name: 'Réouvrir le sondage' })).toHaveCount(0)
    await page.getByRole('menuitem', { name: 'Modifier le sondage' }).click()
    await expect(page.getByRole('heading', { name: 'Modifier le sondage' })).toBeVisible()
    await page.getByRole('button', { name: 'Ajouter un choix' }).click()
    await expect(page.getByRole('button', { name: 'Retirer le choix 2' })).toBeDisabled()
    await page.getByLabel('Question', { exact: false }).fill('Quel format pour notre repas ?')
    await page.getByLabel('Choix 2', { exact: true }).fill('Buffet commun')
    await page.getByLabel('Choix 3', { exact: true }).fill('Restaurant')
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Quel format pour notre repas ?', exact: true })).toBeVisible()
    const edited = await (await page.request.get(endpoint + '/' + poll.id)).json()
    expect(edited.choices[1]).toEqual({ id: poll.choices[1].id, label: 'Buffet commun' })
    expect(edited.results.choices[1].count).toBe(1)
    await member.reload()
    await expect(member.getByRole('checkbox', { name: 'Buffet commun' })).toBeChecked()

    // A standalone poll without a deadline has a pending answer in Accueil,
    // remains local to the association, and has no calendar projection.
    await page.goto(listRoute)
    await page.getByRole('link', { name: 'Nouveau sondage' }).click()
    await page.getByLabel('Question', { exact: false }).fill('Quel thème pour la prochaine réunion ?')
    await page.getByLabel('Choix 1', { exact: true }).fill('Impro')
    await page.getByLabel('Choix 2', { exact: true }).fill('Café')
    await expect(page.getByRole('radio', { name: 'Un seul choix' })).toBeChecked()
    await expect(page.getByRole('checkbox', { name: 'Fixer une échéance' })).not.toBeChecked()
    await expect(page.getByLabel('Date', { exact: true })).toHaveCount(0)
    const undatedPublished = page.waitForResponse(r => r.url().endsWith(endpoint) && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Publier le sondage' }).click()
    const undatedResponse = await undatedPublished
    expect(undatedResponse.ok()).toBeTruthy()
    const undated = await undatedResponse.json()
    expect(undated.deadline).toBeNull()
    const inbox = await (await member.request.get('/v1/me/inbox')).json()
    expect(inbox.pollActions.map((p: { id: string }) => p.id)).toContain(undated.id)
    const agenda = await (await member.request.get('/v1/me/agenda')).json()
    expect(agenda.pollDeadlines.map((p: { id: string }) => p.id)).not.toContain(undated.id)
    await member.goto(listRoute + '/' + undated.id)
    await expect(member.getByRole('radio', { name: 'Impro' })).toBeVisible()
    await expect(member.getByRole('radio', { name: 'Café' })).toBeVisible()
    await member.getByRole('radio', { name: 'Impro' }).check()
    await expect(member.getByTestId('poll-save-status')).toHaveText('Ta réponse a été enregistrée.')
    await member.getByRole('button', { name: 'Effacer ma réponse' }).click()
    await expect(member.getByTestId('poll-save-status')).toHaveText('Ta réponse a été effacée.')
  } finally {
    await memberContext.close()
  }
})
