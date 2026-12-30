import { Component, computed, inject, OnInit, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatCardModule } from '@angular/material/card'
import { MatDialog, MatDialogModule } from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSelectChange, MatSelectModule } from '@angular/material/select'
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar'
import { Router, RouterLink } from '@angular/router'

import { MemberDisplayNameService } from '../../core/account/member-display-name.service'
import { AuthApiService, type UserSummary } from '../../core/auth/auth-api.service'
import { DemoTroupeJoinService } from '../../core/troupes/demo-troupe-join.service'
import { rememberCurrentUrlForPostLogin } from '../../core/navigation/auth-redirect.helper'
import { clearLastVisitedSeasonSlug } from '../../core/navigation/last-visited-season-storage'
import { saisonWorkspacePath } from '../../core/navigation/troupe-routes'
import {
  type SeasonResponse,
  SeasonApiService,
} from '../../core/seasons/season-api.service'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { UserAccountMenuItemsComponent } from '../../shared/user-account-menu/user-account-menu-items'
import { UserAvatarComponent } from '../../shared/user-avatar/user-avatar'
import { ConfirmDialog, type ConfirmDialogData } from './confirm-dialog'
import { SeasonFormDialog, type SeasonFormDialogData } from './season-form-dialog'

/** Tri par défaut côté API : `createdAt` décroissant ; pagination : 20 par page. */
const PAGE_SIZE = 20

@Component({
  selector: 'app-seasons-list',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatMenuModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSnackBarModule,
    RouterLink,
    UserAccountMenuItemsComponent,
    UserAvatarComponent,
  ],
  templateUrl: './seasons-list.html',
  styleUrl: './seasons-list.scss',
})
export class SeasonsList implements OnInit {
  private readonly auth = inject(AuthApiService)
  private readonly api = inject(SeasonApiService)
  private readonly troupeApi = inject(TroupeApiService)
  private readonly troupeContext = inject(TroupeContextService)
  private readonly demoJoin = inject(DemoTroupeJoinService)
  private readonly router = inject(Router)
  private readonly snack = inject(MatSnackBar)
  private readonly dialog = inject(MatDialog)
  protected readonly memberDisplayName = inject(MemberDisplayNameService)

  protected readonly loadingSession = signal(true)
  protected readonly loadingList = signal(false)
  protected readonly loadError = signal(false)
  protected readonly joiningDemo = this.demoJoin.joining
  protected readonly hasMembership = signal(false)
  protected readonly canManageSeasons = signal(false)
  protected readonly platformAdmin = signal(false)
  protected readonly user = signal<UserSummary | null>(null)
  protected readonly canDeleteSeason = computed(
    () => this.canManageSeasons() || this.platformAdmin(),
  )
  protected readonly canManageMembers = computed(
    () =>
      this.selectedTroupe()?.membership.baselineRole === 'TROUPE_ADMIN' ||
      this.platformAdmin(),
  )
  protected readonly seasons = signal<SeasonResponse[]>([])
  protected readonly troupeId = signal<string | null>(null)
  protected readonly totalElements = signal(0)
  protected readonly pageIndex = signal(0)
  protected readonly pageSize = PAGE_SIZE
  protected readonly activeTroupes = this.troupeContext.activeTroupes
  protected readonly selectedTroupe = this.troupeContext.selectedTroupe

  async ngOnInit(): Promise<void> {
    clearLastVisitedSeasonSlug()
    const r = await this.auth.ensureHatcastSession()
    if (!r.ok || !r.data) {
      this.snack.open(
        'Votre session a expiré ou vous n’êtes pas connecté.',
        'OK',
        { duration: 6000 },
      )
      rememberCurrentUrlForPostLogin(this.router)
      await this.router.navigate(['/connexion'], { replaceUrl: true })
      return
    }
    this.loadingSession.set(false)
    this.platformAdmin.set(r.data.platformAdmin === true)
    this.user.set(r.data.user)
    this.memberDisplayName.syncSessionUser(r.data.user.slug ?? null)
    void this.memberDisplayName.loadFromApi()
    await this.loadTroupeAndSeasons(0)
  }

  protected userDisplayLabel(u: UserSummary): string {
    return this.troupeContext.currentUserDisplayLabel(u)
  }

