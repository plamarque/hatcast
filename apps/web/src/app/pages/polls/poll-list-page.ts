import { themedLogo } from '../../core/troupes/themed-logo'
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatTooltipModule } from '@angular/material/tooltip'
import { ActivatedRoute, RouterLink } from '@angular/router'
import { Subscription } from 'rxjs'

import { AuthApiService } from '../../core/auth/auth-api.service'
import { MemberInboxBadgeService } from '../../core/inbox/member-inbox-badge.service'
import { rememberLastVisitedTroupeSlug } from '../../core/navigation/last-visited-troupe-storage'
import { PollApiError, PollApiService, type PollSummary } from '../../core/polls/poll-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import type { TroupeListItem } from '../../core/troupes/troupe-api.service'
import { ContextBreadcrumb } from '../../shared/context-breadcrumb/context-breadcrumb'
import { pollDeadlineLabel } from './poll-page.utils'

@Component({
  selector: 'app-poll-list-page',
  imports: [ContextBreadcrumb, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatTooltipModule, RouterLink],
  templateUrl: './poll-list-page.html',
  styleUrl: './poll-page.scss',
})
export class PollListPage implements OnInit, OnDestroy {
  protected readonly themedLogo = themedLogo
  private readonly route = inject(ActivatedRoute)
  private readonly auth = inject(AuthApiService)
  private readonly context = inject(TroupeContextService)
  private readonly api = inject(PollApiService)
  private readonly inbox = inject(MemberInboxBadgeService)
  protected readonly group = signal<TroupeListItem | null>(null)
  protected readonly polls = signal<PollSummary[]>([])
  protected readonly canCreate = signal(false)
  protected readonly loading = signal(true)
  protected readonly error = signal('')
  protected readonly openPolls = computed(() => this.polls().filter(poll => !poll.closed))
  protected readonly closedPolls = computed(() => this.polls().filter(poll => poll.closed))
  protected readonly deadlineLabel = pollDeadlineLabel
  protected readonly hasMembership = computed(() => this.context.activeTroupes().some(troupe =>
    troupe.id === this.group()?.id && troupe.membership.baselineRole !== 'EXTERNE'))
  private generation = 0
  private routeSub?: Subscription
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
    this.error.set('')
    this.group.set(null)
    this.polls.set([])
    this.canCreate.set(false)
    try {
      const session = await this.auth.ensureHatcastSession()
      if (!session.ok) throw new Error('Ta session a expiré.')
      await this.context.load()
      const group = await this.context.resolveTroupeBySlug(this.route.snapshot.paramMap.get('slug') ?? '')
      if (!group) throw new Error('Association introuvable ou accès refusé.')
      if (generation !== this.generation) return
      this.group.set(group)
      const collection = await this.api.list(group.id)
      if (generation !== this.generation) return
      this.polls.set(collection.polls)
      this.canCreate.set(collection.canCreate)
      this.context.selectTroupe(group.id)
      rememberLastVisitedTroupeSlug(group.slug)
      this.scheduleDeadlineRefresh(generation, group.id)
    } catch (error) {
      if (generation === this.generation) this.error.set(error instanceof Error ? error.message : 'Impossible de charger les sondages.')
    } finally {
      if (generation === this.generation) this.loading.set(false)
    }
  }

  private clearDeadlineTimer(): void {
    if (this.deadlineTimer != null) clearTimeout(this.deadlineTimer)
    this.deadlineTimer = null
  }

  private scheduleDeadlineRefresh(generation: number, groupId: string, retry = false): void {
    this.clearDeadlineTimer()
    const deadlines = this.polls()
      .filter(poll => !poll.closed && poll.deadline)
      .map(poll => Date.parse(poll.deadline!))
      .filter(Number.isFinite)
    if (!deadlines.length) return
    const delay = Math.min(Math.max(Math.min(...deadlines) - Date.now(), retry ? 30_000 : 100), 2_147_483_647)
    this.deadlineTimer = setTimeout(() => void this.refreshAtDeadline(generation, groupId), delay)
  }

  private async refreshAtDeadline(generation: number, groupId: string): Promise<void> {
    if (generation !== this.generation) return
    try {
      const updated = await this.api.list(groupId)
      if (generation !== this.generation) return
      this.polls.set(updated.polls)
      this.canCreate.set(updated.canCreate)
      void this.inbox.refresh({ force: true, preserveBadgeOnError: true })
      // A server-side deadline remains authoritative if the device's clock is ahead.
      this.scheduleDeadlineRefresh(generation, groupId, true)
    } catch (error) {
      if (generation !== this.generation) return
      if (error instanceof PollApiError && [401, 403, 404].includes(error.status)) {
        this.polls.set([])
        this.canCreate.set(false)
        this.error.set(error.message)
      } else {
        this.scheduleDeadlineRefresh(generation, groupId, true)
      }
    }
  }

}
