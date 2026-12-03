import { Component, computed, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatSelectModule } from '@angular/material/select'
import type { EventResponse, PublicListing } from '../../core/events/event-api.service'
import { HatcastDialogDismiss } from '../../shared/dialog-chrome/hatcast-dialog-dismiss'
import { PublicThumbnailPanel } from '../../shared/public-thumbnail/public-thumbnail-panel'

export interface PublicListingDialogData {
  event: Pick<EventResponse, 'title' | 'location' | 'startsAt' | 'publicListing'>
  draft: boolean
  thumbnailEndpoint?: string
}

export type PublicListingChoice = { listing?: PublicListing }

const parisTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const offsetTime = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', timeZoneName: 'longOffset' })

function parisInput(date: Date): string {
  return parisTime.format(date).replace(' ', 'T')
}

/** Resolve the wall time without using the browser locale or silently moving across a DST gap. */
export function parisStartCandidates(value: string): { start: string; offset: string }[] {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return []
  const wallTime = Date.parse(value + 'Z')
  if (!Number.isFinite(wallTime)) return []
  const offsets = new Set([-1, 1].map(day =>
    offsetTime.formatToParts(new Date(wallTime + day * 86_400_000))
      .find(part => part.type === 'timeZoneName')?.value.replace(/^UTC|^GMT/, '').replace('−', '-'),
  ))
  return [...offsets].flatMap(offset => {
    if (!offset) return []
    const candidate = new Date(value + offset)
    return Number.isFinite(candidate.getTime()) && parisInput(candidate) === value
      ? [{ start: candidate.toISOString(), offset: 'UTC' + offset }]
      : []
  })
}

export function openPublicListingDialog(dialog: MatDialog, data: PublicListingDialogData) {
  return dialog.open<PublicListingDialog, PublicListingDialogData, PublicListingChoice>(PublicListingDialog, {
    data,
    width: 'min(calc(100vw - 2rem), 32rem)',
    maxWidth: 'none',
  }).afterClosed()
}

