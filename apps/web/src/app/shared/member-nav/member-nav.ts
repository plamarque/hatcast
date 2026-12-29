import { troupeAdminSettingsPath } from '../../core/navigation/troupe-routes'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { themedLogo } from '../../core/troupes/themed-logo'
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { BreakpointObserver } from '@angular/cdk/layout'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatSnackBar } from '@angular/material/snack-bar'
import { MemberTroupeMenuService } from '../../core/navigation/member-troupe-menu.service'
import { MatListModule } from '@angular/material/list'
import { MatTabNav, MatTabLink, MatTabNavPanel } from '@angular/material/tabs'
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router'
import { filter, map, startWith } from 'rxjs/operators'

import {
  inboxBadgeDisplayLabel,
  MemberInboxBadgeService,
} from '../../core/inbox/member-inbox-badge.service'
import { MemberStatsShortcutService } from '../../core/navigation/member-stats-shortcut.service'
import { LastVisitedTroupeShortcutService } from '../../core/navigation/last-visited-troupe-shortcut.service'
import { isMemberStatsPath, pathFromUrl } from '../../layout/member-shell/member-shell-nav-visibility'
import { MemberAccountMenuTrigger } from '../member-account-menu/member-account-menu-trigger'
import { AuthApiService } from '../../core/auth/auth-api.service'
import { lastVisitedTroupeVersion } from '../../core/navigation/last-visited-troupe-storage'
import { lastVisitedSeasonVersion } from '../../core/navigation/last-visited-season-storage'

@Component({
  selector: 'app-member-nav',
  imports: [
    MatIconModule,
    MatListModule,
    MatMenuModule,
    MatTabNav,
    MatTabLink,
    MatTabNavPanel,
    RouterLink,
    RouterLinkActive,
    MemberAccountMenuTrigger,
  ],
  templateUrl: './member-nav.html',
  styleUrl: './member-nav.scss',
})
export class MemberNav {
  private readonly context = inject(TroupeContextService)
  private readonly router = inject(Router)
  private readonly auth = inject(AuthApiService)
  protected readonly statsShortcut = inject(MemberStatsShortcutService)
  protected readonly troupeShortcut = inject(LastVisitedTroupeShortcutService)
  protected readonly troupeMenu = inject(MemberTroupeMenuService)
  private readonly snack = inject(MatSnackBar)
  private readonly inboxBadge = inject(MemberInboxBadgeService)
  private identityVersion: number | undefined
  private readonly failedLogo = signal<string | null>(null)
  protected readonly platformAdmin = signal(false)

  private readonly currentPath = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => pathFromUrl(event.urlAfterRedirects)),
      startWith(pathFromUrl(this.router.url)),
    ),
    { initialValue: pathFromUrl(this.router.url) },
  )

  constructor() {
    effect(() => {
      this.currentPath()
      this.troupeShortcut.refresh()
      this.statsShortcut.refresh()
    })
    effect(() => {
      this.currentPath()
      lastVisitedTroupeVersion()
      lastVisitedSeasonVersion()
      const identity = this.auth.sessionIdentityVersion()
      untracked(() => {
        if (this.identityVersion !== identity) {
          this.previewIdentity.set(null)
          this.identityVersion = identity
          this.troupeMenu.reset()
          this.platformAdmin.set(false)
          void this.auth.ensureHatcastSession().then(session => {
            if (this.identityVersion === identity) this.platformAdmin.set(session.ok && session.data?.platformAdmin === true)
          }).catch(() => undefined)
        }
        void this.troupeMenu.refresh()
      })
    })
    effect(() => {
      this.logoKey()
      this.failedLogo.set(null)
    })
  }

  protected readonly troupeSettingsLink = computed(() => {
    const troupe = this.troupeMenu.troupe()
    if (!this.troupeMenu.troupeReady() || !troupe?.slug) return null
    return this.platformAdmin() || troupe.membership.baselineRole === 'TROUPE_ADMIN'
      ? troupeAdminSettingsPath(troupe.slug)
      : null
  })

  protected readonly troupeTriggerLabel = computed(() =>
    this.troupeMenu.error() && !this.troupeMenu.troupeReady()
      ? 'Indisponible'
      : this.troupeMenu.troupeLabel(),
  )
  protected readonly desktop = toSignal(
    inject(BreakpointObserver).observe('(min-width: 840px)').pipe(map(result => result.matches)),
    { initialValue: false },
  )
  readonly adventVisible = input(false)
  readonly advent = output<boolean>()
  readonly applicationsOpened = output<void>()
  private readonly previewIdentity = signal<number | null>(null)
  private previewGeneration = 0
  protected readonly previewAllowed = computed(() =>
    this.previewIdentity() === this.auth.sessionIdentityVersion() && !!this.auth.sessionUser()?.id,
  )

  private readonly logoKey = computed(() => {
    const troupe = this.troupeMenu.troupe()
    return themedLogo(troupe) ? `${troupe?.id}:${themedLogo(troupe)}` : null
  })
  protected readonly troupeLogoUrl = computed(() => {
    if (this.troupeMenu.error() && !this.troupeMenu.troupeReady()) return null
    return this.logoKey() !== this.failedLogo() ? themedLogo(this.troupeMenu.troupe()) ?? null : null
  })

  protected onTroupeLogoError(url: string): void {
    if (themedLogo(this.troupeMenu.troupe()) === url) this.failedLogo.set(this.logoKey())
  }

  protected readonly isStatsTabActive = computed(() => {
    const path = this.currentPath()
    if (!isMemberStatsPath(path)) {
      return false
    }
    const slug = this.statsShortcut.userSlug()
    if (!slug) {
      return true
    }
    const match = path.match(/^\/membre\/([^/]+)$/)
    return match?.[1] === slug
  })

  protected readonly isTroupeTabActive = computed(() =>
    this.troupeShortcut.isTroupeTabActive(this.currentPath()),
  )

  protected readonly accueilBadgeLabel = computed(() =>
    inboxBadgeDisplayLabel(this.inboxBadge.pendingActionCount()),
  )
  protected readonly accueilAriaLabel = computed(() => {
    const count = this.inboxBadge.pendingActionCount()
    if (count > 0) {
      const actionsWord = count > 1 ? 'actions' : 'action'
      const countLabel = count > 9 ? '9+' : String(count)
      return `Accueil, ${countLabel} ${actionsWord} en attente`
    }
    return 'Accueil'
  })

  protected openImpro(troupeId: string): void {
    if (this.context.selectTroupe(troupeId)) {
      void this.router.navigateByUrl('/departs-impro')
      return
    }
    void this.context.reloadAndSelect(troupeId).then(loaded => {
      if (loaded && this.context.selectedTroupe()?.id === troupeId) {
        void this.router.navigateByUrl('/departs-impro')
      }
    })
  }

  protected async openApplications(): Promise<void> {
    this.applicationsOpened.emit()
    const generation = ++this.previewGeneration
    const identity = this.auth.sessionIdentityVersion()
    this.previewIdentity.set(null)
    if (this.auth.sessionUser()?.id) {
      void fetch('/v1/advent/preview-capability', { credentials: 'include', cache: 'no-store' })
        .then(async response => response.ok && (await response.json()).productionPreview === true)
        .then(allowed => {
          if (allowed && generation === this.previewGeneration && identity === this.auth.sessionIdentityVersion()) {
            this.previewIdentity.set(identity)
          }
        })
        .catch(() => undefined)
    }
    await this.troupeMenu.refresh()
    const error = this.troupeMenu.error()
    if (error) this.snack.open(error, 'OK', { duration: 5000 })
  }

}
