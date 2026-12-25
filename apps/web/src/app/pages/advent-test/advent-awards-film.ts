import { Component, input, output, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'

export interface AwardsFilm {
  id: string
  size: number
  previewed: boolean
}

@Component({
  selector: 'app-advent-awards-film',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <section class="ph-no-capture ph-no-replay">
      <header>
        {{ draft() ? 'Prévisualisation privée' : 'Palmarès du Quiz de l’Avent' }}
        <button mat-icon-button type="button" (click)="closed.emit(played())" aria-label="Fermer le film">
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      </header>
      @if (failed()) {
        <p role="alert">Impossible de lire ce film. {{ draft() ? 'Vérifie le fichier MP4 et réessaie.' : 'Télécharge-le pour le regarder sur ton appareil.' }}</p>
      } @else {
        <video [src]="url" controls autoplay playsinline controlsList="nodownload"
          aria-label="Film du palmarès" (playing)="onPlaying()" (ended)="closed.emit(true)"
          (error)="failed.set(true)"></video>
      }
      @if (!draft()) {
        <a mat-stroked-button [href]="url + '?download=true'" download="palmares-avent.mp4">
          <mat-icon aria-hidden="true">download</mat-icon> Télécharger le film
        </a>
      }
    </section>
  `,
  styles: `
    @use '../../shared/advent/foundation' as advent;
    :host { @include advent.foundation; display: block; height: 100%; min-height: 0; }
    section { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1fr) auto;
      background: var(--advent-surface); color: var(--advent-text); font-family: var(--advent-body-font); }
    header { display: flex; align-items: center; justify-content: space-between; padding-inline: 1rem; }
    button { min-width: 48px; min-height: 48px; }
    video { width: 100%; height: 100%; min-height: 0; object-fit: contain; background: black; }
    p { padding: 1rem; }
    a { margin: .5rem auto; min-height: 48px; }
  `,
})
export class AdventAwardsFilm {
  readonly id = input.required<string>()
  readonly draft = input.required<boolean>()
  readonly closed = output<boolean>()
  readonly started = output<void>()

  onPlaying(): void {
    if (this.played()) return
    this.played.set(true)
    if (!this.draft()) this.started.emit()
  }

  get url(): string {
    return '/v1/advent/final-awards/film/' + encodeURIComponent(this.id()) + (this.draft() ? '?draft=true' : '')
  }
  readonly failed = signal(false)
  readonly played = signal(false)
}