  protected async joinDemoTroupe(): Promise<void> {
    await this.demoJoin.join()
  }

  protected async loadTroupeAndSeasons(page: number): Promise<boolean> {
    this.loadingList.set(true)
    this.loadError.set(false)
    const loaded = await this.troupeContext.load()
    if (!loaded) {
      this.loadingList.set(false)
      this.loadError.set(true)
      this.snack.open('Impossible de charger vos troupes.', 'OK', { duration: 6000 })
      return false
    }
    return this.loadSelectedTroupeSeasons(page)
  }

  private async loadSelectedTroupeSeasons(page: number): Promise<boolean> {
    const troupe = this.selectedTroupe()
    if (!troupe) {
      this.loadError.set(false)
      this.hasMembership.set(false)
      this.canManageSeasons.set(false)
      this.troupeId.set(null)
      this.seasons.set([])
      this.totalElements.set(0)
      this.loadingList.set(false)
      return true
    }
    this.loadError.set(false)
    this.hasMembership.set(true)
    const tid = troupe.id
    this.troupeId.set(tid)
    this.canManageSeasons.set(troupe.membership.baselineRole === 'TROUPE_ADMIN')
    const sr = await this.api.listSeasons(tid, page, PAGE_SIZE)
    this.loadingList.set(false)
    if (!sr.ok || !sr.data) {
      this.snack.open('Impossible de charger les saisons.', 'OK', { duration: 6000 })
      return false
    }
    this.seasons.set(sr.data.content)
    this.totalElements.set(sr.data.totalElements)
    this.pageIndex.set(sr.data.page)
    return true
  }

  protected onPage(ev: PageEvent): void {
    void this.loadTroupeAndSeasons(ev.pageIndex)
  }

  protected onTroupeChange(ev: MatSelectChange): void {
    const troupeId = String(ev.value)
    if (troupeId === this.troupeId()) {
      return
    }
    if (!this.troupeContext.selectTroupe(troupeId)) {
      this.snack.open('Troupe introuvable.', 'OK', { duration: 5000 })
      return
    }
    this.dialog.closeAll()
    this.pageIndex.set(0)
    this.loadingList.set(true)
    void this.loadSelectedTroupeSeasons(0)
  }

  protected openCard(season: SeasonResponse): void {
    const troupe = this.selectedTroupe()
    if (!troupe) {
      return
    }
    void this.router.navigate(saisonWorkspacePath(troupe.slug, season.slug))
  }

  protected openCreate(): void {
    const tid = this.troupeId()
    if (!tid) {
      return
    }
    if (!this.canManageSeasons()) {
      this.snack.open('Vous ne pouvez pas créer de saison dans cette troupe.', 'OK', { duration: 5000 })
      return
    }
    const ref = this.dialog.open<SeasonFormDialog, SeasonFormDialogData, boolean>(
      SeasonFormDialog,
      {
        data: { mode: 'create', troupeId: tid },
        width: 'min(100vw - 2rem, 28rem)',
      },
    )
    ref.afterClosed().subscribe((ok) => {
      if (ok) {
        void this.loadTroupeAndSeasons(this.pageIndex())
        this.snack.open('Saison créée.', 'OK', { duration: 4000 })
      }
    })
  }

  protected openEdit(season: SeasonResponse): void {
    const tid = this.troupeId()
    if (!tid) {
      return
    }
    if (!this.canManageSeasons()) {
      this.snack.open('Vous ne pouvez pas modifier cette saison.', 'OK', { duration: 5000 })
      return
    }
    const ref = this.dialog.open<SeasonFormDialog, SeasonFormDialogData, SeasonResponse>(
      SeasonFormDialog,
      {
        data: { mode: 'edit', troupeId: tid, season },
        width: 'min(100vw - 2rem, 28rem)',
      },
    )
    ref.afterClosed().subscribe((updated) => {
      if (updated) {
        void this.loadTroupeAndSeasons(this.pageIndex())
        this.snack.open('Saison mise à jour.', 'OK', { duration: 4000 })
      }
    })
  }

