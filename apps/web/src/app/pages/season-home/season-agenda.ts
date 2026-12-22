import { Component, computed, input, output } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'

import type { MemberGender } from '../../core/account/member-gender'
import type { AvailabilityStatus } from '../../core/availability/availability-status'
import type { MonthEventGroup } from './season-events.utils'
import { AgendaEventCard, type AgendaEventCardItem } from '../../shared/participation/agenda-event-card'
import {
  isDeclinedParticipationFocus,
  participantFocusFromEvent,
  type ParticipantFocusSummary,
} from './season-participant-focus'

@Component({
  selector: 'app-season-agenda',
  imports: [
    MatButtonModule,
    AgendaEventCard,
  ],
  templateUrl: './season-agenda.html',
  styleUrl: './season-agenda.scss',
})
export class SeasonAgenda {
  /** agenda = upcoming with actions ; history = past read-only cards (story 3.6b). */
  readonly variant = input<'agenda' | 'history'>('agenda')
  readonly monthGroups = input.required<MonthEventGroup[]>()
  readonly seasonTitle = input('')
  readonly loading = input(false)
  readonly truncated = input(false)
  readonly totalElements = input(0)
  readonly loadedEventsCount = input(0)
  readonly canManageEvents = input(false)
  readonly canEditAvailability = input(false)
  /** When filters exclude every card (Historique). */
  readonly filtersExcludeAll = input(false)
  /** Slug → display label for category badges (story 17.8). */
  readonly categoryLabels = input<Record<string, string>>({})
  /** Preloaded viewer gender — avoids per-card preferences fetch (PERF-01). */
  readonly viewerGender = input<MemberGender | undefined>(undefined)

  readonly eventClick = output<string>()
  readonly loadMoreClick = output<void>()
  readonly availabilityClick = output<{ eventId: string; status: AvailabilityStatus }>()
  readonly participationClick = output<{ eventId: string }>()

  protected readonly cardGroups = computed(() => this.monthGroups().map(group => ({
    ...group,
    events: group.events.map(event => {
      const cardItem: AgendaEventCardItem = {
        ...event,
        eventId: event.id,
        seasonTitle: this.seasonTitle(),
        startTimeKnown: event.schedule ? event.schedule.startTime != null : undefined,
        endDate: event.schedule?.endDate,
        myAvailabilityStatus: event.myAvailabilityStatus ?? null,
      }
      return { ...event, cardItem }
    }),
  })))

  protected canEditAvailabilityOnCard(ev: {
    myAvailabilityStatus?: AvailabilityStatus | null
    participantFocus?: ParticipantFocusSummary | null
  }): boolean {
    const focus = participantFocusFromEvent(ev)
    return (
      this.variant() === 'agenda' &&
      this.canEditAvailability() &&
      !focus.inTeam &&
      !isDeclinedParticipationFocus(focus)
    )
  }

  protected canConfirmParticipationOnCard(ev: {
    participantFocus?: ParticipantFocusSummary | null
  }): boolean {
    const focus = participantFocusFromEvent(ev)
    return this.variant() === 'agenda' && focus.inTeam && !!focus.compositionRoleKey
  }

  protected categoryBadgeLabel(ev: { category?: string | null }): string | null {
    const slug = ev.category
    if (!slug) {
      return null
    }
    return this.categoryLabels()[slug] ?? slug
  }
}
