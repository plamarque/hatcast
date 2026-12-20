import { Component, computed, effect, inject, input, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatSlideToggleModule } from '@angular/material/slide-toggle'
import { MatExpansionModule } from '@angular/material/expansion'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { DrawSettings, TroupeApiService } from '../../core/troupes/troupe-api.service'

@Component({
  selector: 'app-troupe-draw-settings-tab',
  imports: [MatButtonModule, MatIconModule, MatSlideToggleModule, MatExpansionModule, MatProgressSpinnerModule],
  template: `
    <section class="draw-settings">
      @if (loading()) {
        <mat-spinner diameter="32" aria-label="Chargement des réglages" />
      } @else if (draft(); as settings) {
        <mat-slide-toggle [checked]="settings.enabledByDefault" [disabled]="saving()"
          (change)="setEnabled($event.checked)">Activer le tirage au sort</mat-slide-toggle>

        @if (drawEnabled()) {
          <mat-expansion-panel class="role-priority">
            <mat-expansion-panel-header>
              <mat-panel-title>Ordre de tirage des rôles</mat-panel-title>
            </mat-expansion-panel-header>
            <p>Commun à toutes les formules. Une personne tirée pour un rôle ne peut plus être tirée pour un rôle suivant.</p>
            <ol>
              @for (role of settings.roles; track role.key; let i = $index) {
                <li>
                  <span>{{ role.label }} @if (role.archived) { <small>(archivé)</small> }</span>
                  <button mat-icon-button [disabled]="i === 0 || saving()" [attr.aria-label]="'Monter ' + role.label" (click)="move(i, -1)"><mat-icon aria-hidden="true">arrow_upward</mat-icon></button>
                  <button mat-icon-button [disabled]="i === settings.roles.length - 1 || saving()" [attr.aria-label]="'Descendre ' + role.label" (click)="move(i, 1)"><mat-icon aria-hidden="true">arrow_downward</mat-icon></button>
                </li>
              }
            </ol>
          </mat-expansion-panel>
        }
      }
      @if (saving()) { <p role="status">Enregistrement…</p> }
      @else if (message()) { <p role="status">{{ message() }}</p> }
      @if (!loading() && !draft()) { <button mat-stroked-button (click)="load(troupeId())">Réessayer</button> }
    </section>
  `,
  styles: `
    .draw-settings { display: grid; gap: .75rem; padding: 1rem 0; }
    p { font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); margin: 0; }
    mat-slide-toggle { min-height: 48px; display: flex; align-items: center; }
    .role-priority { box-shadow: none; border: 1px solid var(--mat-sys-outline-variant); }
    mat-expansion-panel-header { min-height: 48px; }
    .role-priority p { margin-bottom: .75rem; }
    ol { margin: 0; padding-inline-start: 1.5rem; }
    li { padding-block: .25rem; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    li span { display: inline-block; width: calc(100% - 104px); overflow-wrap: anywhere; vertical-align: middle; }
    button[mat-icon-button] { width: 48px; height: 48px; }
    button[mat-stroked-button] { min-height: 48px; justify-self: start; }
  `,
})
export class TroupeDrawSettingsTab {
  readonly troupeId = input.required<string>()
  private readonly api = inject(TroupeApiService)
  protected readonly draft = signal<DrawSettings | null>(null)
  readonly drawEnabled = computed(() => this.draft()?.enabledByDefault === true)
  protected readonly loading = signal(true)
  protected readonly saving = signal(false)
  protected readonly message = signal('')
  private revision = 0

  constructor() {
    effect(() => { void this.load(this.troupeId()) })
  }

  protected async load(id: string): Promise<void> {
    const revision = ++this.revision
    this.loading.set(true)
    this.draft.set(null)
    this.saving.set(false)
    this.message.set('')
    const result = await this.api.drawSettings(id)
    if (revision !== this.revision) return
    this.draft.set(result.data ?? null)
    if (!result.ok) this.message.set('Impossible de charger les réglages du tirage.')
    this.loading.set(false)
  }

  protected setEnabled(enabledByDefault: boolean): void {
    const current = this.draft()
    if (!current || this.saving() || current.enabledByDefault === enabledByDefault) return
    void this.persist({ ...current, enabledByDefault })
  }

  protected move(index: number, offset: number): void {
    const current = this.draft()
    if (!current || this.saving()) return
    const roles = [...current.roles]
    const destination = index + offset
    if (destination < 0 || destination >= roles.length) return
    ;[roles[index], roles[destination]] = [roles[destination], roles[index]]
    void this.persist({ ...current, roles })
  }

  private async persist(settings: DrawSettings): Promise<void> {
    const id = this.troupeId()
    const revision = this.revision
    this.draft.set(settings)
    this.saving.set(true)
    this.message.set('')
    const result = await this.api.drawSettings(id, settings)
    if (revision !== this.revision) return
    if (result.ok && result.data) {
      this.draft.set(result.data)
      this.message.set('Réglages enregistrés.')
    } else {
      const current = await this.api.drawSettings(id)
      if (revision !== this.revision) return
      this.draft.set(current.ok ? current.data ?? null : null)
      this.message.set(result.errorMessage ?? 'Impossible d’enregistrer les réglages.')
    }
    this.saving.set(false)
  }
}
