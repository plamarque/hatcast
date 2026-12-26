import { signal } from '@angular/core'

const preference = globalThis.matchMedia?.('(prefers-color-scheme: dark)')
const dark = signal(preference?.matches ?? false)
preference?.addEventListener('change', event => dark.set(event.matches))

export function themedLogo(troupe?: { logoUrl?: string | null; darkLogoUrl?: string | null } | null): string | null {
  return (dark() ? troupe?.darkLogoUrl || troupe?.logoUrl : troupe?.logoUrl || troupe?.darkLogoUrl) ?? null
}
