import { afterNextRender, Component, ElementRef, inject, Injector, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { Router } from '@angular/router'
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog'

export interface AdventElfImages {
  portrait: string
  avatarPortrait?: string | null
  giftIllustration?: string | null
  bonusAvailable?: boolean
  portraitAvailable?: boolean
  savePortrait: () => Promise<AdventPortraitReward>
}

export interface AdventPortraitReward {
  points: number
  simulated: boolean
}

@Component({
  selector: 'app-advent-elf-picker',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  template: `
    <div class="advent-elf-picker">
      <mat-dialog-content>
        <div class="advent-elf-picker__scene">
          <button mat-icon-button mat-dialog-close type="button" class="advent-elf-picker__close" aria-label="Fermer" [disabled]="saving()">
            <mat-icon aria-hidden="true">close</mat-icon>
          </button>
          <h2 mat-dialog-title>{{ reward()?.simulated ? 'Portrait simulé' : reward() ? 'Portrait mis à jour !' : 'Emporte ton lutin !' }}</h2>
          <span class="advent-elf-picker__star advent-elf-picker__star--left" aria-hidden="true">✦</span>
          <span class="advent-elf-picker__star advent-elf-picker__star--right" aria-hidden="true">✧</span>
          @if (reward() || confirming()) {
            <img class="advent-elf-picker__elf ph-no-replay ph-no-capture" [src]="images.avatarPortrait || images.portrait" alt="Ton portrait de lutin">
          } @else {
            <div class="advent-elf-picker__choices ph-no-replay ph-no-capture">
              @if (images.portraitAvailable !== false) {
                <div class="advent-elf-picker__choice">
                  <img class="advent-elf-picker__choice-image advent-elf-picker__choice-image--avatar" [src]="images.avatarPortrait || images.portrait" alt="Ton portrait de lutin">
                  <button mat-flat-button type="button" (click)="confirming.set(true)">Utiliser comme portrait @if (images.bonusAvailable) { · +10 points }</button>
                </div>
              }
              <div class="advent-elf-picker__choice">
                <img class="advent-elf-picker__choice-image" [src]="images.giftIllustration || images.portrait" alt="Ton lutin en entier">
                <a mat-stroked-button [href]="images.giftIllustration || images.portrait" download="mon-lutin">Télécharger mon lutin</a>
              </div>
            </div>
          }
        </div>
      </mat-dialog-content>
      @if (reward() || confirming()) { <mat-dialog-actions>
        @if (reward(); as saved) {
          <div #success class="advent-elf-picker__reward ph-no-replay" role="status" tabindex="-1">
            @if (saved.points > 0) {
              <strong>+{{ saved.points }} points</strong>
              <p>Bonus Avent{{ saved.simulated ? ' simulé' : '' }}</p>
            } @else {
              <p>Bonus de 10 points déjà crédité.</p>
            }
          </div>
          @if (!saved.simulated) {
            <button mat-flat-button type="button" (click)="openAccount()">Voir mon portrait dans Mon compte</button>
          }
          <button [matButton]="saved.simulated ? 'filled' : 'outlined'" mat-dialog-close type="button">Continuer</button>
        } @else if (confirming()) {
          <p>Remplacer ton portrait HatCast par celui de ton lutin ? @if (images.bonusAvailable) { Tu gagneras 10 points dans l’Avent. }</p>
          <button mat-flat-button type="button" [disabled]="saving()" (click)="save()">{{ saving() ? 'Enregistrement…' : 'Confirmer' }}</button>
          @if (error()) { <p role="alert">Impossible de mettre à jour ton portrait. Tu peux réessayer.</p> }
          <button mat-button type="button" [disabled]="saving()" (click)="cancel()">Annuler</button>
        }
      </mat-dialog-actions> }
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
    .advent-elf-picker__choices { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(auto-fit, minmax(125px, 1fr)); gap: .75rem; padding: .5rem .75rem 1rem; }
    .advent-elf-picker__choice { display: flex; flex-direction: column; align-items: stretch; gap: .5rem; min-width: 0; padding: .5rem; border: 1px solid var(--hatcast-avent-gold); border-radius: .75rem; background: var(--hatcast-avent-cream); }
    .advent-elf-picker__choice-image { width: 100%; height: clamp(9rem, 32dvh, 13rem); object-fit: contain; object-position: center; }
    .advent-elf-picker__choice-image--avatar { border-radius: 50%; }
    .advent-elf-picker__choice :is(a, button) { min-width: 0; min-height: 48px; height: auto; padding: .4rem; white-space: normal; line-height: 1.2; }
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
    .advent-elf-picker__reward {
      padding: .5rem 0 1rem;
    }
    .advent-elf-picker__reward strong {
      display: block;
      font: 700 clamp(2.4rem, 11vw, 3.8rem)/1.15 var(--advent-heading-font);
      animation: advent-portrait-points .65s ease-out;
    }
    @keyframes advent-portrait-points {
      from { transform: translateY(.4rem) scale(.8); }
      60% { transform: scale(1.09); }
    }
    @keyframes advent-elf-unveil {
      from { opacity: 0; transform: translateY(.65rem) scale(.96); }
      to { opacity: 1; transform: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .advent-elf-picker__elf, .advent-elf-picker__star, .advent-elf-picker__reward strong { animation: none; }
    }
  `,
})
export class AdventElfPicker {
  readonly images = inject<AdventElfImages>(MAT_DIALOG_DATA)
  readonly confirming = signal(false)
  readonly reward = signal<AdventPortraitReward | null>(null)
  readonly saving = signal(false)
  readonly error = signal(false)
  private readonly dialog = inject(MatDialogRef<AdventElfPicker>)
  private readonly injector = inject(Injector)
  private readonly router = inject(Router)
  private readonly success = viewChild<ElementRef<HTMLElement>>('success')

  cancel(): void {
    this.confirming.set(false)
    this.error.set(false)
  }

  openAccount(): void {
    this.dialog.close()
    void this.router.navigateByUrl('/compte')
  }

  async save(): Promise<void> {
    if (this.saving()) return
    this.error.set(false)
    this.saving.set(true)
    this.dialog.disableClose = true
    try {
      this.reward.set(await this.images.savePortrait())
      afterNextRender(() => this.success()?.nativeElement.focus(), { injector: this.injector })
    } catch {
      this.error.set(true)
    } finally {
      this.saving.set(false)
      this.dialog.disableClose = false
    }
  }
}
