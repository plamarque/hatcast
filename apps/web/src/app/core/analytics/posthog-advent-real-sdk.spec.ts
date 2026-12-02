import { afterEach, describe, expect, it, vi } from 'vitest'

describe('real PostHog SDK Advent event', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('adds no private fixture content to the captured payload', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })))
    const { default: sdk } = await import('posthog-js')
    const { initPostHogBrowser, getPostHogBrowserFacade } = await import('./posthog-browser.client')
    expect(await initPostHogBrowser({ apiKey: 'fixture-key', apiHost: 'https://analytics.invalid', uiHost: 'https://analytics.invalid' })).toBe(true)
    const intercepted: unknown[] = []
    sdk.set_config({ before_send: event => { intercepted.push(event); return null } })
    document.body.innerHTML = '<main class="ph-no-capture">PRIVATE_ANECDOTE PRIVATE_CHOICE PRIVATE_CORRECTNESS</main>'
    getPostHogBrowserFacade()!.capture('advent_screen_viewed', { screen: 'quiz', day: 3 })
    const event = intercepted.find(value => (value as { event?: string })?.event === 'advent_screen_viewed') as { properties: Record<string, unknown> }
    expect(event).toBeDefined()
    expect(event.properties['screen']).toBe('quiz')
    expect(event.properties['day']).toBe(3)
    expect(JSON.stringify(event)).not.toMatch(/PRIVATE_ANECDOTE|PRIVATE_CHOICE|PRIVATE_CORRECTNESS/)
    document.body.innerHTML = ''
  })
})