  protected confirmArchive(season: SeasonResponse): void {
    if (!this.canManageSeasons()) {
      this.snack.open('Vous ne pouvez pas archiver cette saison.', 'OK', { duration: 5000 })
      return
    }
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: 'Archiver la saison',
        message: `Archiver « ${season.title} » ? Elle disparaîtra des vues membres. Les admins pourront la réactiver depuis les archives.`,
        confirmLabel: 'Archiver',
      },
    })
    ref.afterClosed().subscribe((ok) => {
      if (ok) {
        void this.runArchive(season.id)
      }
    })
  }

  private async runArchive(seasonId: string): Promise<void> {
    const r = await this.api.archiveSeason(seasonId)
    if (r.ok) {
      this.snack.open('Saison archivée.', 'OK', { duration: 4000 })
      await this.loadTroupeAndSeasons(this.pageIndex())
    } else {
      this.snack.open('Archivage impossible.', 'OK', { duration: 6000 })
    }
  }

  protected confirmActivate(season: SeasonResponse): void {
    if (!this.canManageSeasons()) {
      this.snack.open('Vous ne pouvez pas activer cette saison.', 'OK', { duration: 5000 })
      return
    }
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: season.archived ? 'Réactiver la saison' : 'Activer la saison',
        message: season.archived
          ? `Réactiver « ${season.title} » ? Elle sera de nouveau visible pour les personnes autorisées.`
          : `Activer « ${season.title} » ? Les autres saisons actives seront désactivées.`,
        confirmLabel: season.archived ? 'Réactiver' : 'Activer',
      },
    })
    ref.afterClosed().subscribe((ok) => {
      if (ok) {
        void this.runActivate(season)
      }
    })
  }

  private async runActivate(season: SeasonResponse): Promise<void> {
    const r = season.archived
      ? await this.api.reactivateSeason(season.id)
      : await this.api.activateSeason(season.id)
    if (r.ok) {
      this.snack.open(season.archived ? 'Saison réactivée.' : 'Saison activée.', 'OK', { duration: 4000 })
      await this.loadTroupeAndSeasons(this.pageIndex())
    } else {
      this.snack.open('Activation impossible.', 'OK', { duration: 6000 })
    }
  }

  protected confirmDelete(season: SeasonResponse): void {
    if (!this.canDeleteSeason()) {
      this.snack.open('Vous ne pouvez pas supprimer cette saison.', 'OK', { duration: 5000 })
      return
    }
    const datePart = formatSeasonDates(season.startDate, season.endDate)
    const activeWarning = season.active
      ? ' Attention : cette saison est actuellement active.'
      : ''
    const counts = `\n\nCette saison contient ${season.eventCount} événement(s) et ${season.participantCount} participant(s).`
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: 'Supprimer la saison',
        message:
          `Supprimer définitivement « ${season.title} » (${season.slug})${datePart ? ` — ${datePart}` : ''} ?${counts}` +
          `\n\nCette action est irréversible et supprimera tous les événements, disponibilités, participants et délégations organisateur associés.${activeWarning}`,
        confirmLabel: 'Supprimer définitivement',
        destructive: true,
      },
    })
    ref.afterClosed().subscribe((ok) => {
      if (ok) {
        void this.runDelete(season.id)
      }
    })
  }

  private async runDelete(seasonId: string): Promise<void> {
    const targetPage =
      this.seasons().length === 1 && this.pageIndex() > 0
        ? this.pageIndex() - 1
        : this.pageIndex()
    const r = await this.api.deleteSeason(seasonId)
    if (r.ok) {
      this.snack.open('Saison supprimée.', 'OK', { duration: 4000 })
      await this.loadTroupeAndSeasons(targetPage)
    } else if (r.status === 403) {
      this.snack.open('Vous ne pouvez pas supprimer cette saison.', 'OK', { duration: 6000 })
    } else if (r.status === 404) {
      this.snack.open('Saison introuvable.', 'OK', { duration: 6000 })
      await this.loadTroupeAndSeasons(targetPage)
    } else {
      this.snack.open('Suppression impossible.', 'OK', { duration: 6000 })
    }
  }
}

function formatSeasonDates(start: string | null, end: string | null): string {
  if (start && end) {
    return `${start} → ${end}`
  }
  if (start) {
    return `à partir du ${start}`
  }
  if (end) {
    return `jusqu’au ${end}`
  }
  return ''
}
