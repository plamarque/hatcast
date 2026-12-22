import { Component, computed, effect, inject, input, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { MatAutocompleteModule } from '@angular/material/autocomplete'
import { MatButtonModule } from '@angular/material/button'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatSnackBar } from '@angular/material/snack-bar'
import { groupRoleKeys, isCustomRoleKey, type GroupRoleCatalog, type GroupRoleLabels, type RoleKey } from '../../core/events/event-types'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'

import { DEFAULT_CUSTOM_ROLE_EMOJI, roleEmoji } from '../../shared/event-roles/event-roles'

const EMOJI_SUGGESTIONS = [
  { emoji: '🏷️', label: 'Rôle' }, { emoji: '📸', label: 'Photo' }, { emoji: '🎥', label: 'Vidéo' },
  { emoji: '🎤', label: 'Micro' }, { emoji: '🎧', label: 'Son' }, { emoji: '💡', label: 'Lumière' },
  { emoji: '🎭', label: 'Théâtre' }, { emoji: '🎨', label: 'Création' }, { emoji: '🛠️', label: 'Technique' },
  { emoji: '🤝', label: 'Accueil' }, { emoji: '🎟️', label: 'Billetterie' }, { emoji: '🏒', label: 'Hockey' },
  { emoji: '🏃', label: 'Sport' }, { emoji: '🥅', label: 'Gardien' }, { emoji: '📋', label: 'Organisation' },
]

const LABEL_FIELDS: ReadonlyArray<{key: Exclude<keyof GroupRoleLabels, 'emoji'>; title: string}> = [
  { key: 'label', title: 'Libellé' },
  { key: 'pluralLabel', title: 'Pluriel' },
  { key: 'masculineLabel', title: 'Masculin' },
  { key: 'feminineLabel', title: 'Féminin' },
  { key: 'masculinePluralLabel', title: 'Masculin pluriel' },
  { key: 'femininePluralLabel', title: 'Féminin pluriel' },
]

