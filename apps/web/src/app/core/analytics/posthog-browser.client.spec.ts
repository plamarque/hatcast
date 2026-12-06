import { beforeEach, describe, expect, it, vi } from 'vitest'

const { init } = vi.hoisted(() => ({ init: vi.fn() }))
vi.mock('posthog-js', () => ({ default: { init } }))

describe('PostHog privacy configuration', () => {
  beforeEach(() => { vi.resetModules(); init.mockReset() })
  it('explicitly blocks private UI from session recording', async () => {
    const { initPostHogBrowser } = await import('./posthog-browser.client')
    expect(await initPostHogBrowser({ apiKey: 'fixture', apiHost: 'https://analytics.invalid', uiHost: '' })).toBe(true)
    expect(init).toHaveBeenCalledWith('fixture', expect.objectContaining({
      session_recording: expect.objectContaining({
        blockClass: 'ph-no-replay',
        blockSelector: '.ph-no-capture:not(main.advent)',
        recordBody: false,
        recordHeaders: false,
      }),
    }))
    const { maskCapturedNetworkRequestFn } = init.mock.calls[0][1].session_recording
    expect(maskCapturedNetworkRequestFn({ name: 'https://hatcast.invalid/v1/advent/doors/4' })).toBeNull()
    expect(maskCapturedNetworkRequestFn({ name: 'data:image/png;base64,fixture' })).toBeNull()
    expect(maskCapturedNetworkRequestFn({ name: 'blob:https://hatcast.invalid/fixture' })).toBeNull()
    const navigation = { name: 'https://hatcast.invalid/v1/me/agenda' }
    expect(maskCapturedNetworkRequestFn(navigation)).toBe(navigation)
  })
})
