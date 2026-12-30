import { Component, DestroyRef, inject, OnInit } from '@angular/core'
import { MatSnackBar } from '@angular/material/snack-bar'
import { ActivatedRoute, Router } from '@angular/router'
import { AuthApiService } from '../../core/auth/auth-api.service'
import { rememberCurrentUrlForPostLogin } from '../../core/navigation/auth-redirect.helper'
import { rememberLastVisitedSeasonSlug } from '../../core/navigation/last-visited-season-storage'
import { rememberLastVisitedTroupeSlug } from '../../core/navigation/last-visited-troupe-storage'
import { navigateAwayFromUnreachableSeason } from '../../core/navigation/unreachable-season-navigation'
import { saisonEventPath, seasonStatisticsPath } from '../../core/navigation/troupe-routes'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { TroupeSeasonResolverService } from '../../core/troupes/troupe-season-resolver.service'

@Component({
  template: '<p role="status">Ouverture de la saison…</p>',
})
export class SeasonRedirect implements OnInit {
  private readonly snack = inject(MatSnackBar)
  private readonly auth = inject(AuthApiService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly resolver = inject(TroupeSeasonResolverService)
  private readonly context = inject(TroupeContextService)
  private readonly destroyRef = inject(DestroyRef)

  async ngOnInit(): Promise<void> {
    const { paramMap, queryParamMap } = this.route.snapshot
    const troupeSlug = paramMap.get('troupeSlug')!
    const seasonSlug = paramMap.get('seasonSlug')!
    const session = await this.auth.ensureHatcastSession()
    if (this.destroyRef.destroyed) return
    if (!session.ok) {
      rememberCurrentUrlForPostLogin(this.router)
      await this.router.navigate(['/connexion'], { replaceUrl: true })
      return
    }
    const result = await this.resolver.resolveSeasonInTroupe(troupeSlug, seasonSlug)
    if (this.destroyRef.destroyed) return
    if (result.kind !== 'resolved') {
      if (result.kind === 'error') {
        await this.router.navigate(['/troupes'], { replaceUrl: true })
      } else {
        if (result.kind === 'not-found') {
          this.snack.open('Cette saison est introuvable ou inaccessible.', 'OK', { duration: 6000 })
        }
        await navigateAwayFromUnreachableSeason(this.router, result.kind, seasonSlug, this.context)
      }
      return
    }
    const { troupe, season } = result
    rememberLastVisitedSeasonSlug(season.slug, troupe.id)
    rememberLastVisitedTroupeSlug(troupe.slug)
    const event = queryParamMap.get('event')
    const view = queryParamMap.get('view')
    const participant = queryParamMap.get('participant')
    const mode = season.guestSeasonWorkspaceMode ?? 'FULL'
    if (mode === 'NONE') {
      await this.router.navigate(['/agenda'], { replaceUrl: true })
    } else if (event && queryParamMap.get('modal') === 'event_details') {
      const queryParams = { ...this.route.snapshot.queryParams }
      delete queryParams['event']
      delete queryParams['modal']
      await this.router.navigate(saisonEventPath(troupe.slug, season.slug, event), { replaceUrl: true, queryParams })
    } else if (view === 'stats' && mode === 'FULL') {
      await this.router.navigate(seasonStatisticsPath(troupe.slug, season.slug), {
        replaceUrl: true, queryParams: { participant },
      })
    } else {
      await this.router.navigate(['/agenda'], {
        replaceUrl: true,
        queryParams: {
          troupeId: troupe.id, seasonId: season.id,
          view: view === 'history' && mode !== 'AGENDA_ONLY' ? 'history' : null,
          participant: mode === 'FULL' ? participant : null,
        },
      })
    }
  }
}
