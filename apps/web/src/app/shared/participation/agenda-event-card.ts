import { formatAgendaEndDate } from '../../pages/season-home/season-events.utils'
import { Component, computed, input, output } from '@angular/core'
import { MatIconModule } from '@angular/material/icon'
import { MatTooltipModule } from '@angular/material/tooltip'
import type { UserAgendaItem } from '../../core/agenda/user-agenda-api.service'
import type { AvailabilityStatus } from '../../core/availability/availability-status'
import type { MemberGender } from '../../core/account/member-gender'
import { activityPresentation } from '../../core/events/event-types'
import { isEventDraft } from '../../core/events/event-draft'
import { formatEventDateParts } from '../../pages/season-home/season-events.utils'
import { CompositionStatusBadge } from '../composition/composition-status-badge'
import { AgendaParticipationStatus } from './agenda-participation-status'
import {
  agendaParticipationStatusAriaLabel,
  agendaParticipationStatusFromEvent,
  showAgendaActivityTooltip,
} from './agenda-participation-status.utils'
import { eventPublicThumbnailPath } from '../public-thumbnail/public-thumbnail-panel'

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'Europe/Paris' })

export type AgendaEventCardItem = Pick<UserAgendaItem,
  'eventId' | 'seasonId' | 'seasonTitle' | 'title' | 'startsAt' | 'startTimeKnown' | 'endDate' |
  'eventNature' | 'participationMode' | 'simpleTeamCapacity' | 'teamStatusBadge' | 'myAvailabilityStatus' |
  'participantFocus' | 'description' | 'location'
> & { availabilityOpenedAt?: string | null }

@Component({
  selector: 'app-agenda-event-card',
  imports: [MatIconModule, MatTooltipModule, CompositionStatusBadge, AgendaParticipationStatus],
  templateUrl: './agenda-event-card.html',
  styleUrl: './agenda-event-card.scss',
})
export class AgendaEventCard {
  readonly item = input.required<AgendaEventCardItem>()
  readonly featured = input(false)
  readonly categoryLabel = input<string | null>(null)
  readonly viewerGender = input<MemberGender | undefined>()
  readonly canEditAvailability = input(false)
  readonly canConfirmParticipation = input(false)
  readonly openEvent = output<void>()
  readonly availabilityClick = output<{ status: AvailabilityStatus }>()
  readonly participationClick = output<void>()
  protected readonly thumbnail = computed(() => eventPublicThumbnailPath(this.item().seasonId, this.item().eventId) + '?size=small')
  protected readonly activity = computed(() => activityPresentation(this.item().eventNature))
  protected readonly cardAriaLabel = computed(() => {
    const item = this.item()
    const season = item.seasonTitle ? ` dans ${item.seasonTitle}` : ''
    const nature = this.activity()
    const date = this.date()
    const title = `Ouvrir ${item.title}${season}, ${date.dayName} ${date.dayNumber} ${this.month()}${nature ? `, ${nature.label}` : ''}`
    if (item.participationMode === 'INFORMATION') {
      return `${title}, Information, aucune réponse attendue`
    }
    if (!this.canEditAvailability() && !this.canConfirmParticipation()) {
      const status = agendaParticipationStatusFromEvent(item, false, this.viewerGender())
      return `${title}, ${agendaParticipationStatusAriaLabel(status)}`
    }
    return title
  })
  protected readonly showActivityTooltip = showAgendaActivityTooltip
  protected readonly endDateLabel = computed(() => formatAgendaEndDate(this.item().endDate, this.item().startsAt))
  protected readonly date = computed(() => formatEventDateParts(this.item().startsAt))
  protected readonly month = computed(() => monthFormat.format(new Date(this.item().startsAt)))
  protected readonly monthShort = computed(() => {
    const month = this.month()
    return month === 'juillet' ? 'JUL' : month.slice(0, 3).normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase()
  })
  protected readonly time = computed(() => this.item().startTimeKnown === false ? null : new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris',
  }).format(new Date(this.item().startsAt)))
  protected readonly isEventDraft = isEventDraft
}
