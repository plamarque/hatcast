import { prepareThumbnailUpload, THUMBNAIL_UPLOAD_HINT } from './prepare-thumbnail-upload'
import { Component, DestroyRef, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatIconModule } from '@angular/material/icon'
import { MatInputModule } from '@angular/material/input'
import { MatRadioModule } from '@angular/material/radio'
import { EventApiService, type ThumbnailLibraryEntry } from '../../core/events/event-api.service'
import { EVENT_NATURE_LABELS } from '../../core/events/event-types'
import { HatcastDialogDismiss } from '../dialog-chrome/hatcast-dialog-dismiss'
import { eventPublicThumbnailPath } from './public-thumbnail-panel'

export function openEventThumbnailDialog(dialog: MatDialog, seasonId: string, eventId: string) {
  return dialog.open<EventThumbnailDialog, string, boolean>(EventThumbnailDialog, {
    data: eventPublicThumbnailPath(seasonId, eventId) + '/library',
    width: 'min(calc(100vw - 2rem), 32rem)',
    maxWidth: 'none',
  }).afterClosed()
}

@Component({
  selector: 'app-event-thumbnail-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule, MatRadioModule, HatcastDialogDismiss],
  template: `
    <h2 mat-dialog-title>Vignette de l’événement</h2>
    <mat-dialog-content class="picker">
      @if (error()) {
        <p role="alert" class="picker__error">{{ error() }}</p>
        @if (!loaded()) {
          <button type="button" mat-button [disabled]="busy()" (click)="load()">Réessayer</button>
        }
      }
      @if (renameEntry(); as entry) {
        <img class="picker__preview" [src]="image(entry.id) + '?size=small'" alt="" />
        <mat-form-field>
          <mat-label>Nom de l’image</mat-label>
          <input matInput maxlength="60" required [value]="name()" (input)="changeName($event)" />
        </mat-form-field>
        <div class="picker__actions">
          <button type="button" mat-button [disabled]="busy()" (click)="renameEntry.set(null)">Annuler le renommage</button>
          <button type="button" mat-flat-button [disabled]="busy() || !name().trim()" (click)="rename(entry)">Enregistrer le nom</button>
        </div>
      } @else if (uploadPreview(); as preview) {
        <img class="picker__preview" [src]="preview" alt="Aperçu de la nouvelle vignette" />
        <mat-form-field>
          <mat-label>Nom de l’image</mat-label>
          <input matInput maxlength="60" required [value]="name()" (input)="changeName($event)" />
        </mat-form-field>
        <button type="button" mat-button [disabled]="busy()" (click)="clearUpload()">Revenir à la bibliothèque</button>
      } @else {
        <mat-radio-group class="picker__options" [value]="choice()" [disabled]="busy() || !loaded()"
          (change)="choice.set($event.value)" aria-label="Image de l’événement">
          <h3>Illustrations standard</h3>
          @for (preset of presets; track preset.id) {
            @if (preset.id !== 'format:custom' || defaultId() === preset.id || choice() === preset.id) {
              <mat-radio-button [value]="preset.id">
                <img [src]="image(preset.id) + '?size=small'" loading="lazy" alt="" />
                <span>{{ preset.name }}@if (defaultId() === preset.id) { <small>Par défaut</small> }</span>
              </mat-radio-button>
            }
          }
          @if (entries().length) { <h3>Bibliothèque de la troupe</h3> }
          @for (entry of entries(); track entry.id) {
            <div class="picker__row">
              <mat-radio-button [value]="entry.id"><img [src]="image(entry.id) + '?size=small'" loading="lazy" alt="" />
                <span>{{ entry.name }}@if (entry.temporary) { <small>Aperçu temporaire</small> }</span>
              </mat-radio-button>
              @if (entry.editable) {
                <button type="button" mat-icon-button [disabled]="busy()" [attr.aria-label]="'Renommer ' + entry.name"
                  (click)="editName(entry)"><mat-icon aria-hidden="true">edit</mat-icon></button>
              }
            </div>
          }
        </mat-radio-group>
        <input type="file" #filePicker hidden accept="image/jpeg,image/png" (change)="chooseFile($event)" />
        <button type="button" mat-stroked-button [disabled]="busy() || !loaded()" (click)="filePicker.click()">Ajouter une image</button>
        <small>{{ uploadHint }}</small>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <app-hatcast-dialog-dismiss label="annuler" [dialogClose]="false" [disabled]="busy()" />
      @if (!renameEntry()) {
        <button type="button" mat-flat-button [disabled]="busy() || !loaded() || (uploadPreview() ? !name().trim() : !choice())"
          (click)="apply()">Appliquer</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .picker, .picker__options { display: grid; gap: 0.5rem; }
    .picker__options { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .picker__options h3 { grid-column: 1 / -1; margin: 0.5rem 0 0; font: var(--mat-sys-title-small); }
    .picker__actions { display: flex; align-items: center; gap: 0.5rem; justify-content: space-between; }
    .picker__row {
      display: grid;
      min-width: 0;
      align-content: start;
      justify-items: start;
    }
    .picker__options mat-radio-button { min-width: 0; }
    .picker__options img {
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: contain;
      border-radius: 0.35rem;
      margin-block: 0.25rem;
    }
    .picker__options span { overflow-wrap: anywhere; }
    .picker__row button { min-width: 48px; min-height: 48px; }
    .picker__options small { display: block; }
    .picker__preview { width: min(100%, 16rem); aspect-ratio: 16 / 9; object-fit: contain; }
    .picker__error { color: var(--mat-sys-error); }
    button:not([mat-icon-button]) { min-height: 48px; }
  `,
})
export class EventThumbnailDialog {
  private readonly destroyRef = inject(DestroyRef)
  protected readonly uploadHint = THUMBNAIL_UPLOAD_HINT
  private readonly ref = inject(MatDialogRef<EventThumbnailDialog, boolean>)
  private readonly api = inject(EventApiService)
  private readonly path = inject<string>(MAT_DIALOG_DATA)
  protected readonly entries = signal<ThumbnailLibraryEntry[]>([])
  protected readonly choice = signal<string | null>(null)
  protected readonly defaultId = signal<string | null>(null)
  protected readonly presets = [
    { id: 'format:cabaret', name: 'Cabaret' },
    { id: 'format:longform', name: 'Longform' },
    { id: 'format:freeform', name: 'Freeform' },
    { id: 'format:match', name: 'Match' },
    { id: 'format:catch', name: 'Catch' },
    { id: 'format:deplacement', name: 'Déplacement' },
    { id: 'format:custom', name: 'Spectacle personnalisé' },
    { id: 'format:announcement', name: EVENT_NATURE_LABELS.ANNOUNCEMENT },
    { id: 'format:stage', name: EVENT_NATURE_LABELS.STAGE },
    { id: 'format:training', name: EVENT_NATURE_LABELS.TRAINING },
  ]
  protected readonly error = signal('')
  protected readonly loaded = signal(false)
  protected readonly busy = signal(false)
  protected readonly renameEntry = signal<ThumbnailLibraryEntry | null>(null)
  protected readonly name = signal('')
  protected readonly uploadPreview = signal<string | null>(null)
  private file: File | null = null

