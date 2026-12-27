import { Component, effect, inject, viewChild } from '@angular/core'
import { A11yModule } from '@angular/cdk/a11y'
import { MatButtonModule } from '@angular/material/button'
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog'

import { HatcastDialogDismiss } from '../dialog-chrome/hatcast-dialog-dismiss'
import { AGENDA_TIME_ZONE } from '../../pages/season-home/season-events.utils'
import { GoogleCalendarIndicator } from '../google-calendar/google-calendar-indicator'
import { AvailabilityForm, type AvailabilityFormSavedPayload } from './availability-form'
import type { AvailabilityDialogData, AvailabilityDialogResult } from './availability-dialog.types'

export type { AvailabilityDialogData, AvailabilityDialogResult } from './availability-dialog.types'

@Component({
  selector: 'app-availability-dialog',
  imports: [A11yModule, HatcastDialogDismiss, MatButtonModule, MatDialogModule, AvailabilityForm, GoogleCalendarIndicator],
  templateUrl: './availability-dialog.html',
  styleUrl: './availability-dialog.scss',
})
export class AvailabilityDialog {
  private readonly dialogRef = inject(MatDialogRef<AvailabilityDialog, AvailabilityDialogResult>)
  readonly data = inject<AvailabilityDialogData>(MAT_DIALOG_DATA)
  protected readonly form = viewChild(AvailabilityForm)

  constructor() {
    effect(() => { this.dialogRef.disableClose = this.form()?.saving() ?? false })
  }

  protected readonly formattedDate = formatEventDate(this.data.eventStartsAt, this.data.startTimeKnown)
  protected readonly compactDate = formatEventDate(this.data.eventStartsAt, this.data.startTimeKnown, true)

  protected close(): void {
    if (!this.form()?.saving()) this.dialogRef.close()
  }

  protected onSaved(result: AvailabilityFormSavedPayload): void {
    this.dialogRef.close({ status: result.status, roleKeys: result.roleKeys, comment: result.comment,
      ...(result.availabilityCounts ? { availabilityCounts: result.availabilityCounts } : {}) })
  }

}

function formatEventDate(iso: string, startTimeKnown = true, compact = false): string {
  const d = new Date(iso)
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: compact ? 'short' : 'long',
    day: 'numeric',
    month: compact ? 'short' : 'long',
    ...(!compact ? { year: 'numeric' } : {}),
    ...(startTimeKnown ? { hour: '2-digit', minute: '2-digit' } : {}),
    timeZone: AGENDA_TIME_ZONE,
  }).format(d)
}
