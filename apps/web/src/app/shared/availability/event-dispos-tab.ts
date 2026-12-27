import { Component, computed, effect, inject, input, OnDestroy, output, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar } from '@angular/material/snack-bar'

import {
  AvailabilityApiService,
  type EventAvailabilitySummary,
} from '../../core/availability/availability-api.service'
import type { EventResponse } from '../../core/events/event-api.service'
import { isEventDraft } from '../../core/events/event-draft'
import { totalSlots } from '../../core/events/event-types'
import type { ActorScope } from '../../core/analytics/organizer-analytics'
import { ResponseCounts, type ResponseCount } from './response-counts'
import { AvailabilityPoll, type AvailabilityPollSavedPayload } from './availability-poll'
import { AvailabilitySubjectSelector } from './availability-subject-selector'
import {
  resolveDefaultSubjectParticipantId,
  summaryParticipantsToSelectors,
  type AvailabilitySubjectSelectorOption,
} from './availability-subject-options'

@Component({
  selector: 'app-event-dispos-tab',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    AvailabilityPoll,
    ResponseCounts,
    AvailabilitySubjectSelector,
  ],
  templateUrl: './event-dispos-tab.html',
  styleUrl: './event-dispos-tab.scss',
})
export class EventDisposTab implements OnDestroy {
  private readonly availabilityApi = inject(AvailabilityApiService)
  private readonly snack = inject(MatSnackBar)

  readonly seasonId = input.required<string>()
  readonly seasonSlug = input.required<string>()
  readonly troupeSlug = input.required<string>()
  readonly troupeId = input.required<string>()
  readonly event = input.required<EventResponse>()
  readonly currentUserId = input.required<string>()
  readonly linkedParticipantId = input<string | null>(null)
  readonly canSwitchSubject = input(false)
  readonly canManageComposition = input(false)
  readonly actorScope = input<ActorScope | undefined>(undefined)
  readonly explainabilityEnabled = input(false)
  readonly canRelanceDispos = input(false)
  readonly relanceDispos = output<void>()
  protected readonly unansweredExpanded = signal(false)
  protected readonly unanswered = computed(() => (this.summary()?.participants ?? []).filter((p) => p.status === 'unknown'))
  readonly bootstrapSummary = input<EventAvailabilitySummary | null>(null)

  readonly summaryChanged = output<EventAvailabilitySummary>()

  protected readonly loading = signal(true)
  protected readonly loadError = signal(false)
  protected readonly summary = signal<EventAvailabilitySummary | null>(null)
  protected readonly subjectParticipantId = signal<string>('')

  private summaryGeneration = 0
  private destroyed = false

  protected readonly subjectParticipant = computed(() => {
    const id = this.subjectParticipantId()
    const s = this.summary()
    if (!s || !id) return null
    return s.participants.find((p) => p.participantId === id) ?? null
  })

  readonly personalCalendarVisible = computed(() => {
    const subject = this.subjectParticipant()
    return !!subject && subject.userId === this.currentUserId() && !this.summary()?.participationReadOnly
      && !this.event().archived && !!this.event().availabilityOpenedAt && !this.noRequiredRoles()
  })

  protected readonly subjectReadOnly = computed(() => {
    const subject = this.subjectParticipant()
    if (!subject) return true
    if (subject.userId === this.currentUserId()) return false
    return !this.canSwitchSubject()
  })

  protected readonly draftBlocksMemberDispos = computed(
    () => isEventDraft(this.event()) && !this.canManageComposition(),
  )

  protected readonly simpleCounts = computed(() => {
    const participants = [...new Map((this.summary()?.participants ?? []).map(participant => [participant.userId ?? participant.participantId, participant])).values()]
    return {
      available: participants.filter(p => p.status === 'available').length,
      unavailable: participants.filter(p => p.status === 'unavailable').length,
      unknown: participants.filter(p => p.status === 'unknown').length,
    }
  })

  protected readonly responseCounts = computed<ResponseCount[]>(() => [
    { label: 'Dispo', count: this.simpleCounts().available, tone: 'available' },
    { label: 'Pas dispo', count: this.simpleCounts().unavailable, tone: 'unavailable' },
    { label: 'Sans réponse', count: this.simpleCounts().unknown, tone: 'neutral' },
  ])

  protected readonly noRequiredRoles = computed(
    () => this.event().participationMode !== 'AVAILABILITY' && this.event().templateType !== 'survey' && totalSlots(this.event().roleSlots) === 0,
  )

