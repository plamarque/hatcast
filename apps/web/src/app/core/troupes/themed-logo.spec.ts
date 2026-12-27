import { afterEach, expect, it, vi } from 'vitest'
import { computed } from '@angular/core'

afterEach(() => vi.unstubAllGlobals())

it('follows system theme changes and uses the only available logo in either theme', async () => {
  const preference = new EventTarget()
  vi.stubGlobal('matchMedia', () => Object.assign(preference, { matches: false }))
  const { themedLogo } = await import('./themed-logo')
  const logo = computed(() => themedLogo({ logoUrl: 'light.png', darkLogoUrl: 'dark.png' }))
  expect(logo()).toBe('light.png')
  expect(themedLogo({ darkLogoUrl: 'dark.png' })).toBe('dark.png')
  preference.dispatchEvent(Object.assign(new Event('change'), { matches: true }))
  expect(logo()).toBe('dark.png')
  expect(themedLogo({ logoUrl: 'light.png' })).toBe('light.png')
  expect(themedLogo({})).toBeNull()
})