@Component({
  selector: 'app-public-listing-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, HatcastDialogDismiss, PublicThumbnailPanel],
  template: `
    <h2 mat-dialog-title>{{ data.draft ? 'Publier le spectacle' : 'Diffuser sur le site public' }}</h2>
    <mat-dialog-content class="public-listing-fields">
      @if (data.draft) {
        <p>Les membres verront le spectacle dans leur agenda et pourront indiquer leurs disponibilités.</p>
      }
      <p>Vérifie les informations que le public verra sur le site public.</p>
      <mat-form-field>
        <mat-label>Titre public</mat-label>
        <input matInput required maxlength="255" [value]="title()" (input)="title.set($any($event.target).value)" />
      </mat-form-field>
      <mat-form-field>
        <mat-label>Description publique</mat-label>
        <textarea matInput required maxlength="4000" rows="3" [value]="description()"
          (input)="description.set($any($event.target).value)"></textarea>
      </mat-form-field>
      <mat-form-field>
        <mat-label>Lieu public</mat-label>
        <input matInput required maxlength="512" [value]="location()" (input)="location.set($any($event.target).value)" />
      </mat-form-field>
      <mat-form-field>
        <mat-label>Date et heure de début publiques (Paris)</mat-label>
        <input matInput required type="datetime-local" [value]="start.local()"
          (input)="start.change($any($event.target))" />
      </mat-form-field>
      @if (start.candidates().length > 1) {
        <mat-form-field>
          <mat-label>Décalage horaire du début à Paris</mat-label>
          <mat-select [value]="start.selected()" (selectionChange)="start.selected.set($event.value)" required>
            @for (candidate of start.candidates(); track candidate.start) {
              <mat-option [value]="candidate.start">{{ candidate.offset }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Date et heure de fin publiques (Paris)</mat-label>
        <input matInput type="datetime-local" [value]="end.local()"
          (input)="end.change($any($event.target))" />
        <mat-hint>Facultatif. Par défaut, 4 h après le début.</mat-hint>
      </mat-form-field>
      @if (end.candidates().length > 1) {
        <mat-form-field>
          <mat-label>Décalage horaire de la fin à Paris</mat-label>
          <mat-select [value]="end.selected()" (selectionChange)="end.selected.set($event.value)" required>
            @for (candidate of end.candidates(); track candidate.start) {
              <mat-option [value]="candidate.start">{{ candidate.offset }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }
      @if (start.invalid() || end.invalid()) {
        <p role="status" class="public-listing-error">Saisis une date et une heure valides à Paris.</p>
      } @else if (endBeforeStart()) {
        <p role="status" class="public-listing-error">L’heure de fin publique doit être après l’heure de début.</p>
      } @else if (!listing()) {
        <p role="status">Renseigne tous les champs obligatoires pour diffuser le spectacle sur le site.</p>
      }
      @if (data.thumbnailEndpoint; as endpoint) {
        <section class="listing-thumbnail" aria-label="Vignette du site">
          <h3>Vignette du site</h3>
          <app-public-thumbnail-panel [endpoint]="endpoint" [editable]="true" />
        </section>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end" class="public-listing-actions">
      <app-hatcast-dialog-dismiss label="annuler" [dialogClose]="null" />
      @if (data.draft) {
        <button type="button" mat-stroked-button [mat-dialog-close]="{}">Publier dans HatCast seul</button>
      }
      <button type="button" mat-flat-button [disabled]="!listing()" [mat-dialog-close]="{ listing: listing() }">
        {{ data.draft ? 'Publier et diffuser sur le site' : 'Confirmer la diffusion' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .public-listing-fields { display: grid; }
    .public-listing-fields mat-form-field { min-width: 0; }
    .public-listing-actions { gap: 0.5rem; flex-wrap: wrap; }
    .public-listing-actions button { min-height: 48px; }
    .public-listing-error { color: var(--mat-sys-error); }
    .listing-thumbnail { margin-block: 0.75rem; }
    .listing-thumbnail h3 { font: var(--mat-sys-title-small); margin: 0 0 0.5rem; }
  `,
})
export class PublicListingDialog {
  protected readonly data = inject<PublicListingDialogData>(MAT_DIALOG_DATA)
  private readonly existing = this.data.event.publicListing
  protected readonly title = signal(this.existing?.title ?? this.data.event.title)
  protected readonly description = signal(this.existing?.description ?? '')
  protected readonly location = signal(this.existing?.location ?? this.data.event.location ?? '')
  protected readonly start = new ParisDateTimeInput(this.existing?.startsAt ?? this.data.event.startsAt)
  protected readonly end = new ParisDateTimeInput(this.existing?.endsAt)
  protected readonly endBeforeStart = computed(() => {
    const start = this.start.instant()
    const end = this.end.instant()
    return !!start && !!end && Date.parse(end) <= Date.parse(start)
  })
  protected readonly listing = computed(() => {
    const title = this.title().trim()
    const description = this.description().trim()
    const location = this.location().trim()
    const startsAt = this.start.instant()
    const endsAt = this.end.instant()
    if (!title || !description || !location || !startsAt || this.endBeforeStart()) return undefined
    if (!endsAt && !this.end.empty()) return undefined
    return { title, description, location, startsAt, endsAt }
  })
}

class ParisDateTimeInput {
  readonly local = signal('')
  readonly selected = signal<string | null>(null)
  private readonly badInput = signal(false)
  readonly candidates = computed(() => parisStartCandidates(this.local()))
  readonly empty = computed(() => !this.local() && !this.badInput())
  readonly invalid = computed(() => !this.empty() && this.candidates().length === 0)
  readonly instant = computed(() => {
    if (this.invalid()) return null
    const candidates = this.candidates()
    const candidate = candidates.length === 1
      ? candidates[0]
      : candidates.find(value => value.start === this.selected())
    if (!candidate) return null
    if (this.original && Date.parse(candidate.start) === this.minute) return this.original.toISOString()
    return candidate.start
  })
  private readonly original: Date | null
  private readonly minute: number | null

  constructor(value?: string | null) {
    this.original = value ? new Date(value) : null
    this.minute = this.original ? Math.floor(this.original.getTime() / 60_000) * 60_000 : null
    if (this.original && this.minute != null) {
      this.local.set(parisInput(this.original))
      this.selected.set(new Date(this.minute).toISOString())
    }
  }

  change(input: HTMLInputElement): void {
    this.local.set(input.value)
    this.badInput.set(input.validity.badInput)
    this.selected.set(null)
  }
}
