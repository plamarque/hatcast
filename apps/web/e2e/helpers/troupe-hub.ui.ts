import { expect, type APIRequestContext, type Page } from '@playwright/test'

import { saisonWorkspacePath, seasonWorkspaceUrlPattern, troupeHubPath } from './e1-routes'

export type SeasonStatsEvent = {
  slug: string
  title: string
  startsAt: string
}

/** Loads season statistics events (member session cookies on `request`). */
export async function fetchSeasonStatisticsEvents(
  request: APIRequestContext,
  seasonId: string,
): Promise<SeasonStatsEvent[]> {
  const response = await request.get(`/v1/seasons/${seasonId}/statistics`)
  if (!response.ok()) {
    throw new Error(`Season statistics failed (${response.status()}): ${await response.text()}`)
  }
  const body = (await response.json()) as { events?: SeasonStatsEvent[] }
  return body.events ?? []
}

export function countPastStatisticsEvents(events: SeasonStatsEvent[], now = Date.now()): number {
  return events.filter((event) => {
    const startMs = Date.parse(event.startsAt)
    return !Number.isNaN(startMs) && startMs < now
  }).length
}

export function newestPastStatisticsEvent(
  events: SeasonStatsEvent[],
  now = Date.now(),
): SeasonStatsEvent | undefined {
  const past = events.filter((event) => {
    const startMs = Date.parse(event.startsAt)
    return !Number.isNaN(startMs) && startMs < now
  })
  past.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
  return past[0]
}

/** Story 17.42 — hub dashboard collectif (Ma troupe). */
export async function gotoTroupeHub(page: Page, troupeSlug: string): Promise<void> {
  await page.goto(troupeHubPath(troupeSlug))
  await expect(page.locator('app-troupe-hub')).toBeVisible({ timeout: 45_000 })
  await expect(page.locator('.troupe-hub__dashboard')).toBeVisible({ timeout: 45_000 })
}

/** Select the exact fixture season through the mobile switcher. */
export async function selectTroupeHubSeason(page: Page, request: APIRequestContext, seasonId: string): Promise<void> {
  const response = await request.get(`/v1/seasons/${encodeURIComponent(seasonId)}`)
  if (!response.ok()) throw new Error(`Fixture season ${seasonId} inaccessible (${response.status()})`)
  const season = await response.json() as { id: string; title: string; troupeId: string }
  if (season.id !== seasonId || !season.title || !season.troupeId) throw new Error(`Invalid fixture season ${seasonId}`)
  // The switcher exposes titles, not IDs. Resolve the title against the full
  // troupe list before using it, including when it is already displayed.
  const matches: Array<{ id: string; title: string }> = []
  for (let pageNumber = 0, pages = 1; pageNumber < pages; pageNumber++) {
    const list = await request.get(`/v1/troupes/${encodeURIComponent(season.troupeId)}/seasons?page=${pageNumber}&size=100`)
    if (!list.ok()) throw new Error(`Fixture season list inaccessible (${list.status()})`)
    const result = await list.json() as { content: Array<{ id: string; title: string }>; totalPages: number }
    if (!Array.isArray(result.content) || !Number.isInteger(result.totalPages) || result.totalPages < 1 || result.totalPages > 100) {
      throw new Error('Invalid fixture season list')
    }
    matches.push(...result.content.filter(item => item.title.trim() === season.title.trim()))
    pages = result.totalPages
  }
  if (matches.length !== 1 || matches[0].id !== seasonId) {
    throw new Error(`Fixture season title is missing or ambiguous: ${season.title}`)
  }
  const heading = page.locator('#troupe-season-dashboard-heading')
  await expect(heading).toBeVisible({ timeout: 45_000 })
  if ((await heading.textContent())?.trim() !== season.title) {
    await page.getByRole('button', { name: 'Changer de saison' }).click()
    const sheet = page.locator('app-troupe-hub-season-switcher-sheet')
    await expect(sheet).toBeVisible()
    await sheet.getByRole('button', { name: season.title, exact: true }).click()
  }
  await expect(heading).toHaveText(season.title, { timeout: 45_000 })
  await expectTroupeHubDashboardSections(page)
}

