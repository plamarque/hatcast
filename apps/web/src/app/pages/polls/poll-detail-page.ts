import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatDialog } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatRadioModule } from '@angular/material/radio'
import { ActivatedRoute, Router } from '@angular/router'
import { firstValueFrom, Subscription } from 'rxjs'

import { AuthApiService } from '../../core/auth/auth-api.service'
import { MemberInboxBadgeService } from '../../core/inbox/member-inbox-badge.service'
import { rememberLastVisitedTroupeSlug } from '../../core/navigation/last-visited-troupe-storage'
import { POLLS_DISABLED_MESSAGE, PollApiError, PollApiService, type PollDetail, type PollVoter } from '../../core/polls/poll-api.service'
import type { TroupeListItem } from '../../core/troupes/troupe-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { AvailabilityPollRow } from '../../shared/availability/availability-poll-row'
import { ResponseCounts, type ResponseCount } from '../../shared/availability/response-counts'
import { AgendaPollCard } from '../../shared/participation/agenda-poll-card'
import { EventDetailHeader } from '../event-detail/event-detail-header'
import { ConfirmDialog, type ConfirmDialogData } from '../seasons-list/confirm-dialog'
import { pollResultCount, pollResultPercent, pollReturnParams, pollReturnPath, pollReturnQuery } from './poll-page.utils'

