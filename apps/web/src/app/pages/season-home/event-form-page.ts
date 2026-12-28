import { themedLogo } from '../../core/troupes/themed-logo'
import { NgComponentOutlet } from '@angular/common'
import { ChangeDetectorRef, Component, HostListener, Injector, OnDestroy, OnInit, inject, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar } from '@angular/material/snack-bar'
import { ActivatedRoute, Router } from '@angular/router'
import { firstValueFrom, Subscription } from 'rxjs'

import { AuthApiService } from '../../core/auth/auth-api.service'
import { parseAgendaFilterUuid } from '../../core/agenda/user-agenda-filters-storage'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'
import { resolveActorScope } from '../../core/analytics/organizer-analytics'
import { EventApiService, type EventResponse } from '../../core/events/event-api.service'
import { saisonEventPath, saisonWorkspacePath } from '../../core/navigation/troupe-routes'
import { UUID_IN_PATH_REGEX } from '../../core/navigation/url-slug'
import { OrganizerApiService, type MySeasonPermissions } from '../../core/permissions/organizer-api.service'
import { canEditSeasonEvents, canManageComposition, canManageEvents } from '../../core/permissions/organizer-permissions'
import { TroupeSeasonResolverService, type TroupeSeasonResolution } from '../../core/troupes/troupe-season-resolver.service'
import { ContextBreadcrumb } from '../../shared/context-breadcrumb/context-breadcrumb'
import { ConfirmDialog, type ConfirmDialogData } from '../seasons-list/confirm-dialog'
import { EVENT_FORM_PAGE_HOST, EventFormDialog, type EventFormDialogData, type EventFormPageHost } from './event-form-dialog'

type ResolvedSeason = Extract<TroupeSeasonResolution, { kind: 'resolved' }>

