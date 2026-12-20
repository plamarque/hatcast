import { formatAgendaEndDate } from '../../pages/season-home/season-events.utils'
import { Component, computed, input, output } from '@angular/core'
import { MatIconModule } from '@angular/material/icon'
import { MatTooltipModule } from '@angular/material/tooltip'
import type { UserAgendaItem } from '../../core/agenda/user-agenda-api.service'
import type { MemberGender } from '../../core/account/member-gender'
import { activityPresentation } from '../../core/events/event-types'
import { isEventDraft } from '../../core/events/event-draft'
import { formatEventDateParts } from '../../pages/season-home/season-events.utils'
import { CompositionStatusBadge } from '../composition/composition-status-badge'
import { AgendaParticipationStatus } from './agenda-participation-status'
import { showAgendaActivityTooltip } from './agenda-participation-status.utils'
import { eventPublicThumbnailPath } from '../public-thumbnail/public-thumbnail-panel'

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'Europe/Paris' })

@Component({
  selector: 'app-agenda-event-card',
  imports: [MatIconModule, MatTooltipModule, CompositionStatusBadge, AgendaParticipationStatus],
  templateUrl: './agenda-event-card.html',
  styleUrl: './agenda-event-card.scss',
})
export class AgendaEventCard {
  readonly item = input.required<UserAgendaItem>()
  readonly featured = input(false)
  readonly viewerGender = input<MemberGender | undefined>()
  readonly canEditAvailability = input(false)
  readonly canConfirmParticipation = input(false)
  readonly openEvent = output<void>()
  readonly availabilityClick = output<void>()
  readonly participationClick = output<void>()
  protected readonly thumbnail = computed(() => eventPublicThumbnailPath(this.item().seasonId, this.item().eventId) + '?size=small')
  protected readonly activity = computed(() => activityPresentation(this.item().eventNature))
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
