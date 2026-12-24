import { parisInstant } from '../../core/events/paris-civil-time'
import { afterNextRender, ChangeDetectorRef, Component, ElementRef, inject, Injectable, Injector, OnDestroy, OnInit, output, viewChild } from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { InjectionToken } from '@angular/core'
import { Subscription } from 'rxjs'
import {
  type AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  type ValidationErrors,
  type ValidatorFn,
  Validators,
} from '@angular/forms'
import { MatButtonModule } from '@angular/material/button'
import { MatCheckboxModule } from '@angular/material/checkbox'
import { MatChipsModule } from '@angular/material/chips'
import { OrganizerApiService, type OrganizerResponse } from '../../core/permissions/organizer-api.service'
import { EventOrganizersDialog, type EventOrganizersDialogData } from '../event-detail/event-organizers-dialog'
import { TroupeCategoriesDialog } from '../troupe-settings/troupe-categories-dialog'
import { MatSlideToggleModule } from '@angular/material/slide-toggle'
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog'
import { DateAdapter, NativeDateAdapter } from '@angular/material/core'
import { HatcastDialogDismiss } from '../../shared/dialog-chrome/hatcast-dialog-dismiss'
import { MatDatepickerModule } from '@angular/material/datepicker'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatIconModule } from '@angular/material/icon'
import { MatSelectModule } from '@angular/material/select'
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete'
import { MatTooltipModule } from '@angular/material/tooltip'
import { TroupeApiService, type TroupeCategory } from '../../core/troupes/troupe-api.service'
import { ACTIVITY_PRESENTATION, EVENT_NATURES, EVENT_NATURE_LABELS, EVENT_NATURE_ICONS, eventTypeChoices, type GroupEventTypeCatalog, type EventNature, type GroupRoleCatalog, type RoleKey, groupRoleKeys, ROLE_COUNT_MAX, typeNature, getEventTypeIcon, getEventTypeLabel } from '../../core/events/event-types'
import { buildEventCategoryOptions } from '../event-detail/event-category.constants'
import { EventTypeRolesDialog, type EventTypeRolesDialogData, type EventTypeRolesDialogResult } from '../event-detail/event-type-roles-dialog'
import { roleEmoji } from '../../shared/event-roles/event-roles'
import { MatInputModule } from '@angular/material/input'

import {
  type EventResponse,
  type EventSchedule,
  type UpdateEventBody,
  EventApiService,
} from '../../core/events/event-api.service'
import {
  ConfirmDialog,
  type ConfirmDialogData,
} from '../seasons-list/confirm-dialog'
import { MatDialog } from '@angular/material/dialog'

import type { PublicListing } from '../../core/events/event-api.service'

export interface EventFormPageHost {
  complete(event: EventResponse): void
  cancel(): void
  persisted(event: EventResponse): void
}

export const EVENT_FORM_PAGE_HOST = new InjectionToken<EventFormPageHost>('EVENT_FORM_PAGE_HOST')

export interface EventFormDialogData {
  mode: 'create' | 'edit'
  publicListing?: true
  seasonId: string
  event?: EventResponse
  /** Peut publier / remettre en brouillon (organisateur spectacle ou admin). */
  canManagePublication?: boolean
  canManageEvents?: boolean
  canManageBooking?: boolean
  canManageComposition?: boolean
  troupeId?: string
  troupeSlug?: string
  spectaclesEnabled?: boolean
  creationKind?: 'SHOW' | 'EVENT'
  canManageEventTypes?: boolean
  canManageTroupe?: boolean
  canManageEventOrganizers?: boolean
  organizers?: OrganizerResponse[] | null
}

/** Instant ISO → date (midi local) + heure/minute locales. */
export function parseStartsAt(iso: string): { date: Date; hour: number; minute: number } {
  const d = new Date(iso)
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0)
  return { date, hour: d.getHours(), minute: d.getMinutes() }
}

function civilDateForPicker(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(0)
  date.setFullYear(year, month - 1, day)
  date.setHours(12, 0, 0, 0)
  return date
}

function civilDate(date: Date): string {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function legacyParisStart(iso: string): { date: Date; time: string } {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)!.value
  return {
    date: civilDateForPicker([part('year'), part('month'), part('day')].join('-')),
    time: formatStartTime(Number(part('hour')), Number(part('minute'))),
  }
}

/** Parse the same French civil dates as the datepicker displays. */
@Injectable()
class EventFormDateAdapter extends NativeDateAdapter {
  override parse(value: unknown): Date | null {
    if (typeof value !== 'string') return super.parse(value)
    const input = value.trim()
    if (!input) return null

    const french = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input)
    const iso = french
      ? [french[3], french[2].padStart(2, '0'), french[1].padStart(2, '0')].join('-')
      : input
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return this.invalid()
    const date = civilDateForPicker(iso)
    return date.getFullYear() > 0 && civilDate(date) === iso ? date : this.invalid()
  }
}

function parisDateTimeInput(iso: string): string {
  const value = legacyParisStart(iso)
  return `${civilDate(value.date)}T${value.time}`
}

/** Resolve a Paris civil minute, choosing the first occurrence at a DST overlap. */
function parisDateTimeIso(date: Date, time: string): string | null {
  return parisInstant(civilDate(date), time)?.toISOString() ?? null
}

/** Date locale + heure/minute → instant ISO. */
export function buildStartsAtIso(date: Date, hour: number, minute: number): string {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute, 0, 0).toISOString()
}

/** Heure/minute → chaîne `HH:mm` (24 h) pour ngx-mat-timepicker. */
export function formatStartTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** Minuit local : heure non précisée (comparaisons de date uniquement, non affichée). */
export const UNSPECIFIED_START_TIME_PARTS = { hour: 0, minute: 0 } as const

export function isUnspecifiedStartTime(hour: number, minute: number): boolean {
  return hour === 0 && minute === 0
}

/** Valeur du champ heure : vide si 00:00 (non précisée). */
export function startTimeForForm(hour: number, minute: number): string {
  return isUnspecifiedStartTime(hour, minute) ? '' : formatStartTime(hour, minute)
}

/** `HH:mm` (24 h) → heure/minute ; `null` si invalide. */
export function parseStartTime(value: string): { hour: number; minute: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const hour = Number(m[1])
  const minute = Number(m[2])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return { hour, minute }
}