@Component({
  selector: 'app-event-form-page',
  imports: [NgComponentOutlet, ContextBreadcrumb, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './event-form-page.html',
  styleUrl: './event-form-page.scss',
})
export class EventFormPage implements OnInit, OnDestroy {
  protected readonly themedLogo = themedLogo
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly resolver = inject(TroupeSeasonResolverService)
  private readonly auth = inject(AuthApiService)
  private readonly organizers = inject(OrganizerApiService)
  private readonly events = inject(EventApiService)
  private readonly dialog = inject(MatDialog)
  private readonly snack = inject(MatSnackBar)
  private readonly analytics = inject(ProductAnalyticsService)
  private readonly injector = inject(Injector)
  private readonly cdr = inject(ChangeDetectorRef)
  private readonly outlet = viewChild(NgComponentOutlet)
  protected readonly formComponent = EventFormDialog
  protected readonly formInjector = signal<Injector | null>(null)
  protected readonly context = signal<ResolvedSeason | null>(null)
  protected readonly loading = signal(true)
  protected readonly error = signal('')
  private routeSub?: Subscription
  private request = 0
  private leaving = false
  private originalEvent: EventResponse | null = null
  private persistedEvent: EventResponse | null = null
  private permissions: MySeasonPermissions | null = null
  private platformAdmin = false

  ngOnInit(): void {
    this.routeSub = this.route.paramMap.subscribe(() => void this.load())
  }

  ngOnDestroy(): void {
    this.request++
    this.routeSub?.unsubscribe()
  }

  protected async load(): Promise<void> {
    const request = ++this.request
    this.loading.set(true)
    this.error.set('')
    this.formInjector.set(null)
    this.context.set(null)
    this.originalEvent = null
    this.persistedEvent = null
    this.leaving = false
    const params = this.route.snapshot.paramMap
    const eventRef = params.get('eventSlug')
    try {
      const [session, resolved] = await Promise.all([
        this.auth.ensureHatcastSession(),
        this.resolver.resolveSeasonInTroupe(params.get('troupeSlug') ?? '', params.get('seasonSlug') ?? ''),
      ])
      if (request !== this.request) return
      if (!session.ok || resolved.kind !== 'resolved') {
        this.error.set('Impossible de charger cette saison.')
        return
      }
      this.context.set(resolved)
      this.platformAdmin = session.data?.platformAdmin === true
      const { season, troupe } = resolved
      const options = { platformAdmin: this.platformAdmin }
      let data: EventFormDialogData
      if (!eventRef) {
        const result = await this.organizers.mySeasonPermissions(season.id)
        if (request !== this.request) return
        if (!result.ok || !result.data || !canEditSeasonEvents(result.data, options)) {
          this.error.set('Vous ne pouvez pas créer d’événement dans cette saison.')
          return
        }
        this.permissions = result.data
        const requestedKind = this.route.snapshot.queryParamMap.get('kind')
        if (requestedKind === 'SHOW' && troupe.spectaclesEnabled === false) {
          this.error.set('Le module Spectacles est désactivé dans ce groupe.')
          return
        }
        data = { mode: 'create', seasonId: season.id, troupeId: troupe.id, troupeSlug: troupe.slug,
          creationKind: requestedKind === 'EVENT' || troupe.spectaclesEnabled === false ? 'EVENT' : 'SHOW',
          canManageTroupe: this.platformAdmin || result.data.isTroupeAdmin,
          canManageEventTypes: this.platformAdmin || result.data.isTroupeAdmin,
          ...(troupe.spectaclesEnabled === false ? { spectaclesEnabled: false } : {}) }
      } else {
        const result = await this.events.getEventPage(season.id, eventRef, { tab: 'infos', bySlug: !UUID_IN_PATH_REGEX.test(eventRef) })
        if (request !== this.request) return
        if (!result.ok || !result.data) {
          this.error.set('Impossible de charger cet événement ou accès non autorisé.')
          return
        }
        const { event, permissions, organizers } = result.data
        this.permissions = permissions
        const eventOrganizer = permissions.eventOrganizerFor.includes(event.id)
        const booking = canManageEvents(permissions, options) || permissions.isSeasonOrganizer || eventOrganizer
        const composition = canManageComposition(permissions, event.id, options)
        const manageTroupe = this.platformAdmin || permissions.canManageMembers
        const manageOrganizers = permissions.canManageEventOrganizers || eventOrganizer
        if (event.archived || !(booking || composition || manageTroupe || manageOrganizers)) {
          this.error.set('Vous ne pouvez pas modifier cet événement.')
          return
        }
        this.originalEvent = event
        this.persistedEvent = event
        data = {
          mode: 'edit', seasonId: season.id, troupeId: troupe.id, troupeSlug: troupe.slug, event,
          canManagePublication: composition, canManageComposition: composition,
          canManageEvents: canEditSeasonEvents(permissions, options), canManageBooking: booking,
          canManageTroupe: manageTroupe, canManageEventTypes: this.platformAdmin || permissions.isTroupeAdmin, canManageEventOrganizers: manageOrganizers, organizers,
        }
      }
      const host: EventFormPageHost = {
        complete: event => this.complete(event),
        cancel: () => this.goBack(),
        persisted: event => { this.persistedEvent = event },
      }
      this.formInjector.set(Injector.create({ parent: this.injector, providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: EVENT_FORM_PAGE_HOST, useValue: host },
      ] }))
    } catch {
      if (request === this.request) this.error.set('Impossible de charger le formulaire. Réessayez.')
    } finally {
      if (request === this.request) {
        this.loading.set(false)
        this.cdr.markForCheck()
      }
    }
  }

  protected goBack(): void {
    const query = this.route.snapshot.queryParamMap
    if (!this.persistedEvent && !this.route.snapshot.paramMap.get('eventSlug') && query.get('returnTo') === 'agenda') {
      void this.router.navigate(['/agenda'], {
        queryParams: {
          ...(query.get('returnView') === 'history' ? { view: 'history' } : {}),
          troupeId: parseAgendaFilterUuid(query.get('returnTroupeId')),
          seasonId: parseAgendaFilterUuid(query.get('returnSeasonId')),
        },
        replaceUrl: true,
      })
      return
    }
    const context = this.context()
    if (!context) { void this.router.navigate(['/troupes']); return }
    const event = this.persistedEvent
    const path = event ? saisonEventPath(context.troupe.slug, context.season.slug, event.slug || event.id)
      : saisonWorkspacePath(context.troupe.slug, context.season.slug)
    void this.router.navigate(path, { queryParams: event ? this.returnTab() : this.returnView(), replaceUrl: true })
  }

  private returnTab(): { tab?: string } {
    const tab = this.route.snapshot.queryParamMap.get('returnTab')
    return tab && ['dispos', 'equipe', 'activite'].includes(tab) ? { tab } : {}
  }

  private returnView(): { view?: string } {
    const view = this.route.snapshot.queryParamMap.get('returnView')
    return view && ['agenda', 'history', 'stats'].includes(view) ? { view } : {}
  }

  private complete(event: EventResponse): void {
    const context = this.context()
    if (!context) return
    const before = this.originalEvent
    this.persistedEvent = event
    this.leaving = true
    if (before && before.templateType !== event.templateType && canManageComposition(this.permissions, event.id, { platformAdmin: this.platformAdmin })) {
      this.analytics.captureCompositionMutation({
        ...this.analytics.eventContext(event.id, context.season.id, context.troupe.id),
        actor_scope: resolveActorScope(this.permissions, event.id, { platformAdmin: this.platformAdmin }),
      }, { action: 'slot', outcome: 'succeeded' })
    }
    const message = !before ? event.participationMode === 'INFORMATION' ? 'Annonce créée.' : 'Événement créé.'
      : before.availabilityOpenedAt && !event.availabilityOpenedAt ? 'Spectacle remis en brouillon.'
        : !before.availabilityOpenedAt && event.availabilityOpenedAt ? event.participationMode === 'INFORMATION' ? 'Annonce publiée.' : event.eventNature === 'SHOW' || !event.eventNature ? 'Spectacle publié.' : 'Événement publié.'
          : 'Spectacle mis à jour.'
    this.snack.open(message, 'OK', { duration: 4000 })
    void this.router.navigate(saisonEventPath(context.troupe.slug, context.season.slug, event.slug || event.id), {
      queryParams: before ? this.returnTab() : {}, replaceUrl: true,
    })
  }

  private form(): EventFormDialog | null {
    return this.outlet()?.componentInstance as EventFormDialog | null ?? null
  }

  canLeaveEditor(): boolean | Promise<boolean> {
    if (this.leaving) return true
    const form = this.form()
    if (form?.isSubmitting()) return false
    if (!form?.hasUnsavedChanges()) return true
    return firstValueFrom(this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: { title: 'Quitter le formulaire ?', message: 'Les modifications non enregistrées seront perdues.', confirmLabel: 'Quitter' },
      width: 'min(100vw - 2rem, 28rem)',
    }).afterClosed()).then(answer => answer === true)
  }

  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (!this.leaving && (this.form()?.hasUnsavedChanges() || this.form()?.isSubmitting())) {
      event.preventDefault()
      event.returnValue = ''
    }
  }
}