  constructor() {
    this.destroyRef.onDestroy(() => this.clearUpload())
    void this.load()
  }

  protected async load(): Promise<void> {
    await this.run(async () => {
      const library = await this.api.getThumbnailLibrary(this.path)
      this.entries.set(library.entries)
      this.choice.set(library.selectedId)
      this.defaultId.set(library.defaultId)
      this.loaded.set(true)
    })
  }

  protected image(id: string): string {
    return this.path + '/' + encodeURIComponent(id)
  }

  protected editName(entry: ThumbnailLibraryEntry): void {
    this.error.set('')
    this.name.set(entry.name)
    this.renameEntry.set(entry)
  }

  protected changeName(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value)
  }

  protected chooseFile(event: Event): void {
    const picker = event.target as HTMLInputElement
    const file = picker.files?.[0]
    picker.value = ''
    if (!file) return
    void this.run(async () => {
      const prepared = await prepareThumbnailUpload(file)
      if (this.destroyRef.destroyed) return
      this.clearUpload()
      this.file = prepared
      this.name.set('')
      this.uploadPreview.set(URL.createObjectURL(prepared))
    })
  }

  protected clearUpload(): void {
    const url = this.uploadPreview()
    if (url) URL.revokeObjectURL(url)
    this.uploadPreview.set(null)
    this.file = null
  }

  protected async rename(entry: ThumbnailLibraryEntry): Promise<void> {
    const name = this.name().trim()
    if (!name) return
    await this.run(async () => {
      await this.api.changeThumbnailLibrary(this.image(entry.id), 'PATCH', { name })
      this.entries.update(entries => entries.map(current => current.id === entry.id ? { ...current, name } : current))
      this.renameEntry.set(null)
    })
  }

  protected async apply(): Promise<void> {
    await this.run(async () => {
      if (this.file) {
        const payload = new FormData()
        payload.append('name', this.name().trim())
        payload.append('file', this.file)
        await this.api.changeThumbnailLibrary(this.path, 'POST', payload)
      } else {
        const choice = this.choice()
        await this.api.changeThumbnailLibrary(this.path + '/selection', 'PUT', { id: choice })
      }
      this.ref.close(true)
    })
  }

  private async run(request: () => Promise<void>): Promise<void> {
    if (this.busy()) return
    this.error.set('')
    this.busy.set(true)
    this.ref.disableClose = true
    try {
      await request()
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible de modifier la vignette.')
    } finally {
      this.busy.set(false)
      this.ref.disableClose = false
    }
  }
}
