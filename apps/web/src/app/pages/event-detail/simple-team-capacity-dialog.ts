import { Component, inject } from '@angular/core'
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms'
import { MatButtonModule } from '@angular/material/button'
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { HatcastDialogDismiss } from '../../shared/dialog-chrome/hatcast-dialog-dismiss'
import { ROLE_COUNT_MAX } from '../../core/events/event-types'

@Component({
  selector: 'app-simple-team-capacity-dialog',
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, HatcastDialogDismiss],
  template: `
    <h2 mat-dialog-title>Constituer une équipe</h2>
    <mat-dialog-content>
      <p>Tu pourras sélectionner les personnes disponibles et valider l’équipe.</p>
      <mat-form-field appearance="outline" style="width: 100%">
        <mat-label>Nombre de places</mat-label>
        <input matInput type="number" inputmode="numeric" min="1" [max]="max" [formControl]="capacity" />
        @if (capacity.invalid && capacity.touched) { <mat-error>Indique un nombre entier de 1 à {{ max }}.</mat-error> }
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <app-hatcast-dialog-dismiss label="annuler" />
      <button mat-flat-button type="button" [disabled]="capacity.invalid" (click)="activate()">Activer</button>
    </mat-dialog-actions>
  `,
})
export class SimpleTeamCapacityDialog {
  private readonly ref = inject(MatDialogRef<SimpleTeamCapacityDialog, number>)
  protected readonly max = ROLE_COUNT_MAX
  protected readonly capacity = new FormControl<number | null>(null, [Validators.required, Validators.min(1), Validators.max(ROLE_COUNT_MAX), control => Number.isInteger(control.value) ? null : { integer: true }])

  protected activate(): void {
    if (this.capacity.valid && this.capacity.value != null) this.ref.close(this.capacity.value)
  }
}
