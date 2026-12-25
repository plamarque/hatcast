import { Component, OnDestroy, inject, input, signal } from '@angular/core'
import { MatIconModule } from '@angular/material/icon'
import { DomSanitizer, SafeHtml, SafeResourceUrl } from '@angular/platform-browser'
import { MatButtonModule } from '@angular/material/button'
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog'

type ReadPreview = (signal: AbortSignal) => Promise<ArrayBuffer | null>

@Component({
  selector: 'app-advent-awards-preview',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  template: `
    <section class="ph-no-replay ph-no-capture">
      <header>
        <span>{{ isFinal ? 'Palmarès du Quiz de l’Avent' : 'Palmarès provisoire' }}</span>
        <button mat-icon-button mat-dialog-close type="button" aria-label="Fermer la cinématique"><mat-icon aria-hidden="true">close</mat-icon></button>
      </header>
      @if (inlineSource(); as html) {
        <iframe [title]="isFinal ? 'Palmarès du Quiz de l’Avent' : 'Cinématique fictive de recette'" sandbox="allow-scripts"
          referrerpolicy="no-referrer" [srcdoc]="html"></iframe>
      } @else if (source(); as url) {
        <iframe title="Palmarès provisoire du 13 décembre à 19 h 37" sandbox="allow-scripts"
          referrerpolicy="no-referrer" [src]="url"></iframe>
      } @else if (failed()) {
        <div><p role="alert">Impossible de charger le palmarès provisoire.</p>
          <button mat-stroked-button type="button" (click)="load()">Réessayer</button></div>
      } @else {
        <p role="status">Chargement du palmarès…</p>
      }
    </section>
  `,
  styles: `
    @use '../../shared/advent/foundation' as advent;
    :host { @include advent.foundation; display: block; height: 100%; }
    section { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1fr);
      background: var(--advent-surface); color: var(--advent-text); font-family: var(--advent-body-font); }
    header { display: flex; align-items: center; justify-content: space-between; padding-inline: 1rem;
      min-height: 48px; --mat-button-text-container-height: 48px; font-family: var(--advent-heading-font); }
    button { min-height: 48px; }
    iframe { display: block; width: 100%; height: 100%; border: 0; }
    section > div, section > p { padding-inline: 1rem; }
  `,
})
export class AdventAwardsPreview implements OnDestroy {
  private readonly data = inject<ReadPreview | { read: ReadPreview; isFinal: boolean }>(MAT_DIALOG_DATA)
  private readonly read = typeof this.data === 'function' ? this.data : this.data.read
  readonly isFinal = typeof this.data !== 'function' && this.data.isFinal
  private readonly dialog = inject(MatDialogRef<AdventAwardsPreview>)
  private readonly sanitizer = inject(DomSanitizer)
  private controller?: AbortController
  private url?: string
  readonly source = signal<SafeResourceUrl | null>(null)
  readonly inlineSource = signal<SafeHtml | null>(null)
  readonly failed = signal(false)

  ngOnInit(): void { void this.load() }

  async load(): Promise<void> {
    this.clear()
    this.failed.set(false)
    const controller = new AbortController()
    this.controller = controller
    const timeout = setTimeout(() => controller.abort(), 20_000)
    try {
      const artifact = await this.read(controller.signal)
      if (controller.signal.aborted) throw new Error('Interrupted')
      if (!artifact) { this.dialog.close(); return }
      const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"
      // The CSP comes before every byte of the reviewed standalone document.
      const prefix = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">`
      if (typeof this.data !== 'function') {
        this.inlineSource.set(this.sanitizer.bypassSecurityTrustHtml(prefix + new TextDecoder().decode(artifact)))
        return
      }
      this.url = URL.createObjectURL(new Blob([prefix, new Uint8Array(artifact)], { type: 'text/html;charset=utf-8' }))
      this.source.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.url))
    } catch {
      if (this.controller === controller) this.failed.set(true)
    } finally { clearTimeout(timeout) }
  }

  clear(): void {
    this.controller?.abort()
    this.controller = undefined
    this.source.set(null)
    this.inlineSource.set(null)
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = undefined
  }

  ngOnDestroy(): void { this.clear() }
}

@Component({
  selector: 'app-advent-awards-preview-trigger',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (finalCeremony()) {
      <button mat-icon-button type="button" aria-label="Découvrir le palmarès" title="Palmarès" (click)="open($event)">
        <mat-icon aria-hidden="true">workspace_premium</mat-icon>
      </button>
    } @else if (localSample() || label() === 'Découvrir le palmarès') {
      <button mat-flat-button type="button" (click)="open($event)">{{ label() }}</button>
    } @else {
      <button mat-stroked-button type="button" (click)="open($event)">{{ label() }}</button>
    }`,
  styles: `:host { display: block; text-align: center; } button { min-height: 48px; }`,
})
export class AdventAwardsPreviewTrigger implements OnDestroy {
  readonly read = input.required<ReadPreview>()
  readonly label = input('Voir le palmarès provisoire')
  readonly localSample = input(false)
  readonly finalCeremony = input(false)
  private readonly dialog = inject(MatDialog)
  private viewer?: MatDialogRef<AdventAwardsPreview>

  open(event: Event): void {
    if (this.viewer) return
    const viewer = this.dialog.open(AdventAwardsPreview, {
      data: this.localSample() ? { read: this.read(), isFinal: this.finalCeremony() } : this.read(), ariaLabel: this.finalCeremony() ? 'Palmarès du Quiz de l’Avent' : 'Palmarès provisoire', autoFocus: 'first-tabbable', restoreFocus: event.currentTarget as HTMLElement,
      width: '100vw', maxWidth: '60rem', height: '100dvh', maxHeight: '100dvh',
    })
    this.viewer = viewer
    viewer.beforeClosed().subscribe(() => viewer.componentInstance?.clear())
    viewer.afterClosed().subscribe(() => { this.viewer = undefined })
  }

  ngOnDestroy(): void { this.viewer?.close() }
}
