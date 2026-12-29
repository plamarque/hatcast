import { Injectable, inject, signal } from '@angular/core'

import { AuthApiService } from '../auth/auth-api.service'
import { troupeListItemFromAdminSummary } from './platform-admin-troupe-context'
import { TroupeApiService, type TroupeListItem } from './troupe-api.service'

const SELECTED_TROUPE_STORAGE_KEY = 'hatcast.selectedTroupeId'

@Injectable({ providedIn: 'root' })
export class TroupeContextService {
  private readonly api = inject(TroupeApiService)
  private readonly auth = inject(AuthApiService)

  readonly activeTroupes = signal<TroupeListItem[]>([])
  readonly selectedTroupe = signal<TroupeListItem | null>(null)
  readonly loading = signal(false)
  readonly loadError = signal(false)

  /** Troupes résolues par slug pour un admin plateforme sans adhésion. */
  private readonly supplementalTroupes = signal<Map<string, TroupeListItem>>(new Map())

  async load(preferredTroupeId?: string, options?: { force?: boolean }): Promise<boolean> {
    this.loading.set(true)
    this.loadError.set(false)
    const result = await this.api.listMyTroupes(options)
    this.loading.set(false)

    if (!result.ok) {
      this.loadError.set(true)
      return false
    }

    const active = (result.data ?? []).filter((troupe) => troupe.membership.status === 'ACTIVE')
    this.activeTroupes.set(active)

    if (active.length === 0) {
      this.selectedTroupe.set(null)
      this.clearStoredTroupeId()
      return true
    }

    const storedTroupeId = preferredTroupeId ?? this.readStoredTroupeId()
    const selected =
      active.find((troupe) => troupe.id === storedTroupeId) ??
      this.supplementalTroupes().get(storedTroupeId ?? '') ??
      active[0]
    this.selectedTroupe.set(selected)
    if (active.some((troupe) => troupe.id === selected.id)) {
      this.writeStoredTroupeId(selected.id)
    }
    return true
  }

  async reloadAndSelect(troupeId: string): Promise<boolean> {
    return this.load(troupeId, { force: true })
  }

  findTroupeBySlug(slug: string): TroupeListItem | undefined {
    const normalized = slug.trim()
    if (!normalized) {
      return undefined
    }
    return (
      this.activeTroupes().find((troupe) => troupe.slug === normalized) ??
      [...this.supplementalTroupes().values()].find((troupe) => troupe.slug === normalized)
    )
  }

  /**
   * Résout une troupe par slug : adhésions actives, invité lié, puis admin plateforme.
   */
  async resolveTroupeBySlug(slug: string): Promise<TroupeListItem | null> {
    const existing = this.findTroupeBySlug(slug)
    if (existing) {
      return existing
    }

    const guestResult = await this.api.resolveTroupeContextBySlug(slug)
    if (guestResult.ok && guestResult.data) {
      this.registerSupplementalTroupe(guestResult.data)
      return guestResult.data
    }

    const session = await this.auth.ensureHatcastSession()
    if (!session.ok || session.data?.platformAdmin !== true) {
      return null
    }

    const result = await this.api.getAdminTroupeBySlug(slug)
    if (!result.ok || !result.data) {
      return null
    }

    const item = troupeListItemFromAdminSummary(result.data)
    this.registerSupplementalTroupe(item)
    return item
  }

  updateSpectaclesState(troupeId: string, enabled: boolean): void {
    this.activeTroupes.update(items => items.map(item => item.id === troupeId ? { ...item, spectaclesEnabled: enabled } : item))
    const supplemental = this.supplementalTroupes().get(troupeId)
    if (supplemental) this.registerSupplementalTroupe({ ...supplemental, spectaclesEnabled: enabled })
    this.selectedTroupe.update(item => item?.id === troupeId ? { ...item, spectaclesEnabled: enabled } : item)
  }