/** MT-AC12 / CAP-3 — hero admin trigger « Gérer la troupe » (orga). */
export async function expectTroupeHubLabeledAdminTrigger(
  page: Page,
  options?: { visibleLabel?: boolean },
): Promise<void> {
  const trigger = page.locator('.troupe-hub__hero-admin .scope-admin-menu__trigger')
  await expect(trigger).toBeVisible({ timeout: 15_000 })
  await expect(trigger).toHaveAttribute('aria-label', 'Gérer la troupe')

  const label = trigger.locator('.scope-admin-menu__trigger-label')
  if (options?.visibleLabel === false) {
    await expect(label).toHaveCount(0)
    await expect(trigger.locator('mat-icon')).toBeVisible()
  } else {
    await expect(trigger).toHaveClass(/scope-admin-menu__trigger--stroked/)
    await expect(label).toBeVisible()
    await expect(label).toHaveText('Gérer la troupe')
  }
}

/** Waits for season dashboard sections after metrics load. */
export async function expectTroupeHubDashboardSections(page: Page): Promise<void> {
  await expect(page.locator('#troupe-season-dashboard-heading')).toBeVisible({ timeout: 45_000 })
  await expect(page.getByRole('heading', { name: 'Personnes', exact: true })).toBeVisible({
    timeout: 45_000,
  })
  await expect(page.getByRole('heading', { name: 'Prochains événements', exact: true })).toBeVisible({
    timeout: 45_000,
  })
  await expect(page.locator('.troupe-hub__dashboard .troupe-hub__inline-spinner')).toHaveCount(0, {
    timeout: 45_000,
  })
}

export async function expectTroupeHubMetricTiles(page: Page): Promise<void> {
  const metrics = page.locator('.troupe-hub__metrics')
  await expect(metrics).toBeVisible({ timeout: 30_000 })
  for (const label of ['Spectacles', 'Compos', 'Personnes'] as const) {
    await expect(metrics.getByText(label, { exact: true })).toBeVisible()
  }
  await expect(metrics.locator('.troupe-hub__metric-value').first()).not.toBeEmpty()
}

/** Story 17.44 — compact month chart under metric tiles (when ≥3 past events). */
export async function expectTroupeHubSeasonChartVisible(page: Page): Promise<void> {
  const chart = page.locator('.troupe-hub__season-chart')
  await expect(chart).toBeVisible({ timeout: 45_000 })
  await expect(chart.locator('.troupe-hub__season-chart-block').first()).toBeVisible()
}

export async function expectTroupeHubSeasonChartStatusBlocks(page: Page): Promise<void> {
  const chart = page.locator('.troupe-hub__season-chart')
  const toned = chart.locator(
    '.troupe-hub__season-chart-block--draft, .troupe-hub__season-chart-block--collecting, .troupe-hub__season-chart-block--preparing, .troupe-hub__season-chart-block--confirmed',
  )
  await expect(toned.first()).toBeVisible()
}