@Component({
  selector: 'app-poll-detail-page',
  imports: [
    EventDetailHeader, AgendaPollCard, MatButtonModule, AvailabilityPollRow, ResponseCounts,
    MatProgressSpinnerModule, MatRadioModule, MatIconModule, MatMenuModule,
  ],
  templateUrl: './poll-detail-page.html',
  styleUrl: './poll-page.scss',
})
export class PollDetailPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly auth = inject(AuthApiService)
  private readonly context = inject(TroupeContextService)
  private readonly api = inject(PollApiService)
  private readonly inbox = inject(MemberInboxBadgeService)
  private readonly dialog = inject(MatDialog)
  protected readonly group = signal<TroupeListItem | null>(null)
  protected readonly poll = signal<PollDetail | null>(null)
  protected readonly selected = signal<string[]>([])
  protected readonly expandedChoice = signal<string | null>(null)
  protected readonly loading = signal(true)
  protected readonly loadError = signal('')
  protected readonly error = signal('')
  protected readonly feedback = signal('')
  protected readonly submitting = signal(false)
  protected readonly backAction = () => this.goBack()
  protected readonly count = pollResultCount
  protected readonly percent = pollResultPercent
  protected readonly displayedPoll = computed(() => {
    const poll = this.poll()
    if (!poll?.results || !this.submitting()) return poll
    const saved = new Set(poll.myChoiceIds)
    const draft = new Set(this.selected())
    const respondentDelta = Number(draft.size > 0) - Number(saved.size > 0)
    return {
      ...poll,
      results: {
        respondentCount: poll.results.respondentCount + respondentDelta,
        choices: poll.results.choices.map(choice => ({
          ...choice,
          count: choice.count + Number(draft.has(choice.id)) - Number(saved.has(choice.id)),
          voters: this.optimisticVoters(choice.voters, saved.has(choice.id), draft.has(choice.id)),
        })),
      },
    }
  })
  protected readonly responseCounts = computed<ResponseCount[]>(() => {
    const poll = this.displayedPoll()
    return poll?.results ? poll.choices.map(choice => ({
      label: choice.label, count: this.count(poll, choice.id),
    })) : []
  })
  private optimisticVoters(voters: PollVoter[] | undefined, previous: boolean, checked: boolean): PollVoter[] | undefined {
    if (!voters || previous === checked) return voters
    const user = this.auth.sessionUser()
    if (!user) return voters
    const next = voters.filter(voter => voter.userId !== user.id)
    if (checked) {
      next.push({ userId: user.id, displayName: this.group()?.membership.displayName ?? user.displayName ?? 'Moi', avatarUrl: user.avatarUrl })
    }
    return next.sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'))
  }

  protected voters(detail: PollDetail, choiceId: string): PollVoter[] {
    return detail.results?.choices.find(choice => choice.id === choiceId)?.voters ?? []
  }

  protected resultsMode(detail: PollDetail, choiceId: string): 'voters' | 'aggregate' | 'hidden' {
    if (!detail.results) return 'hidden'
    return detail.results.choices.find(choice => choice.id === choiceId)?.voters ? 'voters' : 'aggregate'
  }

  protected toggleVoters(choiceId: string): void {
    this.expandedChoice.update(current => current === choiceId ? null : choiceId)
  }

  private routeSub?: Subscription
  private generation = 0
  private deadlineTimer: ReturnType<typeof setTimeout> | null = null

  ngOnInit(): void {
    this.routeSub = this.route.paramMap.subscribe(() => void this.load())
  }

  ngOnDestroy(): void {
    this.generation++
    this.routeSub?.unsubscribe()
    this.clearDeadlineTimer()
  }

  protected async load(): Promise<void> {
    const generation = ++this.generation
    this.clearDeadlineTimer()
    this.loading.set(true)
    this.loadError.set('')
    this.error.set('')
    this.feedback.set('')
    this.group.set(null)
    this.poll.set(null)
    this.selected.set([])
    this.expandedChoice.set(null)
    this.submitting.set(false)
    try {
      const session = await this.auth.ensureHatcastSession()
      if (!session.ok) throw new Error('Ta session a expiré.')
      await this.context.load()
      const params = this.route.snapshot.paramMap
      const group = await this.context.resolveTroupeBySlug(params.get('slug') ?? '')
      const id = params.get('pollId')
      if (!group || !id) throw new Error('Sondage introuvable ou accès refusé.')
      if (generation !== this.generation) return
      this.group.set(group)
      const poll = await this.api.get(group.id, id)
      if (generation !== this.generation) return
      this.applyPoll(poll)
      this.context.selectTroupe(group.id)
      rememberLastVisitedTroupeSlug(group.slug)
    } catch (error) {
      if (generation === this.generation) this.loadError.set(error instanceof Error ? error.message : 'Impossible de charger le sondage.')
    } finally {
      if (generation === this.generation) this.loading.set(false)
    }
  }

  protected toggleChoice(id: string, checked: boolean): Promise<void> {
    const current = this.selected()
    return this.saveResponse(checked ? [...current.filter(choiceId => choiceId !== id), id] : current.filter(choiceId => choiceId !== id))
  }

  protected selectChoice(id: string): Promise<void> {
    return this.saveResponse([id])
  }

  protected clearResponse(): Promise<void> {
    return this.saveResponse([])
  }

  protected goBack(): void {
    const query = this.route.snapshot.queryParamMap
    if (this.loadError() === POLLS_DISABLED_MESSAGE) {
      void this.router.navigate(['/troupes', this.route.snapshot.paramMap.get('slug')], { replaceUrl: true })
      return
    }
    void this.router.navigate(pollReturnPath(query, this.group()?.slug ?? this.route.snapshot.paramMap.get('slug')), {
      queryParams: pollReturnParams(query), replaceUrl: true,
    })
  }

  private async saveResponse(draft: string[]): Promise<void> {
    const poll = this.poll()
    if (!poll?.canAnswer || this.submitting()) return
    if (draft.length === poll.myChoiceIds.length && draft.every(id => poll.myChoiceIds.includes(id))) return
    this.feedback.set('')
    this.error.set('')
    const generation = this.generation
    this.selected.set(draft)
    this.submitting.set(true)
    try {
      const updated = await this.api.respond(poll.troupeId, poll.id, draft, poll.revision)
      void this.inbox.refresh({ force: true, preserveBadgeOnError: true })
      if (generation !== this.generation) return
      this.applyPoll(updated)
      this.feedback.set(updated.answered ? 'Ta réponse a été enregistrée.' : 'Ta réponse a été effacée.')
    } catch (error) {
      if (generation !== this.generation) return
      // Restore the last acknowledged response, as in the availability poll.
      this.selected.set(poll.myChoiceIds)
      if (this.handleAccessLoss(error)) return
      if (error instanceof PollApiError && error.status === 409) {
        await this.reloadClosedPoll(poll, generation)
      } else {
        this.error.set(error instanceof Error ? error.message : 'Impossible d’enregistrer ta réponse. Réessaie.')
      }
    } finally {
      if (generation === this.generation) this.submitting.set(false)
    }
  }

  protected openManagement(mode: 'modifier' | 'reouvrir'): void {
    const poll = this.poll()
    if (!poll || this.submitting()) return
    if (mode === 'modifier' ? !poll.canEdit : !poll.canReopen) return
    void this.router.navigate(['/troupes', poll.troupeSlug, 'sondages', poll.id, mode], {
      queryParams: pollReturnQuery(this.route.snapshot.queryParamMap),
    })
  }

  protected async confirmReminder(): Promise<void> {
    const poll = this.poll()
    if (!poll?.canClose || this.submitting()) return
    const generation = this.generation
    const confirm = await firstValueFrom(this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: {
        title: 'Relancer les membres sans réponse ?',
        message: 'Chaque membre sans réponse sera relancé selon ses préférences de notification. Tu peux aussi recevoir cette relance.',
        confirmLabel: 'Relancer',
      },
      width: 'min(calc(100vw - 2rem), 28rem)',
    }).afterClosed())
    if (!confirm || this.submitting() || generation !== this.generation || !this.poll()?.canClose) return
    this.submitting.set(true)
    this.error.set('')
    this.feedback.set('')
    try {
      const { eligible, sent } = await this.api.remind(poll.troupeId, poll.id, poll.revision)
      if (generation !== this.generation) return
      this.feedback.set(eligible === 0
        ? 'Tous les membres ont répondu.'
        : `Relances envoyées à ${sent} sur ${eligible} · Sans envoi : ${eligible - sent}.`)
    } catch (error) {
      if (generation !== this.generation || this.handleAccessLoss(error)) return
      if (error instanceof PollApiError && error.status === 409) {
        await this.reloadClosedPoll(poll, generation)
      } else {
        this.error.set(error instanceof Error ? error.message : 'Impossible de relancer les membres.')
      }
    } finally {
      if (generation === this.generation) this.submitting.set(false)
    }
  }

  protected async confirmClose(): Promise<void> {
    const poll = this.poll()
    if (!poll?.canClose || this.submitting()) return
    const generation = this.generation
    const confirm = await firstValueFrom(this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: { title: 'Clôturer ce sondage ?', message: 'Les membres ne pourront plus répondre ni modifier leur réponse.', confirmLabel: 'Clôturer', destructive: true },
      width: 'min(calc(100vw - 2rem), 28rem)',
    }).afterClosed())
    if (!confirm || this.submitting() || generation !== this.generation || !this.poll()?.canClose) return
    this.submitting.set(true)
    this.error.set('')
    this.feedback.set('')
    try {
      const updated = await this.api.close(poll.troupeId, poll.id, poll.revision)
      if (generation !== this.generation) return
      this.applyPoll(updated)
      this.feedback.set('Le sondage est clôturé.')
      void this.inbox.refresh({ force: true, preserveBadgeOnError: true })
    } catch (error) {
      if (generation !== this.generation) return
      if (this.handleAccessLoss(error)) return
      if (error instanceof PollApiError && error.status === 409) {
        await this.reloadClosedPoll(poll, generation)
      } else {
        this.error.set(error instanceof Error ? error.message : 'Impossible de clôturer le sondage. Réessaie.')
      }
    } finally {
      if (generation === this.generation) this.submitting.set(false)
    }
  }

  private handleAccessLoss(error: unknown): boolean {
    if (!(error instanceof PollApiError) || ![401, 403, 404].includes(error.status)) return false
    this.clearDeadlineTimer()
    this.poll.set(null)
    this.selected.set([])
    this.expandedChoice.set(null)
    this.loadError.set(error.message)
    void this.inbox.refresh({ force: true, preserveBadgeOnError: true })
    return true
  }

  private applyPoll(poll: PollDetail): void {
    this.poll.set(poll)
    this.selected.set(poll.myChoiceIds)
    const expanded = this.expandedChoice()
    if (expanded && this.voters(poll, expanded).length === 0) this.expandedChoice.set(null)
    this.scheduleDeadline(poll)
  }

  private clearDeadlineTimer(): void {
    if (this.deadlineTimer != null) clearTimeout(this.deadlineTimer)
    this.deadlineTimer = null
  }

  private scheduleDeadline(poll: PollDetail, retry = false): void {
    this.clearDeadlineTimer()
    if (!poll.deadline || poll.closed) return
    const dueIn = Date.parse(poll.deadline) - Date.now()
    const generation = this.generation
    // Keep the server authoritative, even if the device's clock is ahead.
    const delay = Math.min(Math.max(dueIn, retry ? 30_000 : 100), 2_147_483_647)
    this.deadlineTimer = setTimeout(async () => {
      if (generation !== this.generation) return
      if (this.submitting()) {
        this.scheduleDeadline(poll, true)
        return
      }
      try {
        const updated = await this.api.get(poll.troupeId, poll.id)
        if (generation !== this.generation) return
        if (this.submitting()) { this.scheduleDeadline(poll, true); return }
        if (updated.closed) {
          this.applyPoll(updated)
          this.feedback.set('Le sondage est clôturé.')
          void this.inbox.refresh({ force: true, preserveBadgeOnError: true })
        } else {
          // Wait for the next check without replacing the current response.
          this.scheduleDeadline(updated, true)
        }
      } catch (error) {
        if (generation === this.generation && !this.handleAccessLoss(error)) this.scheduleDeadline(poll, true)
      }
    }, delay)
  }

  private async reloadClosedPoll(poll: PollDetail, generation: number): Promise<void> {
    try {
      const updated = await this.api.get(poll.troupeId, poll.id)
      if (generation !== this.generation) return
      this.applyPoll(updated)
      this.error.set(updated.closed ? 'Le sondage est clôturé. Aucune nouvelle réponse ne peut être enregistrée.'
        : 'Le sondage a changé. Vérifie son état avant de réessayer.')
    } catch (error) {
      if (generation === this.generation && !this.handleAccessLoss(error)) this.error.set('Le sondage a changé. Recharge la fiche pour vérifier son état.')
    }
    if (generation === this.generation) void this.inbox.refresh({ force: true, preserveBadgeOnError: true })
  }
}
