import { Component, effect, inject, input, output, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { MatButtonModule } from '@angular/material/button'
import { MatDialog, MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatListModule } from '@angular/material/list'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar } from '@angular/material/snack-bar'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { map } from 'rxjs'

import { auditActionLabel } from '../../core/audit/audit-labels'
import { SeasonApiService, type SeasonArchive, type SeasonResponse } from '../../core/seasons/season-api.service'
import { ConfirmDialog, type ConfirmDialogData } from '../seasons-list/confirm-dialog'

@Component({
  selector: 'app-season-archives',
  imports: [MatButtonModule, MatDialogModule, MatIconModule, MatListModule, MatProgressSpinnerModule, RouterLink],
  templateUrl: './season-archives.html',
  styleUrl: './season-archives.scss',
})
export class SeasonArchives {
  readonly troupeId = input.required<string>()
  readonly reactivated = output<SeasonResponse>()
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly api = inject(SeasonApiService)
  private readonly dialog = inject(MatDialog)
  private readonly snack = inject(MatSnackBar)
  protected readonly archiveId = toSignal(this.route.queryParamMap.pipe(map(q => q.get('archive'))))
  protected readonly archives = signal<SeasonResponse[] | null>(null)
  protected readonly detail = signal<SeasonArchive | null>(null)
  protected readonly loading = signal(true)
  protected readonly saving = signal(false)
  protected readonly auditActionLabel = auditActionLabel
  private readonly date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'Europe/Paris' })

  constructor() {
    effect(onCleanup => {
      const troupeId = this.troupeId()
      const id = this.archiveId()
      this.loading.set(true)
      this.archives.set(null)
      this.detail.set(null)
      let current = true
      onCleanup(() => { current = false })
      const request = id
        ? this.api.getArchive(troupeId, id).then(data => { if (current) this.detail.set(data) })
        : this.api.getArchives(troupeId).then(data => { if (current) this.archives.set(data) })
      void request.then(() => { if (current) this.loading.set(false) })
    })
  }

  protected formatDate(value: string): string {
    return this.date.format(new Date(value))
  }

  protected confirmReactivate(season: SeasonResponse): void {
    this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: 'Réactiver la saison',
        message: `Réactiver « ${season.title} » ? Elle sera de nouveau visible pour les personnes autorisées.`,
        confirmLabel: 'Réactiver',
      },
    }).afterClosed().subscribe(confirmed => {
      if (confirmed && season.troupeId === this.troupeId()) void this.reactivate(season)
    })
  }

  private async reactivate(season: SeasonResponse): Promise<void> {
    this.saving.set(true)
    const result = await this.api.reactivateSeason(season.id)
    this.saving.set(false)
    if (!result.ok || !result.data?.active || result.data.archived) {
      this.snack.open('Réactivation impossible.', 'OK', { duration: 5000 })
      return
    }
    this.reactivated.emit(result.data)
    this.snack.open('Saison réactivée.', 'OK', { duration: 4000 })
    if (this.archiveId() === season.id) {
      await this.router.navigate([], { relativeTo: this.route, queryParams: { onglet: 'spectacles', vue: 'archives' }, replaceUrl: true })
    }
  }
}
