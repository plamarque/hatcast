import { signal } from '@angular/core'

const LAST_TROUPE_KEY = 'lastVisitedTroupeSlug'
const visitVersion = signal(0)
export const lastVisitedTroupeVersion = visitVersion.asReadonly()

export function getLastVisitedTroupeSlug(): string | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const slug = localStorage.getItem(LAST_TROUPE_KEY)?.trim()
    return slug || null
  } catch {
    return null
  }
}

export function rememberLastVisitedTroupeSlug(slug: string): void {
  if (typeof localStorage === 'undefined') return
  const trimmed = slug.trim()
  if (!trimmed) return
  try {
    const changed = getLastVisitedTroupeSlug() !== trimmed
    localStorage.setItem(LAST_TROUPE_KEY, trimmed)
    if (changed) visitVersion.update((version) => version + 1)
  } catch {
    // Quota exceeded or SecurityError — ignore silently
  }
}

export function clearLastVisitedTroupeSlug(): void {
  if (typeof localStorage === 'undefined') return
  try {
    const changed = getLastVisitedTroupeSlug() !== null
    localStorage.removeItem(LAST_TROUPE_KEY)
    if (changed) visitVersion.update((version) => version + 1)
  } catch {
    // SecurityError in restricted contexts — ignore silently
  }
}
