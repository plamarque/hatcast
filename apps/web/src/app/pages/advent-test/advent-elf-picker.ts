import { Component, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog'

export interface AdventElfImages {
  portrait: string
  giftIllustration?: string | null
}

export interface AdventElfAvatarChoice {
  action: 'avatar'
}

@Component({
  selector: 'app-advent-elf-picker',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  template: `
    <div class="advent-elf-picker">
      <mat-dialog-content>
        <div class="advent-elf-picker__scene">
          <button mat-icon-button mat-dialog-close type="button" class="advent-elf-picker__close" aria-label="Fermer">
            <mat-icon aria-hidden="true">close</mat-icon>
          </button>
          <h2 mat-dialog-title>Emporte ton lutin !</h2>
          <span class="advent-elf-picker__star advent-elf-picker__star--left" aria-hidden="true">✦</span>
          <span class="advent-elf-picker__star advent-elf-picker__star--right" aria-hidden="true">✧</span>
          <img class="advent-elf-picker__elf ph-no-replay ph-no-capture" [src]="images.giftIllustration || images.portrait" alt="Ton lutin">
        </div>
      </mat-dialog-content>
      <mat-dialog-actions>
        @if (confirming()) {
          <p>Remplacer ton portrait HatCast par celui de ton lutin ?</p>
          <button mat-flat-button type="button" [mat-dialog-close]="avatarChoice">Confirmer</button>
          <button mat-button type="button" (click)="confirming.set(false)">Annuler</button>
        } @else {
          <button mat-flat-button type="button" (click)="confirming.set(true)">Utiliser comme portrait sur HatCast</button>
          <a mat-stroked-button class="ph-no-replay ph-no-capture" [href]="images.giftIllustration || images.portrait" download="mon-lutin">Télécharger mon lutin</a>
        }
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    @use '../../shared/advent/foundation' as advent;
    .advent-elf-picker {
      @include advent.foundation;
      color: var(--hatcast-avent-green);
      background: var(--hatcast-avent-cream);
    }
    mat-dialog-content.mat-mdc-dialog-content { padding: 0; max-height: none; }
    .advent-elf-picker__scene {
      position: relative;
      isolation: isolate;
      overflow: hidden;
      text-align: center;
      background: radial-gradient(ellipse at 50% 48%, var(--hatcast-avent-green), var(--hatcast-avent-ink));
      border-bottom: .15rem solid var(--hatcast-avent-gold);
    }
    .advent-elf-picker__scene::after {
      content: '';
      position: absolute;
      inset: auto 0 0;
      height: 45%;
      pointer-events: none;
      background: url('/advent/snowy-foliage-v1.webp') center bottom / 100% auto no-repeat;
    }
    h2[mat-dialog-title] {
      margin: 0;
      padding: .8rem 2.85rem .25rem;
      color: var(--hatcast-avent-cream);
      font: 700 clamp(1.25rem, 5.5vw, 1.8rem)/1.2 var(--advent-heading-font);
    }
    .advent-elf-picker__close.mat-mdc-icon-button {
      position: absolute;
      top: .15rem;
      right: .15rem;
      z-index: 2;
      color: var(--hatcast-avent-cream);
    }
    .advent-elf-picker__elf {
      display: block;
      position: relative;
      z-index: 1;
      width: 76%;
      height: clamp(8.5rem, 40dvh, 15rem);
      margin: auto;
      object-fit: contain;
      object-position: center bottom;
      filter: drop-shadow(0 0 .75rem var(--advent-glow-soft));
      animation: advent-elf-unveil .6s ease-out both;
    }
    .advent-elf-picker__star {
      position: absolute;
      top: 37%;
      color: var(--advent-glow);
      text-shadow: 0 0 .8rem var(--hatcast-avent-gold);
      font-size: 1.6rem;
      animation: advent-elf-unveil .75s .2s ease-out both;
    }
    .advent-elf-picker__star--left { left: 10%; }
    .advent-elf-picker__star--right { top: 55%; right: 9%; }
    mat-dialog-actions {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: .45rem;
      padding: .8rem;
      text-align: center;
    }
    mat-dialog-actions p { margin: 0; }
    mat-dialog-actions :is(a, button) {
      margin: 0;
      min-height: 48px;
      height: auto;
      padding-block: .4rem;
      white-space: normal;
    }
    @keyframes advent-elf-unveil {
      from { opacity: 0; transform: translateY(.65rem) scale(.96); }
      to { opacity: 1; transform: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .advent-elf-picker__elf, .advent-elf-picker__star { animation: none; }
    }
  `,
})
export class AdventElfPicker {
  readonly images = inject<AdventElfImages>(MAT_DIALOG_DATA)
  readonly confirming = signal(false)
  readonly avatarChoice: AdventElfAvatarChoice = { action: 'avatar' }
}