  updateImproState(troupeId: string, enabled: boolean): void {
    this.activeTroupes.update(items => items.map(item => item.id === troupeId ? { ...item, improEnabled: enabled } : item))
    const supplemental = this.supplementalTroupes().get(troupeId)
    if (supplemental) this.registerSupplementalTroupe({ ...supplemental, improEnabled: enabled })
    this.selectedTroupe.update(item => item?.id === troupeId ? { ...item, improEnabled: enabled } : item)
  }

  updatePollsState(troupeId: string, enabled: boolean): void {
    this.activeTroupes.update(items => items.map(item => item.id === troupeId ? { ...item, pollsEnabled: enabled } : item))
    const supplemental = this.supplementalTroupes().get(troupeId)
    if (supplemental) this.registerSupplementalTroupe({ ...supplemental, pollsEnabled: enabled })
    this.selectedTroupe.update(item => item?.id === troupeId ? { ...item, pollsEnabled: enabled } : item)
  }

  registerSupplementalTroupe(troupe: TroupeListItem): void {
    this.supplementalTroupes.update((current) => {
      const next = new Map(current)
      next.set(troupe.id, troupe)
      return next
    })
  }

  currentUserDisplayLabel(user: { displayName: string | null; email: string | null } | null): string {
    const membershipName = this.selectedTroupe()?.membership.displayName.trim()
    if (membershipName) return membershipName
    const accountName = user?.displayName?.trim()
    if (accountName) return accountName
    if (user?.email) return user.email
    return 'Compte'
  }

  patchMembershipDisplayName(troupeId: string, displayName: string): void {
    this.patchTroupeInCaches(troupeId, (troupe) => ({
      ...troupe,
      membership: { ...troupe.membership, displayName },
    }))
  }

  patchTroupeName(troupeId: string, name: string): void {
    this.patchTroupeProfile(troupeId, { name })
  }

  patchTroupeProfile(
    troupeId: string,
    profile: Partial<Pick<TroupeListItem, 'name' | 'logoUrl' | 'darkLogoUrl' | 'description'>>,
  ): void {
    this.patchTroupeInCaches(troupeId, (troupe) => ({ ...troupe, ...profile }))
  }

  private patchTroupeInCaches(
    troupeId: string,
    patch: (troupe: TroupeListItem) => TroupeListItem,
  ): void {
    this.activeTroupes.set(
      this.activeTroupes().map((troupe) => (troupe.id === troupeId ? patch(troupe) : troupe)),
    )
    this.supplementalTroupes.update((current) => {
      const existing = current.get(troupeId)
      if (!existing) {
        return current
      }
      const next = new Map(current)
      next.set(troupeId, patch(existing))
      return next
    })
    const selected = this.selectedTroupe()
    if (selected?.id === troupeId) {
      this.selectedTroupe.set(patch(selected))
    }
  }

  selectTroupe(troupeId: string): boolean {
    const selected =
      this.activeTroupes().find((troupe) => troupe.id === troupeId) ??
      this.supplementalTroupes().get(troupeId) ??
      null
    if (!selected) {
      return false
    }
    this.selectedTroupe.set(selected)
    if (this.activeTroupes().some((troupe) => troupe.id === troupeId)) {
      this.writeStoredTroupeId(selected.id)
    }
    return true
  }

  private readStoredTroupeId(): string | null {
    try {
      return globalThis.localStorage?.getItem(SELECTED_TROUPE_STORAGE_KEY) ?? null
    } catch {
      return null
    }
  }

  private writeStoredTroupeId(troupeId: string): void {
    try {
      globalThis.localStorage?.setItem(SELECTED_TROUPE_STORAGE_KEY, troupeId)
    } catch {
      // Storage can be unavailable in hardened browsers; the in-memory signal remains authoritative for this session.
    }
  }

  private clearStoredTroupeId(): void {
    try {
      globalThis.localStorage?.removeItem(SELECTED_TROUPE_STORAGE_KEY)
    } catch {
      // Ignore unavailable storage.
    }
  }
}
