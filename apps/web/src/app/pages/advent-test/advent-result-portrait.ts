import { Component, inject } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog'
import { HatcastDialogDismiss } from '../../shared/dialog-chrome/hatcast-dialog-dismiss'

export interface AdventResultPortraitData {
  name: string
  portrait: string
}

@Component({
  selector: 'app-advent-result-portrait',
  imports: [MatDialogModule, HatcastDialogDismiss],
  template: `
    <div class="ph-no-replay ph-no-capture">
      <h2 mat-dialog-title>{{ data.name }}</h2>
      <mat-dialog-content>
        <img [src]="data.portrait" [alt]="'Lutin en pied · ' + data.name">
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <app-hatcast-dialog-dismiss label="fermer" [dialogClose]="true" />
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    @use '../../shared/advent/foundation' as advent;
    :host {
      @include advent.foundation;
      display: block;
      background: var(--hatcast-avent-cream);
      --mat-sys-primary: var(--hatcast-avent-green);
      --mat-button-text-container-height: 48px;
    }
    h2[mat-dialog-title] {
      color: var(--hatcast-avent-ink);
      font-family: var(--advent-heading-font);
      overflow-wrap: anywhere;
    }
    img {
      display: block;
      width: 100%;
      height: min(50dvh, 26rem);
      object-fit: contain;
    }
  `,
})
export class AdventResultPortrait {
  readonly data = inject<AdventResultPortraitData>(MAT_DIALOG_DATA)
}
