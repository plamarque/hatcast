import { TroupeTabs } from '../../shared/troupe-tabs'
import { NgTemplateOutlet } from '@angular/common'
import { GoogleCalendarApiService } from '../../core/calendar/google-calendar-api.service'
import { themedLogo } from '../../core/troupes/themed-logo'
import { Component, computed, inject, OnDestroy, OnInit, signal, TemplateRef, viewChild } from '@angular/core'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatListModule } from '@angular/material/list'
import { MatSlideToggle, MatSlideToggleModule } from '@angular/material/slide-toggle'
import { MatDialog, MatDialogModule } from '@angular/material/dialog'
import { TroupeApiService, type TroupeListItem } from '../../core/troupes/troupe-api.service'
import { TroupeEditDialog, type TroupeEditDialogData } from '../troupe-hub/troupe-edit-dialog'
import { ActivatedRoute, Router } from '@angular/router'
import { Subscription } from 'rxjs'
import { distinctUntilChanged, map } from 'rxjs/operators'

import { AuthApiService } from '../../core/auth/auth-api.service'
import { MemberInboxBadgeService } from '../../core/inbox/member-inbox-badge.service'
import { rememberCurrentUrlForPostLogin } from '../../core/navigation/auth-redirect.helper'
import {
  troupeHubPath,
  troupesListPath,
} from '../../core/navigation/troupe-routes'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { ContextBreadcrumb } from '../../shared/context-breadcrumb/context-breadcrumb'
import { TroupeCategoriesTab } from './troupe-categories-tab'
import { TroupeDrawFormulasTab } from './troupe-draw-formulas-tab'

import { TroupeRolesTab } from './troupe-roles-tab'

import { TroupeEventTypesTab } from './troupe-event-types-tab'

import { TroupeDrawSettingsTab } from './troupe-draw-settings-tab'

const DRAW_TAB = 'draw'
const TYPES_TAB = 'types'
const ROLES_TAB = 'roles'
const CATEGORIES_TAB = 'categories'
const FORMULAS_TAB = 'formulas'
const FORMATS_TAB = 'formats'
const GENERAL_TAB = 'general'
const HOME_TAB = 'home'
const SECTIONS = ['calendar', HOME_TAB, GENERAL_TAB, TYPES_TAB, CATEGORIES_TAB, FORMATS_TAB, ROLES_TAB, FORMULAS_TAB]
const SHOW_SECTIONS = [FORMATS_TAB, ROLES_TAB, FORMULAS_TAB]