/** BUG-028 — the chart owns lateral scrolling; month columns must not stack on mobile. */
export async function expectTroupeHubSeasonChartMobileGeometry(
  page: Page,
  troupeSlug: string,
  seasonSlug: string,
): Promise<void> {
  const chart = page.locator('.troupe-hub__season-chart')
  const months = chart.locator('.member-profile__chart-months')
  const cta = page.getByRole('link', { name: 'Statistiques', exact: true })
  await expect(months).toBeVisible()
  await expect(cta).toBeVisible()

  const geometry = await chart.evaluate((chartElement) => {
    const monthsElement = chartElement.querySelector('.member-profile__chart-months') as HTMLElement | null
    const monthElements = Array.from(
      chartElement.querySelectorAll('.member-profile__chart-month'),
    ) as HTMLElement[]
    const labels = monthElements.map(
      (month) => month.querySelector('.member-profile__chart-month-label') as HTMLElement,
    )
    const labelsAreAligned =
      monthElements.length >= 2 &&
      labels.every(
        (label, index) =>
          label !== null &&
          (index === 0 || Math.abs(label.getBoundingClientRect().top - labels[0].getBoundingClientRect().top) < 1),
      )
    const columnsIncreaseLeft =
      monthElements.length >= 2 &&
      monthElements.every(
        (month, index) => index === 0 || month.getBoundingClientRect().left > monthElements[index - 1].getBoundingClientRect().left,
      )
    return {
      chartOverflowX: getComputedStyle(chartElement).overflowX,
      monthsDisplay: monthsElement ? getComputedStyle(monthsElement).display : null,
      monthCount: monthElements.length,
      labelsAreAligned,
      columnsIncreaseLeft,
    }
  })
  expect(geometry.monthsDisplay).toBe('flex')
  expect(geometry.monthCount).toBeGreaterThanOrEqual(2)
  expect(geometry.labelsAreAligned).toBe(true)
  expect(geometry.columnsIncreaseLeft).toBe(true)
  expect(geometry.chartOverflowX).toBe('auto')
  await chart.evaluate((element) => {
    const monthsElement = element.querySelector('.member-profile__chart-months') as HTMLElement
    monthsElement.style.minWidth = `${element.clientWidth + 1}px`
  })
  expect(await chart.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
  await chart.evaluate((element) => {
    element.scrollLeft = element.scrollWidth
  })
  expect(await chart.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)

  await cta.scrollIntoViewIfNeeded()
  const ctaBox = await cta.boundingBox()
  const navigationBox = await page.locator('.member-nav__bottom').boundingBox()
  expect(ctaBox).not.toBeNull()
  expect(navigationBox).not.toBeNull()
  expect(ctaBox!.y + ctaBox!.height).toBeLessThanOrEqual(navigationBox!.y)
  await cta.click()
  await expect(page).toHaveURL(seasonWorkspaceUrlPattern(troupeSlug, seasonSlug), { timeout: 30_000 })
}

export async function openTroupeHubSeasonStatsFromChart(
  page: Page,
  troupeSlug: string,
  seasonSlug: string,
): Promise<void> {
  const cta = page.getByRole('link', { name: 'Statistiques', exact: true })
  await expect(cta).toBeVisible({ timeout: 30_000 })
  await cta.click()
  const path = saisonWorkspacePath(troupeSlug, seasonSlug).replace(/\//g, '\\/')
  await expect(page).toHaveURL(new RegExp(`${path}\\?[^#]*view=stats`), { timeout: 30_000 })
  await expect(page.locator('app-season-header')).toBeVisible({ timeout: 30_000 })
  await expect(
    page.locator('.season-statistics__table, .season-statistics__empty, .mobile-table .grid, .mobile-table > [role=status]'),
  ).toBeVisible({ timeout: 45_000 })
}

export async function clickTroupeHubSeasonChartBlock(page: Page, eventTitle: string): Promise<void> {
  const escaped = eventTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const block = page
    .locator('.troupe-hub__season-chart')
    .getByRole('button', { name: new RegExp(escaped) })
  await expect(block.first()).toBeVisible({ timeout: 15_000 })
  await block.first().click()
}

export async function expectTroupeHubLegacyChromeAbsent(page: Page): Promise<void> {
  await expect(page.locator('.troupe-hub__breadcrumb')).toHaveCount(0)
  await expect(page.locator('a.troupe-hub__season-cta')).toHaveCount(0)
  await expect(page.getByText('Ouvrir la saison', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Participations', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Participant·es', exact: true })).toHaveCount(0)
  await expect(page.locator('.troupe-hub__sections app-season-card')).toHaveCount(0)
}

export async function expectTroupeHubPersonnesStrip(page: Page): Promise<void> {
  const section = page.locator('.troupe-hub__section').filter({
    has: page.getByRole('heading', { name: 'Personnes', exact: true }),
  })
  await expect(section).toBeVisible()
  const avatars = section.locator('.troupe-hub__avatar-btn')
  const overflow = section.locator('.troupe-hub__avatar-overflow')
  const empty = section.getByText("Aucune personne pour l'instant.")
  const error = section.getByText('Impossible de charger les personnes.')
  const avatarCount = await avatars.count()
  const overflowCount = await overflow.count()
  const hasEmpty = (await empty.count()) > 0
  const hasError = (await error.count()) > 0
  expect(avatarCount > 0 || overflowCount > 0 || hasEmpty || hasError).toBe(true)
}

export async function openTroupeHubTeaserWorkspace(
  page: Page,
  troupeSlug: string,
  seasonSlug: string,
): Promise<void> {
  const cta = page.getByRole('link', { name: 'Voir la saison', exact: true })
  await expect(cta).toBeVisible({ timeout: 30_000 })
  await cta.click()
  await expect(page).toHaveURL(seasonWorkspaceUrlPattern(troupeSlug, seasonSlug), {
    timeout: 30_000,
  })
  await expect(page.locator('app-season-header')).toBeVisible({ timeout: 30_000 })
}
