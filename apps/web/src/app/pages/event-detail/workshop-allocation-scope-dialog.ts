import { Component, inject, signal } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog'
import { MatButtonModule } from '@angular/material/button'
import { MatCheckboxModule } from '@angular/material/checkbox'

@Component({
  selector: 'app-workshop-allocation-scope-dialog',
  imports: [MatDialogModule, MatButtonModule, MatCheckboxModule],
  template: `
    <h2 mat-dialog-title>Quels groupes répartir ?</h2>
    <mat-dialog-content>
      @for (role of roles; track role.roleKey) {
        <mat-checkbox class="role-check" [checked]="selected().includes(role.roleKey)"
          (change)="toggle(role.roleKey, $event.checked)">{{ role.roleLabel }}</mat-checkbox>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Annuler</button>
      <button mat-flat-button [disabled]="selected().length < 2"
        [mat-dialog-close]="selected()">Répartir</button>
    </mat-dialog-actions>
  `,
  styles: ['.role-check { display: block; min-height: 48px; } button { min-height: 48px; }'],
})
export class WorkshopAllocationScopeDialog {
  protected readonly roles = inject<{ roleKey: string; roleLabel: string }[]>(MAT_DIALOG_DATA)
  protected readonly selected = signal<string[]>([])

  protected toggle(key: string, checked: boolean) {
    this.selected.update(keys => checked ? [...keys, key] : keys.filter(k => k !== key))
  }
}