@Component({
  selector: 'app-troupe-roles-tab',
  imports: [FormsModule, MatAutocompleteModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <div class="roles">
      @if (loading()) { <p role="status">Chargement…</p> }
      @if (error()) { <p role="alert">Impossible de charger les rôles.</p>
        <button mat-button (click)="load()">Réessayer</button> }
      @if (!loading() && !error()) {
        @if (editing() === null) {
          <button mat-flat-button (click)="edit('')">Ajouter un rôle</button>
          @for (key of keys(); track key) {
            <div class="role">
              <span><span aria-hidden="true">{{ emojiFor(key) }} </span>{{ catalog()[key].label }} @if (catalog()[key].archived) { (archivé) }</span>
              <div class="actions">
                <button mat-button [attr.aria-label]="'Renommer ' + catalog()[key].label" (click)="edit(key)">Renommer</button>
                @if (!catalog()[key].archived) {
                  <button mat-button [attr.aria-label]="'Archiver ' + catalog()[key].label" (click)="confirmArchive.set(key)">Archiver</button>
                }
              </div>
            </div>
          }
        } @else {
          <form (ngSubmit)="save()" class="role-form">
            @if (editing() === '' || isCustomRoleKey(editing() ?? '')) {
              <mat-form-field appearance="outline">
                <mat-label>Emoji</mat-label>
                <input matInput name="emoji" [(ngModel)]="draft.emoji" [matAutocomplete]="emojiPicker" maxlength="32" />
                <mat-hint>Choisis un emoji ou saisis le tien.</mat-hint>
                <mat-autocomplete #emojiPicker="matAutocomplete">
                  @for (option of emojiSuggestions; track option.emoji) {
                    <mat-option [value]="option.emoji">{{ option.emoji }} {{ option.label }}</mat-option>
                  }
                </mat-autocomplete>
              </mat-form-field>
            }
            @for (field of fields; track field.key) {
              <mat-form-field appearance="outline">
                <mat-label>{{ field.title }}</mat-label>
                <input matInput [name]="field.key" [(ngModel)]="draft[field.key]" maxlength="128" [required]="field.key === 'label'" />
              </mat-form-field>
            }
            <div class="actions">
              <button mat-button type="button" (click)="editing.set(null)" [disabled]="saving()">Annuler</button>
              <button mat-flat-button type="submit" [disabled]="saving() || !draft.label.trim()">Enregistrer</button>
            </div>
          </form>
        }
        @if (confirmArchive(); as key) {
          <section aria-label="Confirmer l’archivage">
            <p>Archiver {{ catalog()[key].label }} ? Les places déjà proposées restent utilisables.</p>
            <div class="actions">
              <button mat-button (click)="confirmArchive.set(null)" [disabled]="saving()">Annuler</button>
              <button mat-flat-button (click)="archive(key)" [disabled]="saving()">Archiver</button>
            </div>
          </section>
        }
      }
    </div>
  `,
  styles: `
    .roles { display: grid; gap: .75rem; padding: 1rem 0; }
    .role > span { min-width: 0; overflow-wrap: anywhere; }
    .role { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .5rem; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .actions { display: flex; flex-wrap: wrap; gap: .5rem; }
    button { min-height: 48px; }
    .role-form { display: grid; gap: .5rem; }
  `,
})
export class TroupeRolesTab {
  readonly troupeId = input.required<string>()
  private readonly api = inject(TroupeApiService)
  private readonly snack = inject(MatSnackBar)
  protected readonly catalog = signal<GroupRoleCatalog>({})
  protected readonly keys = computed(() => groupRoleKeys(this.catalog()).filter(key => this.catalog()[key].scope !== 'CHOICE'))
  protected readonly loading = signal(true)
  protected readonly error = signal(false)
  protected readonly saving = signal(false)
  protected readonly editing = signal<string | null>(null)
  protected readonly confirmArchive = signal<string | null>(null)
  protected readonly fields = LABEL_FIELDS
  protected readonly emojiSuggestions = EMOJI_SUGGESTIONS
  protected readonly isCustomRoleKey = isCustomRoleKey
  protected emojiFor(key: RoleKey): string { return roleEmoji(key, this.catalog()) }
  protected draft: GroupRoleLabels = this.emptyDraft()

  constructor() { effect(() => { this.troupeId(); void this.load() }) }

  private emptyDraft(): GroupRoleLabels {
    return { emoji: DEFAULT_CUSTOM_ROLE_EMOJI, label: '', pluralLabel: '', masculineLabel: '', feminineLabel: '', masculinePluralLabel: '', femininePluralLabel: '' }
  }

  protected async load(): Promise<void> {
    const id = this.troupeId()
    this.loading.set(true)
    this.editing.set(null)
    this.confirmArchive.set(null)
    const result = await this.api.listRoles(id)
    if (id !== this.troupeId()) return
    this.loading.set(false)
    this.error.set(!result.ok)
    if (result.data) this.catalog.set(result.data)
  }

  protected edit(key: string): void {
    this.confirmArchive.set(null)
    this.draft = key ? { ...this.catalog()[key], emoji: roleEmoji(key as RoleKey, this.catalog()) } : this.emptyDraft()
    this.editing.set(key)
  }

  protected async save(): Promise<void> {
    const key = this.editing()
    const label = this.draft.label.trim()
    if (key === null || !label || this.saving()) return
    const pluralLabel = this.draft.pluralLabel.trim() || label
    const labels: GroupRoleLabels = {
      label,
      ...(key === '' || isCustomRoleKey(key) ? { emoji: this.draft.emoji?.trim() || DEFAULT_CUSTOM_ROLE_EMOJI } : {}),
      pluralLabel,
      masculineLabel: this.draft.masculineLabel.trim() || label,
      feminineLabel: this.draft.feminineLabel.trim() || label,
      masculinePluralLabel: this.draft.masculinePluralLabel.trim() || pluralLabel,
      femininePluralLabel: this.draft.femininePluralLabel.trim() || pluralLabel,
    }
    const id = this.troupeId()
    this.saving.set(true)
    const result = await (key ? this.api.renameRole(id, key, labels) : this.api.createRole(id, labels))
    this.saving.set(false)
    if (id !== this.troupeId()) return
    if (result.data) { this.catalog.set(result.data); this.editing.set(null) }
    this.snack.open(result.ok ? 'Rôle enregistré.' : result.errorMessage ?? 'Enregistrement impossible.', 'OK', { duration: 5000 })
  }

  protected async archive(key: string): Promise<void> {
    const id = this.troupeId()
    if (this.saving()) return
    this.saving.set(true)
    const result = await this.api.archiveRole(id, key)
    this.saving.set(false)
    if (id !== this.troupeId()) return
    if (result.data) { this.catalog.set(result.data); this.confirmArchive.set(null) }
    this.snack.open(result.ok ? 'Rôle archivé.' : result.errorMessage ?? 'Archivage impossible.', 'OK', { duration: 5000 })
  }
}
