import { Component, inject } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog'
import { HatcastDialogDismiss } from '../dialog-chrome/hatcast-dialog-dismiss'
import { PublicThumbnailPanel } from './public-thumbnail-panel'

interface PublicThumbnailDialogData {
  title: string
  endpoint: string
  kind: 'event' | 'category'
}

export function openPublicThumbnailDialog(dialog: MatDialog, data: PublicThumbnailDialogData): void {
  dialog.open(PublicThumbnailDialog, { data, width: 'min(calc(100vw - 2rem), 32rem)', maxWidth: 'none' })
}

@Component({
  selector: 'app-public-thumbnail-dialog',
  imports: [MatDialogModule, HatcastDialogDismiss, PublicThumbnailPanel],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <app-public-thumbnail-panel [endpoint]="data.endpoint" [kind]="data.kind" [editable]="true" />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <app-hatcast-dialog-dismiss label="fermer" [dialogClose]="null" />
    </mat-dialog-actions>
  `,
})
export class PublicThumbnailDialog {
  protected readonly data = inject<PublicThumbnailDialogData>(MAT_DIALOG_DATA)
}