/** Champ vide → 00:00 ; sinon parse (appeler seulement si le contrôle est valide). */
export function resolveStartTimeParts(value: string): { hour: number; minute: number } {
  const trimmed = value.trim()
  if (!trimmed) {
    return { ...UNSPECIFIED_START_TIME_PARTS }
  }
  const parsed = parseStartTime(trimmed)
  if (!parsed) {
    throw new Error('resolveStartTimeParts: invalid startTime')
  }
  return parsed
}

function startTimeValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = typeof control.value === 'string' ? control.value.trim() : ''
    if (!value) return null
    return parseStartTime(value) ? null : { invalidStartTime: true }
  }
}

function bookingUrlValidator(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value.trim()
  if (!value) return null
  if (!/^https?:\/\/[^/\s]/i.test(value) || /[\s\\]/.test(value)) return { invalidBookingUrl: true }
  try {
    return new URL(value).hostname ? null : { invalidBookingUrl: true }
  } catch {
    return { invalidBookingUrl: true }
  }
}

@Component({
  selector: 'app-event-form-dialog',
  providers: [{ provide: DateAdapter, useClass: EventFormDateAdapter }],
  imports: [
    ReactiveFormsModule,
    NgTemplateOutlet,
    HatcastDialogDismiss,
    MatButtonModule,
    MatChipsModule,
    MatCheckboxModule,
    MatSlideToggleModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatAutocompleteModule,
    MatTooltipModule,
  ],
  templateUrl: './event-form-dialog.html',
  styleUrl: './event-form-dialog.scss',
})
export class EventFormDialog implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder)
  private readonly changeDetector = inject(ChangeDetectorRef)
  private formChangeSub?: Subscription
  private initialSchedule?: EventSchedule
  private initialPublicStart?: string
  private initialPublicEnd?: string
  private readonly api = inject(EventApiService)
  private readonly troupeApi = inject(TroupeApiService)
  private readonly organizerApi = inject(OrganizerApiService)
  private readonly dialog = inject(MatDialog)
  private readonly ref = inject(MatDialogRef<EventFormDialog, EventResponse | PublicListing | boolean | undefined>, { optional: true })
  protected readonly pageHost = inject(EVENT_FORM_PAGE_HOST, { optional: true })
  private choicesDirty = false

  protected markChoicesDirty(): void { this.choicesDirty = true }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.choicesDirty || this.publishDraft || this.revertToDraft || !!this.wishQuery.trim() || !!this.renamingWishKey
  }

  isSubmitting(): boolean { return this.saving || this.organizerSaving }

  protected get formTitle(): string {
    if (this.data.publicListing) return 'Informations pour le site public'
    if (!this.pageHost) return this.data.mode === 'create' ? 'Nouvel événement' : this.data.event?.participationMode === 'INFORMATION' ? 'Modifier l’annonce' : this.data.event?.eventNature && this.data.event.eventNature !== 'SHOW' ? 'Modifier l’événement' : 'Modifier le spectacle'
    const nature = this.data.mode === 'create' ? this.selectedNature : this.editingNature
    const name = nature === 'STAGE' ? 'stage' : nature === 'TRAINING' ? 'entraînement' : nature === 'ANNOUNCEMENT' ? 'annonce' : nature === 'EVENT' ? 'événement' : 'spectacle'
    return this.data.mode === 'create' ? `Créer ${name === 'annonce' ? 'une annonce' : 'un ' + name}` : `Modifier ${name === 'annonce' || name === 'entraînement' || name === 'événement' ? 'l’' : 'le '}${name}`
  }

  protected changeTemplate(type: string): void {
    if (type !== this.selectedTemplate) {
      this.draftWishes = this.draftWishes.map(wish => ({ ...wish, addToType: false, typeCapacity: null }))
      for (const wish of this.draftWishes) this.invalidWishCapacities.delete(`${wish.key}-type`)
    }
    this.selectedTemplate = type
    this.markChoicesDirty()
  }

  private closeWithEvent(event: EventResponse): void {
    if (this.pageHost) this.pageHost.complete(event)
    else this.ref?.close(event)
  }
  protected readonly data = inject<EventFormDialogData>(MAT_DIALOG_DATA)
  readonly organizersChanged = output<void>()
  readonly categoriesChanged = output<void>()
  protected organizers: OrganizerResponse[] = []
  protected organizersLoading = false
  protected organizerSaving = false
  protected organizersError = ''

  protected typeCatalog: GroupEventTypeCatalog | undefined = this.data.event?.eventTypeCatalog
  protected typesLoading = false
  protected typesError = ''
  protected readonly agendaNatures = EVENT_NATURES.filter(nature => nature !== 'SHOW')
  protected readonly compactCreate = this.data.mode === 'create' && !this.data.publicListing && !this.pageHost
  private readonly injector = inject(Injector)
  private readonly details = viewChild.required<ElementRef<HTMLElement>>('details')
  protected detailsOpen = false

  protected toggleDetails(): void {
    const { endDate, endTime, description, bookingUrl } = this.form.controls
    if (this.detailsOpen && [endDate, endTime, description, bookingUrl].some(control => control.invalid)) {
      this.formError = 'Corrige les détails avant de les masquer.'
      return
    }
    this.detailsOpen = !this.detailsOpen
    if (this.detailsOpen) {
      afterNextRender(() => this.details().nativeElement.scrollIntoView?.({ block: 'nearest' }), { injector: this.injector })
    }
  }

  protected readonly natureLabels = EVENT_NATURE_LABELS
  protected readonly natureIcons = EVENT_NATURE_ICONS
  protected get eventChoice(): string {
    if (this.selectedNature !== 'SHOW') return this.selectedTemplate === 'custom' ? this.selectedNature : 'type:' + this.selectedTemplate
    if (!this.data.troupeId) return 'SHOW'
    return this.selectedTemplate ? 'show:' + this.selectedTemplate : ''
  }
  protected typeOptions(nature: string): string[] {
    if (this.typesLoading || this.typesError || !this.typeCatalog) return []
    return eventTypeChoices(this.typeCatalog, undefined, nature)
  }
  protected get showTypeOptions(): string[] { return this.data.spectaclesEnabled === false ? [] : this.typeOptions('SHOW').filter(key => key !== 'survey') }
  protected get ordinaryTypeOptions(): string[] {
    return [...new Set(EVENT_NATURES.filter(nature => nature !== 'SHOW').flatMap(nature => this.typeOptions(nature)))].filter(key => key !== 'custom')
  }
  protected chooseCreationTemplate(type: string): void {
    if (this.data.creationKind === 'SHOW') {
      this.selectedTemplate = type
      this.loadShowNeeds()
      this.markChoicesDirty()
      return
    }
    this.selectedTemplate = type
    this.selectedParticipationMode = Object.values(this.typeCatalog?.[type]?.roleSlots ?? {}).some(count => count > 0) ? 'AVAILABILITY' : 'INFORMATION'
    this.onNatureChange('EVENT')
  }
  protected get showNeedCount(): number {
    return Object.values(this.roleNeeds).reduce((sum, count) => sum + count, 0)
  }
  private loadShowNeeds(): void {
    this.roleNeeds = Object.fromEntries(Object.entries(this.typeCatalog?.[this.selectedTemplate]?.roleSlots ?? {}).filter(([key, count]) => count > 0 && !this.roleCatalog?.[key]?.archived))
    if (!this.roleCatalog && !this.rolesLoading) void this.loadRoles()
  }
  protected editShowNeeds(): void {
    if (!this.roleCatalog || this.rolesLoading || this.rolesError || this.saving) return
    this.dialog.open<EventTypeRolesDialog, EventTypeRolesDialogData, EventTypeRolesDialogResult>(EventTypeRolesDialog, {
      width: '26rem', maxWidth: 'calc(100vw - 2rem)',
      data: { seasonId: this.data.seasonId, templateType: this.selectedTemplate, roleSlots: this.roleNeeds,
        roleCatalog: this.roleCatalog, eventTypeCatalog: this.typeCatalog, creation: true },
    }).afterClosed().subscribe(result => {
      if (!result?.roleSlots) return
      this.roleNeeds = result.roleSlots
      this.markChoicesDirty()
      this.changeDetector.markForCheck()
    })
  }
  protected get canAddChoiceToType(): boolean {
    return this.data.canManageEventTypes === true && this.selectedTemplate !== 'custom' &&
      !!this.typeCatalog?.[this.selectedTemplate] && !this.typeCatalog[this.selectedTemplate].archived &&
      typeNature(this.typeCatalog, this.selectedTemplate) !== 'SHOW'
  }
  protected get hasLegacySurvey(): boolean { return this.data.spectaclesEnabled !== false && this.typeOptions('SHOW').includes('survey') }
  protected onEventChoiceChange(choice: string): void {
    this.markChoicesDirty()
    if (choice.startsWith('show:') || choice.startsWith('type:')) {
      this.selectedTemplate = choice.slice(5)
      this.onNatureChange(typeNature(this.typeCatalog, this.selectedTemplate))
    } else {
      this.selectedTemplate = choice === 'SHOW' ? 'cabaret' : 'custom'
      this.onNatureChange(choice)
    }
  }
  protected get editingNature(): EventNature { return (this.data.event?.eventNature ?? 'SHOW') as EventNature }
  protected get templateOrder(): string[] {
    const current = this.data.mode === 'edit' ? this.initialTemplate : undefined
    if (this.editingNature === 'EVENT') return [...new Set([...this.ordinaryTypeOptions, ...(current && current !== 'custom' && this.typeCatalog?.[current] ? [current] : [])])]
    const types = eventTypeChoices(this.typeCatalog, current, this.editingNature)
    return this.editingNature !== 'SHOW' ? [...new Set([...types, ...eventTypeChoices(this.typeCatalog, current, 'EVENT')])] : types
  }
  protected async loadTypes(): Promise<void> {
    if (!this.data.troupeId) return
    this.typesLoading = true
    this.typesError = ''
    try {
      const result = await this.troupeApi.listEventTypes(this.data.troupeId)
      if (!result.ok || !result.data) {
        this.typesError = 'Impossible de charger les types.'
        return
      }
      this.typeCatalog = result.data
      if (this.selectedNature === 'SHOW') {
        const options = eventTypeChoices(this.typeCatalog, undefined, 'SHOW').filter(key => key !== 'survey')
        this.selectedTemplate = options.includes('cabaret') ? 'cabaret' : options[0] ?? ''
        if (this.data.creationKind === 'SHOW') this.loadShowNeeds()
      }
    } catch {
      this.typesError = 'Impossible de charger les types.'
    } finally {
      this.typesLoading = false
      this.changeDetector.markForCheck()
    }
  }
  protected showTypeIcon(type: string): string {
    const icon = getEventTypeIcon(type)
    return icon === '❓' ? '🎭' : icon
  }
  protected getEventTypeLabel(type: string): string { return getEventTypeLabel(type, this.typeCatalog) }
  protected readonly activityPresentation = ACTIVITY_PRESENTATION
  protected selectedNature: string = this.data.creationKind ?? (this.data.spectaclesEnabled === false ? "EVENT" : "SHOW")
  protected selectedParticipationMode = "INFORMATION"
  protected roleCatalog: GroupRoleCatalog | undefined = this.data.event?.roleCatalog
  protected roleNeeds: Record<string, number> = {}
  protected roleCapacities: Record<string, number> = {}
  protected rolesLoading = false
  protected rolesError = ''
  protected readonly maxRoleCount = ROLE_COUNT_MAX
  protected wishQuery = ''
  protected wishPickerOpen = false
  private readonly wishInput = viewChild<ElementRef<HTMLInputElement>>('wishInput')
  protected draftWishes: Array<{ key: string; label: string; capacity: number | null; reusable: boolean; addToType?: boolean; typeCapacity?: number | null }> = []
  protected reusableWishKeys: string[] = []
  protected renamedWishLabels: Record<string, string> = {}
  protected renamingWishKey: RoleKey | null = null
  protected renameWishText = ''
  private readonly renameWishInput = viewChild<ElementRef<HTMLInputElement>>('renameWishInput')
  protected invalidWishCapacities = new Set<string>()
  private wishSequence = 0
  private wishesInitialized = false
  protected get supportsWishes(): boolean {
    const nature = this.data.mode === 'edit' ? this.editingNature : this.selectedNature
    return nature === 'EVENT' || nature === 'STAGE' || nature === 'TRAINING'
  }
  protected get canChangeAvailabilityMode(): boolean {
    const event = this.data.event
    return this.data.mode === 'edit' && this.editingNature !== 'SHOW' && this.canEditDetails &&
      !this.data.publicListing && !event?.archived &&
      !event?.simpleTeamCapacity && (event?.participationMode !== 'SELECTION' || event.rolePoll === true)
  }
  protected get showWishEditor(): boolean {
    return this.supportsWishes && this.selectedParticipationMode !== 'INFORMATION' &&
      (this.data.mode === 'create' || this.data.event?.rolePoll === true || this.data.event?.participationMode !== 'SELECTION')
  }
  protected get rolePoll(): boolean { return this.showWishEditor && this.selectedParticipationMode === 'SELECTION' }
  protected get editableRoleKeys(): RoleKey[] {
    if (!this.roleCatalog) return []
    return groupRoleKeys(this.roleCatalog).filter(key => {
      const role = this.roleCatalog![key]
      const existing = (this.data.event?.roleSlots[key] ?? 0) > 0
      const show = (this.data.mode === 'edit' ? this.editingNature : this.selectedNature) === 'SHOW'
      const usedInOrdinaryType = Object.values(this.typeCatalog ?? {}).some(type => (type.nature ?? 'SHOW') !== 'SHOW' && (type.roleSlots[key] ?? 0) > 0)
      return existing || (!role.archived && (show ? role.scope !== 'CHOICE' : role.scope === 'CHOICE' || role.scope === undefined || (role.scope === 'LEGACY_SHARED' && usedInOrdinaryType)))
    })
  }
  protected get offeredRoleKeys(): RoleKey[] {
    return this.editableRoleKeys.filter(key => (this.roleNeeds[key] ?? 0) > 0)
  }
  protected get hasWishReuseAction(): boolean {
    return !this.pageHost && (this.draftWishes.length > 0 || this.offeredRoleKeys.some(key => !!this.roleCatalog?.[key]?.wishEventId))
  }
  protected wishReuseTooltip(selected: boolean): string {
    return selected ? 'Sera réutilisable à l’enregistrement · Annuler' : 'Rendre ce choix réutilisable dans le groupe'
  }
  protected get hasWishChoices(): boolean {
    return this.offeredRoleKeys.length + this.draftWishes.length > 0
  }
  protected wishEmoji(key: RoleKey): string { return roleEmoji(key, this.roleCatalog) }
  protected wishLabel(key: RoleKey): string { return this.renamedWishLabels[key] ?? this.roleCatalog?.[key]?.label ?? key }
  protected beginWishRename(key: RoleKey): void {
    this.renamingWishKey = key
    this.renameWishText = this.wishLabel(key)
    afterNextRender(() => this.renameWishInput()?.nativeElement.focus(), { injector: this.injector })
  }
  protected finishWishRename(): void {
    this.markChoicesDirty()
    const key = this.renamingWishKey
    if (!key) return
    const label = this.renameWishText.trim()
    if (!label || label.length > 128) {
      this.formError = 'Renseigne un libellé de choix.'
      return
    }
    this.renamedWishLabels = { ...this.renamedWishLabels, [key]: label }
    if (label === this.roleCatalog?.[key]?.label) delete this.renamedWishLabels[key]
    this.renamingWishKey = null
  }
  protected finishWishRenameOnEnter(event: Event): void { event.preventDefault(); this.finishWishRename() }
  protected finishWishRenameOnEscape(event: Event): void { event.preventDefault(); event.stopPropagation(); this.renamingWishKey = null }
  private normalizeWishSearch(value: string): string {
    return value.trim().toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '')
  }
  protected get matchingWishes(): RoleKey[] {
    const query = this.normalizeWishSearch(this.wishQuery)
    if (!query) return []
    const catalog = this.roleCatalog
    if (!catalog) return []
    const defaults = this.typeCatalog?.[this.selectedTemplate]?.roleSlots ?? {}
    const label = (key: RoleKey) => this.normalizeWishSearch(catalog[key].label)
    const rank = (key: RoleKey) => {
      const value = label(key)
      return value === query ? 0 : value.startsWith(query) ? 1 : value.split(/\s+/).some(word => word.startsWith(query)) ? 2 : 3
    }
    return this.editableRoleKeys
      .filter(key => !catalog[key].archived && !(this.roleNeeds[key] > 0) && (query.length === 1 ? label(key) === query : label(key).includes(query)))
      .sort((a, b) => rank(a) - rank(b)
        || Number((defaults[b] ?? 0) > 0) - Number((defaults[a] ?? 0) > 0)
        || catalog[a].label.localeCompare(catalog[b].label, 'fr', { sensitivity: 'base', numeric: true }))
      .slice(0, 8)
  }
  protected get canCreateWish(): boolean {
    const label = this.normalizeWishSearch(this.wishQuery)
    return !!label && !Object.entries(this.roleCatalog ?? {}).some(([key, role]) => (this.roleNeeds[key] ?? 0) > 0 && this.normalizeWishSearch(role.label) === label)
      && !this.draftWishes.some(wish => this.normalizeWishSearch(wish.label) === label)
  }
  protected openWishPicker(): void {
    this.wishPickerOpen = true
    afterNextRender(() => this.wishInput()?.nativeElement.focus(), { injector: this.injector })
  }
  protected onWishInputEnter(event: Event, trigger: MatAutocompleteTrigger): void {
    if (!this.wishPickerOpen || (event as KeyboardEvent).isComposing || event.defaultPrevented || (trigger.panelOpen && trigger.activeOption)) return
    event.preventDefault()
    const exact = this.matchingWishes.find(key => this.normalizeWishSearch(this.wishLabel(key)) === this.normalizeWishSearch(this.wishQuery))
    if (exact) this.chooseWish(exact)
    else if (this.canCreateWish && !this.matchingWishes.length) this.chooseWish('__create__')
  }
  protected cancelWishPicker(): void {
    this.wishPickerOpen = false
    this.wishQuery = ''
    this.formError = ''
  }
  protected addExistingWish(key: RoleKey): void {
    this.markChoicesDirty()
    if (!this.matchingWishes.includes(key)) return
    this.roleNeeds = { ...this.roleNeeds, [key]: 1 }
    this.cancelWishPicker()
    this.syncWishMode()
  }
  protected chooseWish(value: string): void {
    this.markChoicesDirty()
    if (value !== '__create__') {
      this.addExistingWish(value as RoleKey)
      return
    }
    if (!this.canCreateWish || this.wishQuery.trim().length > 128) return
    this.draftWishes = [...this.draftWishes, { key: `draft-${++this.wishSequence}`, label: this.wishQuery.trim(), capacity: null, reusable: false }]
    this.cancelWishPicker()
    this.syncWishMode()
  }
  protected removeDraftWish(key: string): void {
    this.markChoicesDirty()
    this.draftWishes = this.draftWishes.filter(wish => wish.key !== key)
    this.invalidWishCapacities.delete(key)
    this.invalidWishCapacities.delete(`${key}-type`)
    this.syncWishMode()
  }
  protected setDraftWishCapacity(key: string, value: string): void {
    this.markChoicesDirty()
    const capacity = this.parseWishCapacity(key, value)
    if (capacity === undefined) return
    this.draftWishes = this.draftWishes.map(wish => wish.key === key ? { ...wish, capacity } : wish)
  }
  protected setDraftWishReusable(key: string, reusable: boolean): void {
    this.markChoicesDirty()
    this.draftWishes = this.draftWishes.map(wish => wish.key === key ? { ...wish, reusable } : wish)
  }
  protected setDraftWishAddToType(key: string, addToType: boolean): void {
    this.markChoicesDirty()
    this.invalidWishCapacities.delete(`${key}-type`)
    this.draftWishes = this.draftWishes.map(wish => wish.key === key ? { ...wish, addToType, typeCapacity: addToType ? wish.capacity : null } : wish)
  }
  protected setDraftTypeCapacity(key: string, value: string): void {
    this.markChoicesDirty()
    const typeCapacity = this.parseWishCapacity(`${key}-type`, value)
    if (typeCapacity === undefined) return
    this.draftWishes = this.draftWishes.map(wish => wish.key === key ? { ...wish, typeCapacity } : wish)
  }
  protected clearWishes(): void {
    this.markChoicesDirty()
    this.roleNeeds = Object.fromEntries(Object.keys(this.roleNeeds).map(key => [key, 0]))
    this.roleCapacities = {}
    this.draftWishes = []
    this.reusableWishKeys = []
    this.invalidWishCapacities.clear()
    this.syncWishMode()
  }
  protected markWishReusable(key: string, checked: boolean): void {
    this.markChoicesDirty()
    this.reusableWishKeys = checked ? [...this.reusableWishKeys, key] : this.reusableWishKeys.filter(item => item !== key)
  }
  protected removeWish(key: RoleKey): void {
    this.markChoicesDirty()
    this.roleNeeds = { ...this.roleNeeds, [key]: 0 }
    this.invalidWishCapacities.delete(key)
    this.reusableWishKeys = this.reusableWishKeys.filter(item => item !== key)
    const renames = { ...this.renamedWishLabels }
    delete renames[key]
    this.renamedWishLabels = renames
    const next = { ...this.roleCapacities }
    delete next[key]
    this.roleCapacities = next
    this.syncWishMode()
  }
  protected setRoleNeed(key: RoleKey, value: string): void {
    this.markChoicesDirty()
    const capacity = this.parseWishCapacity(key, value)
    if (capacity === undefined) return
    const next = { ...this.roleCapacities }
    if (capacity !== null) {
      next[key] = capacity
      if (!this.roleCatalog?.[key]?.archived) this.roleNeeds = { ...this.roleNeeds, [key]: capacity }
    } else delete next[key]
    this.roleCapacities = next
  }
  private parseWishCapacity(key: string, value: string): number | null | undefined {
    if (!value.trim()) {
      this.invalidWishCapacities.delete(key)
      return null
    }
    const capacity = Number(value)
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > this.maxRoleCount) {
      this.invalidWishCapacities.add(key)
      return undefined
    }
    this.invalidWishCapacities.delete(key)
    return capacity
  }
  protected onAvailabilityChange(enabled: boolean): void {
    this.markChoicesDirty()
    this.selectedParticipationMode = enabled ? 'AVAILABILITY' : 'INFORMATION'
    this.wishPickerOpen = false
    if (!enabled || !this.supportsWishes) return
    if (!this.wishesInitialized) this.loadRoleDefaults()
    if (!this.roleCatalog) void this.loadRoles()
    this.syncWishMode()
  }
  private syncWishMode(): void {
    if (this.showWishEditor) {
      this.selectedParticipationMode = (Object.values(this.roleNeeds).some(count => count > 0) || this.draftWishes.length > 0) ? 'SELECTION' : 'AVAILABILITY'
    }
  }
  private loadRoleDefaults(): void {
    this.roleNeeds = Object.fromEntries(Object.entries(this.typeCatalog?.[this.selectedTemplate]?.roleSlots ?? {})
      .filter(([key, count]) => count > 0 && !this.roleCatalog?.[key]?.archived))
    this.roleCapacities = { ...(this.typeCatalog?.[this.selectedTemplate]?.choiceCapacities ?? this.roleNeeds) }
    this.wishesInitialized = true
    this.syncWishMode()
  }
  protected async loadRoles(): Promise<void> {
    if (!this.data.troupeId) return
    this.rolesLoading = true
    this.rolesError = ''
    try {
      const result = await this.troupeApi.listRoles(this.data.troupeId)
      if (!result.ok || !result.data) { this.rolesError = 'Impossible de charger les souhaits.'; return }
      this.roleCatalog = result.data
      if (this.data.mode === 'create') {
        this.roleNeeds = Object.fromEntries(Object.entries(this.roleNeeds).filter(([key]) => !!this.roleCatalog?.[key] && !this.roleCatalog[key].archived))
        this.roleCapacities = Object.fromEntries(Object.entries(this.roleCapacities).filter(([key]) => (this.roleNeeds[key] ?? 0) > 0))
        this.syncWishMode()
      }
    } catch { this.rolesError = 'Impossible de charger les souhaits.' }
    finally { this.rolesLoading = false; this.changeDetector.markForCheck() }
  }
  protected selectedTemplate = this.data.creationKind === 'EVENT' || this.data.spectaclesEnabled === false ? "custom" : "cabaret"
  protected initialTemplate = "cabaret"
  protected selectedCategory: string | null = null
  protected categoryOptions: ReturnType<typeof buildEventCategoryOptions> = []
  protected categoriesLoading = false
  protected categoriesError = ''
  protected selectedCategoryMissing = false
  protected get canEditDetails(): boolean { return this.data.mode === 'create' || this.data.canManageEvents !== false }
  protected get canEditBooking(): boolean {
    const nature = this.data.mode === 'create' ? this.selectedNature : this.data.event?.eventNature ?? 'SHOW'
    return nature === 'SHOW' && !this.data.publicListing && (this.canEditDetails || this.data.canManageBooking === true)
  }
  protected onNatureChange(nature: string): void {
    this.selectedNature = nature
    this.wishesInitialized = false
    this.draftWishes = []
    this.invalidWishCapacities.clear()
    if (!this.supportsWishes && this.selectedParticipationMode === 'SELECTION') this.selectedParticipationMode = 'AVAILABILITY'
    if (this.showWishEditor) {
      this.loadRoleDefaults()
      if (!this.roleCatalog && !this.rolesLoading) void this.loadRoles()
    }
    this.syncBookingControl()
    if (this.form.controls.bookingUrl.invalid) this.detailsOpen = true
    this.formError = ''
  }
  private syncBookingControl(): void {
    const control = this.form.controls.bookingUrl
    if (this.canEditBooking) control.enable({ emitEvent: false })
    else control.disable({ emitEvent: false })
  }
  protected get canEditFormat(): boolean { return this.editingNature === 'SHOW' ? this.data.canManageComposition === true : this.canEditDetails }
  protected get formatChanged(): boolean { return this.selectedTemplate !== this.initialTemplate }
  protected saving = false
  protected formError = ''
  protected revertToDraft = false
  protected publishDraft = false

  protected readonly showRevertToDraftToggle = (): boolean =>
    this.data.mode === 'edit' &&
    !!this.data.event?.availabilityOpenedAt &&
    this.data.canManagePublication === true

  protected readonly showPublishDraftToggle = (): boolean =>
    this.data.mode === 'edit' &&
    !this.data.event?.availabilityOpenedAt &&
    (!this.data.event?.publicListingEligible || this.data.event?.participationMode === 'INFORMATION' || (this.data.event?.eventNature != null && this.data.event.eventNature !== 'SHOW')) &&
    !(this.data.event?.templateType === 'survey' && this.selectedTemplate !== 'survey') &&
    this.data.canManagePublication === true

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(255)]],
    startDate: [null as Date | null, [Validators.required]],
    startTime: ['', [startTimeValidator()]],
    endDate: [null as Date | null],
    endTime: ['', [startTimeValidator()]],
    location: ['', [Validators.maxLength(512)]],
    description: ['', [Validators.maxLength(4000)]],
    publicEnd: [''],
    bookingUrl: ['', [bookingUrlValidator]],
  })

  ngOnInit(): void {
    if (this.data.mode === 'create' && this.data.troupeId) void this.loadTypes()
    if (this.data.mode === 'edit' && this.data.event) {
      const e = this.data.event
      this.selectedParticipationMode = e.participationMode ?? 'SELECTION'
      this.roleNeeds = { ...e.roleSlots }
      this.roleCapacities = { ...e.roleCapacities }
      this.wishesInitialized = e.participationMode !== "INFORMATION" || Object.values(this.roleNeeds).some(count => count > 0)
      this.initialTemplate = e.templateType
      this.selectedTemplate = this.initialTemplate
      this.selectedCategory = e.category ?? null
      this.categoryOptions = buildEventCategoryOptions([], this.selectedCategory)
      if (this.data.canManageEventOrganizers) {
        if (this.data.organizers != null) this.organizers = this.data.organizers
        else void this.loadOrganizers()
      }
      if (this.data.troupeId) void this.loadCategories(this.data.troupeId)
      const listing = this.data.publicListing ? e.publicListing : null
      const schedule = !this.data.publicListing ? e.schedule : null
      const legacyStart = legacyParisStart(listing?.startsAt ?? e.startsAt)
      if (this.data.publicListing) {
        this.form.controls.location.addValidators(Validators.required)
        this.form.controls.description.addValidators(Validators.required)
      }
      if (!this.data.publicListing && e.publicListing) this.form.controls.description.addValidators([Validators.required, Validators.maxLength(4000)])
      this.form.patchValue({
        title: listing?.title ?? e.title,
        startDate: schedule ? civilDateForPicker(schedule.startDate) : legacyStart.date,
        startTime: schedule ? schedule.startTime?.slice(0, 5) ?? '' :
          !listing && e.schedule?.startTime === null ? '' : legacyStart.time,
        endDate: schedule?.endDate && schedule.endDate !== schedule.startDate ?
          civilDateForPicker(schedule.endDate) : null,
        endTime: schedule?.endTime?.slice(0, 5) ?? '',
        location: listing?.location ?? e.location ?? '',
        description: e.description ?? '',
        publicEnd: listing?.endsAt ? parisDateTimeInput(listing.endsAt) : '',
        bookingUrl: this.canEditBooking ? e.bookingUrl ?? '' : '',
      })
      const initial = this.form.getRawValue()
      this.initialSchedule = this.scheduleFromForm(initial.startDate!, initial)
      if (listing) {
        this.initialPublicStart = `${civilDate(initial.startDate!)}T${initial.startTime}`
        this.initialPublicEnd = initial.publicEnd
      }
    }

    if (!this.canEditDetails) {
      this.form.disable()
    }
    this.syncBookingControl()
    this.formChangeSub = this.form.valueChanges.subscribe(() => {
      this.formError = ''
    })
  }

  ngOnDestroy(): void {
    this.formChangeSub?.unsubscribe()
  }

  private scheduleFromForm(
    start: Date,
    value: { startTime: string; endDate: Date | null; endTime: string },
  ): EventSchedule {
    return {
      startDate: civilDate(start),
      startTime: value.startTime.trim() || null,
      endDate: value.endDate ? civilDate(value.endDate) : null,
      endTime: value.endTime.trim() || null,
    }
  }

  protected async submit(): Promise<void> {
    if (this.isSubmitting()) return
    if (this.form.invalid || this.selectedCategoryMissing || this.categoriesLoading || !!this.categoriesError) {
      this.form.markAllAsTouched()
      return
    }
    this.formError = ''
    if (this.showWishEditor && this.wishPickerOpen && this.wishQuery.trim()) {
      this.formError = 'Ajoute le choix en cours ou annule sa saisie avant d’enregistrer.'
      this.wishInput()?.nativeElement.focus()
      return
    }
    const v = this.form.getRawValue()
    if (!v.startDate) {
      this.form.markAllAsTouched()
      return
    }
    if (this.form.controls.startTime.invalid) {
      this.form.markAllAsTouched()
      return
    }
    const details = {
      title: v.title.trim(),
      location: v.location.trim() || null,
      description: v.description.trim() || null,
    }
    if (this.data.publicListing) {
      const publicStart = `${civilDate(v.startDate)}T${v.startTime}`
      const startsAt = this.data.event?.publicListing && publicStart === this.initialPublicStart
        ? this.data.event.publicListing.startsAt
        : parisDateTimeIso(v.startDate, v.startTime)
      const endParts = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(v.publicEnd)
      const endIso = this.data.event?.publicListing?.endsAt && v.publicEnd === this.initialPublicEnd
        ? this.data.event.publicListing.endsAt
        : endParts ? parisDateTimeIso(civilDateForPicker(endParts[1]), endParts[2]) : null
      const endsAt = endIso ? new Date(endIso) : null
      if (!details.title || !details.location || !details.description || !v.startTime.trim()) {
        this.formError = 'Renseigne le titre, le lieu, la description et l’heure de début.'
        return
      }
      if (!startsAt || (v.publicEnd && !endsAt)) {
        this.formError = 'Cette date ou heure n’existe pas en heure de Paris.'
        return
      }
      if (endsAt && endsAt.getTime() <= Date.parse(startsAt)) {
        this.formError = 'L’heure de fin publique doit être après l’heure de début.'
        return
      }
      this.ref?.close({
        title: details.title,
        location: details.location,
        description: details.description,
        startsAt,
        endsAt: endsAt?.toISOString() ?? null,
      })
      return
    }
    const schedule = this.scheduleFromForm(v.startDate, v)
    if (this.canEditDetails && !details.title) {
      this.formError = 'Renseigne le titre.'
      return
    }
    if (this.canEditDetails && schedule.endDate && schedule.endDate < schedule.startDate) {
      this.detailsOpen = true
      this.formError = 'La date de fin doit être le jour du début ou après.'
      return
    }
    const payload: UpdateEventBody = this.canEditDetails ? { ...details } : {}
    if (this.canEditDetails && JSON.stringify(schedule) !== JSON.stringify(this.initialSchedule)) {
      payload.schedule = schedule
    }
    const bookingUrl = this.canEditBooking ? v.bookingUrl.trim() || null : null
    if (this.canEditBooking && this.data.mode === 'edit' &&
        bookingUrl !== (this.data.event?.bookingUrl ?? null)) {
      Object.assign(payload, { bookingUrl })
    }
    if (this.data.mode === 'edit' && this.canEditDetails && this.data.troupeId && this.selectedCategory !== (this.data.event?.category ?? null)) Object.assign(payload, { category: this.selectedCategory })
    if (this.canChangeAvailabilityMode && this.selectedParticipationMode !== this.data.event?.participationMode) {
      payload.participationMode = this.selectedParticipationMode
    }
    if (this.data.mode === 'edit' && this.canEditFormat && this.formatChanged) Object.assign(payload, { templateType: this.selectedTemplate, eventTypeCatalogAware: true })
    if (this.renamingWishKey) {
      this.finishWishRename()
      if (this.renamingWishKey) return
    }
    if (this.rolePoll && this.invalidWishCapacities.size) {
      this.formError = 'Indique des places entières de 1 à 100, ou laisse le champ vide.'
      return
    }
    if (this.rolePoll && (this.rolesLoading || this.rolesError)) {
      this.formError = 'Attends le chargement des choix ou réessaie.'
      return
    }
    if (this.rolePoll && !this.data.publicListing && this.canEditDetails) {
      if (this.rolesLoading || this.rolesError || !this.offeredRoleKeys.length && !this.draftWishes.length) {
        this.formError = 'Conserve au moins un choix pour cet événement.'
        return
      }
      if (this.draftWishes.length) payload.newWishes = this.draftWishes.map(({ label, capacity, reusable, addToType, typeCapacity }) => ({ label, capacity, reusable, ...(this.canAddChoiceToType && addToType ? { addToType: true, typeCapacity } : {}) }))
      if (this.reusableWishKeys.length) payload.reusableWishKeys = this.reusableWishKeys
      if (Object.keys(this.renamedWishLabels).length) payload.renamedWishLabels = this.renamedWishLabels
      if (JSON.stringify(this.roleNeeds) !== JSON.stringify(this.data.event?.roleSlots)) payload.roleSlots = { ...this.roleNeeds }
      if (JSON.stringify(this.roleCapacities) !== JSON.stringify(this.data.event?.roleCapacities)) payload.roleCapacities = { ...this.roleCapacities }
    }
    const shouldPublish = this.publishDraft && this.showPublishDraftToggle()
    this.saving = true
    try {
      if (this.data.mode === 'create') {
        if ((this.selectedNature === 'SHOW' || this.selectedTemplate !== 'custom') && (this.typesLoading || this.typesError || !this.selectedTemplate)) {
          this.formError = 'Choisis un type actif.'
          return
        }
        const r = await this.api.createEvent(this.data.seasonId, { ...details, schedule, ...(this.selectedNature !== "SHOW" ? { eventNature: this.selectedNature, participationMode: this.selectedParticipationMode } : {}), ...(this.rolePoll ? { ...(this.data.creationKind || this.typeCatalog?.[this.selectedTemplate]?.choiceCapacities != null ? { choiceCatalogAware: true } : {}), roleSlots: this.roleNeeds, roleCapacities: this.roleCapacities, ...(payload.newWishes?.length ? { newWishes: payload.newWishes } : {}) } : {}), ...(this.data.creationKind === 'SHOW' && this.roleCatalog ? { roleSlots: this.roleNeeds } : {}), ...(bookingUrl ? { bookingUrl } : {}), ...(this.typeCatalog && (this.selectedNature === "SHOW" || this.selectedTemplate !== "custom") ? { templateType: this.selectedTemplate } : {}) })
        if (!r.ok || !r.data) {
          this.formError = r.errorMessage ?? 'Création impossible.'
          return
        }
        this.closeWithEvent(r.data)
      } else if (this.data.event) {
        if (this.revertToDraft && this.data.event.availabilityOpenedAt) {
          const confirmed = await this.confirmRevertToDraft(this.data.event.title)
          if (!confirmed) return
        }
        let latest: EventResponse = this.data.event
        if (Object.keys(payload).length > 0) {
          const r = await this.api.updateEvent(this.data.seasonId, this.data.event.id, payload)
          if (!r.ok || !r.data) {
            this.formError = r.errorMessage ?? 'Mise à jour impossible.'
            return
          }
          latest = r.data
          if (this.pageHost) {
            // A subsequent publication failure must not resend a successfully persisted wish creation.
            this.pageHost.persisted(latest)
            this.data.event = latest
            this.initialSchedule = schedule
            this.initialTemplate = latest.templateType
            this.roleCatalog = latest.roleCatalog ?? this.roleCatalog
            this.roleNeeds = { ...latest.roleSlots }
            this.roleCapacities = { ...latest.roleCapacities }
            this.draftWishes = []
            this.reusableWishKeys = []
            this.renamedWishLabels = {}
            this.form.markAsPristine()
            this.choicesDirty = false
          }
        }
        if (shouldPublish) {
          const openResult = await this.api.openAvailabilityResilient(this.data.seasonId, this.data.event.id)
          if (!openResult.ok || !openResult.data) {
            this.formError = openResult.errorMessage ?? 'Publication impossible.'
            return
          }
          latest = openResult.data
        }
        if (this.revertToDraft && this.data.event.availabilityOpenedAt) {
          const closeResult = await this.api.closeAvailability(
            this.data.seasonId,
            this.data.event.id,
          )
          if (!closeResult.ok || !closeResult.data) {
            this.formError = closeResult.errorMessage ?? 'Remise en brouillon impossible.'
            return
          }
          latest = closeResult.data
        }
        this.closeWithEvent(latest)
      }
    } finally {
      this.saving = false
      this.changeDetector.markForCheck()
    }
  }

  protected async loadOrganizers(): Promise<void> {
    const event = this.data.event
    if (!event || !this.data.canManageEventOrganizers) return
    this.organizersLoading = true
    this.organizersError = ''
    try {
      const result = await this.organizerApi.listEventOrganizers(this.data.seasonId, event.id)
      if (!result.ok || !result.data) { this.organizersError = 'Impossible de charger les organisateur·ices.'; return }
      this.organizers = result.data
    } catch { this.organizersError = 'Impossible de charger les organisateur·ices.' }
    finally { this.organizersLoading = false; this.changeDetector.markForCheck() }
  }

  protected async removeOrganizer(userId: string): Promise<void> {
    const event = this.data.event
    if (!event || !this.data.canManageEventOrganizers || this.organizerSaving) return
    this.organizerSaving = true
    if (this.ref) this.ref.disableClose = true
    this.organizersError = ''
    try {
      const result = await this.organizerApi.removeEventOrganizer(this.data.seasonId, event.id, userId)
      if (!result.ok) { this.organizersError = 'Retrait impossible.'; return }
      this.organizers = this.organizers.filter((organizer) => organizer.userId !== userId)
      this.organizersChanged.emit()
    } catch { this.organizersError = 'Retrait impossible.' }
    finally {
      this.organizerSaving = false
      if (this.ref) this.ref.disableClose = false
      this.changeDetector.markForCheck()
    }
  }

  protected openOrganizersDialog(): void {
    const event = this.data.event
    if (!event || !this.data.canManageEventOrganizers || !this.data.troupeId) return
    const ref = this.dialog.open<EventOrganizersDialog, EventOrganizersDialogData, boolean | undefined>(EventOrganizersDialog, {
      data: { seasonId: this.data.seasonId, eventId: event.id, troupeId: this.data.troupeId },
      width: 'min(100vw - 2rem, 28rem)',
    })
    ref.afterClosed().subscribe((added) => {
      if (added) { this.organizersChanged.emit(); void this.loadOrganizers() }
    })
  }

  protected openCategorySettings(): void {
    if (!this.data.canManageTroupe || !this.data.troupeId || this.saving || this.organizerSaving) return
    const ref = this.dialog.open(TroupeCategoriesDialog, {
      data: { troupeId: this.data.troupeId },
      width: 'min(100vw - 2rem, 32rem)',
    })
    ref.afterClosed().subscribe(() => { this.categoriesChanged.emit(); void this.loadCategories(this.data.troupeId!, true) })
  }

  protected onCategoryChanged(slug: string | null): void {
    this.markChoicesDirty()
    this.selectedCategory = slug
    this.selectedCategoryMissing = false
  }

  protected async loadCategories(troupeId: string, validateSelection = false): Promise<void> {
    this.categoriesLoading = true
    this.categoriesError = ''
    try {
      const result = await this.troupeApi.listCategories(troupeId)
      if (!result.ok || !result.data) { this.categoriesError = 'Impossible de charger les catégories.'; return }
      this.categoryOptions = buildEventCategoryOptions(result.data, this.selectedCategory)
      if (validateSelection) {
        this.selectedCategoryMissing = !!this.selectedCategory && !result.data.some((category) => category.slug === this.selectedCategory)
      }
    } catch { this.categoriesError = 'Impossible de charger les catégories.' }
    finally { this.categoriesLoading = false; this.changeDetector.markForCheck() }
  }

  protected retryCategories(): void {
    if (this.data.troupeId) void this.loadCategories(this.data.troupeId, true)
  }

  private confirmRevertToDraft(title: string): Promise<boolean> {
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: 'Remettre en brouillon',
        message:
          `Remettre « ${title} » en brouillon ? Il disparaîtra de l’agenda des membres et la collecte des disponibilités sera fermée. Les personnes avec le lien pourront encore consulter la fiche.`,
        confirmLabel: 'Remettre en brouillon',
      },
      width: 'min(100vw - 2rem, 28rem)',
    })
    return new Promise((resolve) => {
      ref.afterClosed().subscribe((ok) => resolve(ok === true))
    })
  }
}
