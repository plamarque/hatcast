import { Component, computed, input } from '@angular/core'

import type { StatisticsEventCell } from '../../core/seasons/season-statistics-api.service'
import { ParticipationEventCell } from './participation-event-cell'

export function pollResponseLabel(answered: boolean, closed: boolean, canAnswer = true): string {
  if (closed) return answered ? 'Clôturé · Réponse enregistrée' : 'Clôturé · Sans réponse'
  return answered ? 'Réponse enregistrée' : canAnswer ? 'À répondre' : 'Ouvert'
}

@Component({
  selector: 'app-poll-response-status',
  imports: [ParticipationEventCell],
  template: '<app-participation-event-cell [cell]="cell()" [wide]="true" />',
  styles: [':host { display: block; width: 100%; }'],
})
export class PollResponseStatus {
  readonly answered = input.required<boolean>()
  readonly closed = input(false)
  readonly canAnswer = input(true)

  protected readonly cell = computed<StatisticsEventCell>(() => ({
    status: this.answered() ? 'available' : 'neutral',
    label: pollResponseLabel(this.answered(), this.closed(), this.canAnswer()),
  }))
}