  protected readonly subjectProxyMode = computed(() => {
    const subject = this.subjectParticipant()
    if (!subject || !this.canSwitchSubject()) return false
    return subject.userId !== this.currentUserId()
  })

  protected readonly subjectSelectorOptions = computed((): AvailabilitySubjectSelectorOption[] =>
    summaryParticipantsToSelectors(this.summary()?.participants ?? []),
  )

  constructor() {
    let previousEventId: string | null = null
    effect(() => {
      const eventId = this.event().id
      const bootstrap = this.bootstrapSummary()
      if (eventId !== previousEventId) {
        previousEventId = eventId
        this.summaryGeneration++
        this.unansweredExpanded.set(false)
        if (bootstrap != null && bootstrap.eventId === eventId) {
          this.summary.set(bootstrap)
          this.loading.set(false)
          this.loadError.set(false)
          this.summaryChanged.emit(bootstrap)
          return
        }
        this.summary.set(null)
        this.subjectParticipantId.set('')
        this.loadError.set(false)
        void this.load()
        return
      }
      if (bootstrap != null && bootstrap.eventId === eventId && this.summary() == null) {
        this.summary.set(bootstrap)
        this.loading.set(false)
        this.loadError.set(false)
        this.summaryChanged.emit(bootstrap)
      }
    })

    effect(
      () => {
        if (this.subjectParticipantId()) {
          return
        }
        const summary = this.summary()
        if (!summary) {
          return
        }
        const defaultId = resolveDefaultSubjectParticipantId(summary.participants, {
          currentUserId: this.currentUserId(),
          linkedParticipantId: this.linkedParticipantId(),
          canSwitchSubject: this.canSwitchSubject(),
        })
        if (defaultId) {
          this.subjectParticipantId.set(defaultId)
        }
      },
      { allowSignalWrites: true },
    )
  }

  ngOnDestroy(): void {
    this.destroyed = true
    this.summaryGeneration++
  }

  protected onSubjectChange(participantId: string): void {
    this.subjectParticipantId.set(participantId)
  }

  protected proxyHintAriaLabel(displayName: string): string {
    return `Tu modifies les dispos de ${displayName}. Chaque vote s'enregistre au clic.`
  }

  protected onSummaryPatch(next: EventAvailabilitySummary): void {
    this.summary.set(next)
    this.summaryChanged.emit(next)
  }

  protected onSaved(payload: AvailabilityPollSavedPayload): void {
    this.patchSubjectInSummary(payload)
  }

  private patchSubjectInSummary(payload: AvailabilityPollSavedPayload): void {
    const participantId = this.subjectParticipantId()
    const current = this.summary()
    if (!participantId || !current) return

    const participants = current.participants.map((p) =>
      p.participantId === participantId
        ? {
            ...p,
            status: payload.status,
            roleKeys: payload.roleKeys,
            comment: payload.comment,
          }
        : p,
    )
    const next = { ...current, participants }
    this.summary.set(next)
    this.summaryChanged.emit(next)
  }

  protected async retryLoad(): Promise<void> {
    this.loadError.set(false)
    await this.load()
  }

  private async load(): Promise<void> {
    if (this.draftBlocksMemberDispos()) {
      this.loading.set(false)
      this.loadError.set(false)
      this.summary.set(null)
      return
    }
    this.loading.set(true)
    const generation = ++this.summaryGeneration
    const summaryResult = await this.availabilityApi.getEventAvailabilitySummary(
      this.seasonId(),
      this.event().id,
      false,
    )

    if (this.destroyed || generation !== this.summaryGeneration) return

    this.loading.set(false)

    if (!summaryResult.ok || !summaryResult.data) {
      this.loadError.set(true)
      this.snack.open('Impossible de charger les disponibilités.', 'OK', { duration: 6000 })
      return
    }

    this.summary.set(summaryResult.data)
    this.summaryChanged.emit(summaryResult.data)

    const defaultSubjectId = resolveDefaultSubjectParticipantId(summaryResult.data.participants, {
      currentUserId: this.currentUserId(),
      linkedParticipantId: this.linkedParticipantId(),
      canSwitchSubject: this.canSwitchSubject(),
    })
    if (defaultSubjectId) {
      this.subjectParticipantId.set(defaultSubjectId)
    }
  }
}