@Component({
  selector: 'app-troupe-settings',
  imports: [
    TroupeTabs,
    NgTemplateOutlet,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatButtonModule, MatIconModule, MatListModule, MatSlideToggleModule, MatDialogModule,
    ContextBreadcrumb,
    TroupeCategoriesTab,
    TroupeDrawFormulasTab,
    TroupeRolesTab,
    TroupeEventTypesTab,
    TroupeDrawSettingsTab,
  ],
  templateUrl: './troupe-settings.html',
  styleUrl: './troupe-settings.scss',
})
export class TroupeSettings implements OnDestroy, OnInit {
  private readonly auth = inject(AuthApiService)
  private readonly troupeContext = inject(TroupeContextService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly snack = inject(MatSnackBar)
  private readonly api = inject(TroupeApiService)
  private readonly dialog = inject(MatDialog)
  private readonly inbox = inject(MemberInboxBadgeService)
  private readonly pollsConfirmation = viewChild.required<TemplateRef<boolean>>('pollsConfirmation')
  private readonly moduleConfirmation = viewChild.required<TemplateRef<boolean>>('moduleConfirmation')
  private routeSubscription = Subscription.EMPTY
  private loadRequestId = 0

  protected readonly loading = signal(true)
  protected readonly loadedTroupe = signal<TroupeListItem | null>(null)
  protected readonly troupeId = signal<string | null>(null)
  protected readonly troupeName = signal<string | null>(null)
  protected readonly troupeSlug = signal<string | null>(null)
  private readonly logoSource = signal<{ logoUrl?: string | null; darkLogoUrl?: string | null } | null>(null)
  protected readonly troupeLogoUrl = () => themedLogo(this.logoSource())
  protected readonly isTroupeAdmin = signal(false)
  protected readonly platformAdmin = signal(false)
  protected readonly activeTab = signal(HOME_TAB)
  protected readonly spectaclesEnabled = signal(true)
  private readonly calendarApi = inject(GoogleCalendarApiService)
  protected readonly calendarEnabled = signal(false)
  protected readonly sharingEnabled = signal(false)
  protected readonly sharingReady = signal(false)
  protected readonly syncState = signal<string | undefined>(undefined)
  protected readonly calendarWriter = signal<string | null>(null)
  protected readonly adventEnabled = signal<boolean | null>(null)
  protected readonly pollsEnabled = signal(true)
  protected readonly improEnabled = signal(false)
  protected readonly moduleSaving = signal(false)
  protected readonly isAssociation = signal(false)
  protected readonly currentSection = computed(() => {
    const section = this.activeTab()
    if (section === 'calendar' && (!this.isTroupeAdmin() || !this.calendarEnabled())) return HOME_TAB
    return !this.spectaclesEnabled() && SHOW_SECTIONS.includes(section) ? HOME_TAB : section
  })

  protected readonly canManageTroupe = computed(
    () => this.isTroupeAdmin() || this.platformAdmin(),
  )

  protected readonly showBreadcrumb = computed(
    () =>
      !!this.troupeName()?.trim() &&
      !!this.troupeSlug()?.trim() &&
      !this.loading(),
  )

  async ngOnInit(): Promise<void> {
    const session = await this.auth.ensureHatcastSession()
    if (!session.ok) {
      rememberCurrentUrlForPostLogin(this.router)
      await this.router.navigate(['/connexion'], { replaceUrl: true })
      return
    }
    this.platformAdmin.set(session.data?.platformAdmin === true)

    const params = this.route.snapshot.queryParamMap
    if (params?.get('tab') === 'archives') {
      await this.router.navigate(troupeHubPath(this.route.snapshot.paramMap.get('slug')!), {
        queryParams: { onglet: 'spectacles', vue: 'archives', archive: params.get('archive') },
        replaceUrl: true,
      })
      return
    }

    this.routeSubscription = new Subscription()
    this.routeSubscription.add(
      this.route.paramMap
        .pipe(
          map((p) => p.get('slug') ?? ''),
          distinctUntilChanged(),
        )
        .subscribe((slug) => {
          void this.loadPage(slug)
        }),
    )
    this.routeSubscription.add(
      this.route.queryParamMap
        .pipe(
          map((q) => q.get('tab')?.trim() || (q.has('calendar') ? 'calendar' : HOME_TAB)),
          distinctUntilChanged(),
        )
        .subscribe((tab) => {
          this.activeTab.set(tab === DRAW_TAB ? FORMULAS_TAB : SECTIONS.includes(tab) ? tab : HOME_TAB)
        }),
    )
  }

  ngOnDestroy(): void {
    this.routeSubscription.unsubscribe()
  }

  protected openSection(section: string): void {
    this.activeTab.set(section)
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: section === HOME_TAB ? null : section, calendar: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
  }

  protected editIdentity(): void {
    const troupe = this.loadedTroupe()
    if (!troupe || !this.canManageTroupe()) return
    this.dialog.open<TroupeEditDialog, TroupeEditDialogData, TroupeListItem>(TroupeEditDialog, { data: { troupe }, width: 'min(100vw - 2rem, 28rem)' })
      .afterClosed().subscribe(updated => {
        if (!updated || updated.id !== this.troupeId()) return
        this.loadedTroupe.set(updated)
        this.troupeName.set(updated.name)
        this.logoSource.set(updated)
        void this.troupeContext.reloadAndSelect(updated.id)
      })
  }

  protected async changeSpectacles(toggle: MatSlideToggle, enabled: boolean): Promise<void> {
    toggle.checked = this.spectaclesEnabled()
    if (this.moduleSaving() || enabled === this.spectaclesEnabled() || !this.canManageTroupe()) return
    const id = this.troupeId()
    if (!id) return
    if (!enabled) {
      const confirmed = await new Promise<boolean>(resolve => this.dialog.open(this.moduleConfirmation(), { width: '28rem' })
        .afterClosed().subscribe(value => resolve(value === true)))
      if (!confirmed || id !== this.troupeId()) return
    }
    this.moduleSaving.set(true)
    const result = await this.api.updateSpectaclesModule(id, enabled)
    this.moduleSaving.set(false)
    if (id !== this.troupeId()) return
    if (!result.ok || !result.data) {
      this.snack.open('Impossible de modifier le module Spectacles.', 'OK', { duration: 5000 })
      return
    }
    this.spectaclesEnabled.set(result.data.enabled)
    this.troupeContext.updateSpectaclesState(id, result.data.enabled)
    if (!result.data.enabled && SHOW_SECTIONS.includes(this.activeTab())) this.openSection(HOME_TAB)
    this.snack.open(result.data.enabled ? 'Spectacles activé' : 'Spectacles désactivé', 'OK', { duration: 3000 })
  }

  protected async changeCalendar(toggle: MatSlideToggle, enabled: boolean): Promise<void> {
    toggle.checked = this.calendarEnabled()
    const id = this.troupeId()
    if (!id || this.moduleSaving() || !this.canManageTroupe()) return
    this.moduleSaving.set(true)
    const result = await this.api.googleCalendarModule(id, enabled)
    this.moduleSaving.set(false)
    if (id !== this.troupeId()) return
    if (!result.ok || !result.data) {
      this.snack.open('Impossible de modifier le module Google Agenda.', 'OK', { duration: 5000 })
      return
    }
    this.calendarEnabled.set(result.data.enabled)
    this.calendarWriter.set(result.data.writerAccount ?? null)
    this.sharingEnabled.set(result.data.sharingEnabled === true)
    this.sharingReady.set(result.data.sharingReady === true)
    this.syncState.set(result.data.syncState)
    toggle.checked = result.data.enabled
    this.openSection(result.data.enabled ? 'calendar' : HOME_TAB)
  }

  protected async retryCalendar(): Promise<void> {
    const id = this.troupeId()
    if (!id || this.moduleSaving()) return
    this.moduleSaving.set(true)
    const state = await this.calendarApi.retry(id)
    this.moduleSaving.set(false)
    if (id === this.troupeId()) this.syncState.set(state)
  }

  protected async authorizeCalendar(): Promise<void> {
    const id = this.troupeId()
    if (!id || this.moduleSaving()) return
    this.moduleSaving.set(true)
    if (!await this.calendarApi.connect(id, true)) {
      this.moduleSaving.set(false)
      this.snack.open('Autorisation Google Agenda indisponible.', 'OK', { duration: 5000 })
    }
  }

  protected async changeAdvent(toggle: MatSlideToggle, enabled: boolean): Promise<void> {
    const id = this.troupeId()
    const previous = this.adventEnabled()
    toggle.checked = previous === true
    if (!id || previous === null || !this.isTroupeAdmin() || this.moduleSaving() || previous === enabled) return
    this.moduleSaving.set(true)
    const result = await this.api.adventModule(id, enabled)
    this.moduleSaving.set(false)
    if (id !== this.troupeId()) return
    if (!result.ok || !result.data) {
      this.snack.open('Impossible de modifier le module Avent.', 'OK', { duration: 5000 })
      return
    }
    this.adventEnabled.set(result.data.enabled)
    this.snack.open(result.data.enabled ? 'Avent activé' : 'Avent désactivé', 'OK', { duration: 3000 })
  }

  protected async changeImpro(toggle: MatSlideToggle, enabled: boolean): Promise<void> {
    toggle.checked = this.improEnabled()
    const id = this.troupeId()
    if (!id || !this.isTroupeAdmin() || this.moduleSaving() || enabled === this.improEnabled()) return
    this.moduleSaving.set(true)
    const result = await this.api.updateImproModule(id, enabled)
    this.moduleSaving.set(false)
    if (id !== this.troupeId()) return
    if (!result.ok || !result.data) {
      this.snack.open('Impossible de modifier Départs d’impro.', 'OK', { duration: 5000 })
      return
    }
    this.improEnabled.set(result.data.enabled)
    this.troupeContext.updateImproState(id, result.data.enabled)
  }

  protected async changePolls(toggle: MatSlideToggle, enabled: boolean): Promise<void> {
    toggle.checked = this.pollsEnabled()
    if (this.moduleSaving() || enabled === this.pollsEnabled() || !this.canManageTroupe()) return
    const id = this.troupeId()
    if (!id) return
    if (!enabled) {
      const confirmed = await new Promise<boolean>(resolve => this.dialog.open(this.pollsConfirmation(), { width: '28rem' })
        .afterClosed().subscribe(value => resolve(value === true)))
      if (!confirmed || id !== this.troupeId()) return
    }
    this.moduleSaving.set(true)
    const result = await this.api.updatePollsModule(id, enabled)
    this.moduleSaving.set(false)
    if (id !== this.troupeId()) return
    if (!result.ok || !result.data) {
      this.snack.open('Impossible de modifier le module Sondages.', 'OK', { duration: 5000 })
      return
    }
    this.pollsEnabled.set(result.data.enabled)
    this.troupeContext.updatePollsState(id, result.data.enabled)
    void this.inbox.refresh({ force: true, preserveBadgeOnError: true })
    this.snack.open(result.data.enabled ? 'Sondages activé' : 'Sondages désactivé', 'OK', { duration: 3000 })
  }

  private async loadPage(troupeSlug: string): Promise<void> {
    const requestId = ++this.loadRequestId
    this.loading.set(true)
    this.troupeSlug.set(null)

    const loaded = await this.troupeContext.load()
    if (requestId !== this.loadRequestId) return

    if (!loaded) {
      this.loading.set(false)
      this.snack.open('Impossible de charger vos troupes.', 'OK', { duration: 6000 })
      await this.router.navigate(troupesListPath())
      return
    }

    if (!troupeSlug) {
      this.loading.set(false)
      await this.router.navigate(troupesListPath())
      return
    }

    const troupe = await this.troupeContext.resolveTroupeBySlug(troupeSlug)
    if (requestId !== this.loadRequestId) return

    if (!troupe) {
      this.loading.set(false)
      this.snack.open('Troupe introuvable.', 'OK', { duration: 6000 })
      await this.router.navigate(troupesListPath())
      return
    }

    this.troupeContext.selectTroupe(troupe.id)
    const isTroupeAdmin = troupe.membership.baselineRole === 'TROUPE_ADMIN'
    const canManage = isTroupeAdmin || this.platformAdmin()

    this.loadedTroupe.set(troupe)
    this.troupeId.set(troupe.id)
    this.troupeName.set(troupe.name)
    this.troupeSlug.set(troupe.slug)
    this.logoSource.set(troupe)
    this.isTroupeAdmin.set(isTroupeAdmin)
    this.spectaclesEnabled.set(troupe.spectaclesEnabled !== false)
    this.pollsEnabled.set(troupe.pollsEnabled !== false)
    this.improEnabled.set(troupe.improEnabled === true)
    this.adventEnabled.set(null)
    if (isTroupeAdmin) {
      void this.api.adventModule(troupe.id).then(result => {
        if (requestId === this.loadRequestId && result.ok && result.data) {
          this.adventEnabled.set(result.data.enabled)
        }
      })
    }
    this.calendarEnabled.set(troupe.googleCalendarEnabled === true)
    this.calendarWriter.set(null)
    this.sharingEnabled.set(false)
    this.sharingReady.set(false)
    this.syncState.set(undefined)
    if (this.calendarEnabled() && isTroupeAdmin) {
      const status = await this.api.googleCalendarModule(troupe.id)
      if (this.troupeId() === troupe.id && status.ok && status.data) {
        this.calendarEnabled.set(status.data.enabled)
        this.calendarWriter.set(status.data.writerAccount ?? null)
        this.sharingEnabled.set(status.data.sharingEnabled === true)
        this.sharingReady.set(status.data.sharingReady === true)
        this.syncState.set(status.data.syncState)
      }
    }
    this.isAssociation.set(troupe.creationProfile === 'ASSOCIATION')
    this.loading.set(false)

    if (!canManage) {
      this.snack.open('Accès non autorisé', 'OK', { duration: 5000 })
      await this.router.navigate(troupeHubPath(troupe.slug))
    }
  }
}
