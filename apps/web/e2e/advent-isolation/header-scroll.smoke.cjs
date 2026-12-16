// Run with this worktree's offline stack: ./scripts/start-dev.sh --offline
const { chromium, webkit } = require('@playwright/test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { front } = JSON.parse(readFileSync(resolve(__dirname, '../../../../.local/worktree-ports.json'), 'utf8'))
const base = `https://localhost:${front}`

async function check(engine, size) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ viewport: size, ignoreHTTPSErrors: true, reducedMotion: 'reduce' })
    const fixtures = {
      session: { sessionId: 'fixture', productionPreview: true, testControls: false },
      discovery: { discovered: true },
      clock: { date: '2026-12-15' },
      calendar: { days: Array.from({ length: 25 }, (_, i) => ({ day: i + 1, state: 'played' })), priorityResult: null },
    }
    await page.route('**/v1/advent*/**', route => {
      const key = new URL(route.request().url()).pathname.split('/').pop()
      return Object.hasOwn(fixtures, key) ? route.fulfill({ json: fixtures[key] }) : route.continue()
    })
    await page.goto(`${base}/connexion`)
    await page.locator('input[type=email]').fill('antoine@seed.improbots.test')
    await page.locator('input[type=password]').fill('antoinea')
    await page.getByRole('button', { name: 'Se connecter', exact: true }).click()
    await page.waitForURL(url => !url.pathname.includes('connexion'))
    await page.goto(`${base}/avent?preview=1`)
    await page.locator('.advent__calendar-door').first().waitFor()
    const header = page.locator('.advent__header')
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const top = await header.evaluate(el => el.getBoundingClientRect().top)
    assert.ok(Math.abs(top) < 2, `header offscreen: ${top}`)
    for (const name of ['Voir le calendrier', 'Classement', 'Fermer le quiz']) {
      const button = page.getByRole('button', { name, exact: true })
      const box = await button.boundingBox()
      assert.ok(box && box.y >= 0 && box.y + box.height <= size.height && box.x >= 0 && box.x + box.width <= size.width, `${name} outside viewport`)
      assert.equal(await button.evaluate(el => {
        const rect = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
      }), true, `${name} is covered`)
    }
    await page.getByRole('button', { name: 'Classement', exact: true }).focus()
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Classement')
    if (engine.name() === 'webkit' && size.width === 402) await page.screenshot({ path: '/private/tmp/hatcast-avent-header-scroll.png' })
    await page.goto(`${base}/accueil`)
    await page.locator('.member-shell--with-nav').waitFor()
    await page.locator('.advent__header').waitFor({ state: 'detached' })
    assert.equal(await page.locator('.advent__header').count(), 0)
    assert.notEqual(await page.locator('.member-shell__content').evaluate(el => getComputedStyle(el).position), 'sticky')
    console.log(`PASS ${engine.name()} ${size.width}x${size.height}: header and navigation reachable after scroll`)
  } finally { await browser.close() }
}

;(async () => {
  for (const engine of [chromium, webkit]) {
    for (const size of [{ width: 402, height: 874 }, { width: 874, height: 402 }, { width: 320, height: 568 }]) await check(engine, size)
  }
})().catch(error => { console.error(error); process.exitCode = 1 })
