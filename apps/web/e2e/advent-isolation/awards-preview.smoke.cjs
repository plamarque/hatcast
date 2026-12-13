// Run against this worktree's offline stack after scripts/start-dev.sh --offline.
const { chromium } = require('@playwright/test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const ports = JSON.parse(readFileSync(resolve(__dirname, '../../../../.local/worktree-ports.json'), 'utf8'))
const base = 'https://localhost:' + ports.front
const ceremony = `<!doctype html><button>Avancer</button><output></output><script>
  document.querySelector('button').onclick = () => { document.querySelector('output').textContent = 'Podium fictif' }
  document.addEventListener('securitypolicyviolation', event => { document.body.dataset.blocked = event.effectiveDirective })
  const image = new Image(); image.src = '${base}/unembedded-fictional-image'
</script>`

async function verify() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 760 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' })
    const fixtures = {
      session: { sessionId: 'fixture', productionPreview: true, testControls: false },
      discovery: { discovered: true },
      clock: { date: '2026-12-13' },
      calendar: { days: [{ day: 1, state: 'played', outcome: 'correct' }], priorityResult: null },
    }
    await page.route('**/v1/advent*/**', route => {
      const key = new URL(route.request().url()).pathname.split('/').pop()
      if (key === 'awards-preview') {
        assert.equal(route.request().headers()['x-advent-preview'], 'true')
        return route.fulfill({ contentType: 'application/octet-stream', body: ceremony })
      }
      return Object.hasOwn(fixtures, key) ? route.fulfill({ json: fixtures[key] }) : route.continue()
    })
    await page.goto(base + '/connexion')
    await page.locator('input[type=email]').fill('antoine@seed.improbots.test')
    await page.locator('input[type=password]').fill('antoinea')
    await page.getByRole('button', { name: 'Se connecter', exact: true }).click()
    await page.waitForURL(url => !url.pathname.includes('connexion'))
    await page.goto(base + '/avent?preview=1')
    const trigger = page.getByRole('button', { name: 'Voir le palmarès provisoire' })
    await trigger.click()
    const frame = page.frameLocator('iframe[title^="Palmarès"]')
    await frame.locator('body[data-blocked="img-src"]').waitFor()
    assert.equal(await frame.locator('body').evaluate(() => window.origin), 'null')
    await frame.getByRole('button', { name: 'Avancer' }).click()
    await frame.getByText('Podium fictif').waitFor()
    await page.getByRole('button', { name: 'Fermer', exact: true }).click()
    await page.waitForFunction(() => document.activeElement?.textContent?.includes('Voir le palmarès provisoire'))
    console.log('PASS: embedded script, opaque origin, CSP and return to calendar')
  } finally { await browser.close() }
}
verify().catch(error => { console.error(error); process.exitCode = 1 })
