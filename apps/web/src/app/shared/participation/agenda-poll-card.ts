import { NgTemplateOutlet } from '@angular/common'
import { Component, computed, input, output } from '@angular/core'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'

import type { PollSummary } from '../../core/polls/poll-api.service'
import { formatEventDateParts } from '../../pages/season-home/season-events.utils'
import { PollResponseStatus, pollResponseLabel } from './poll-response-status'

const dateFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'medium', timeStyle: 'short' })
const monthFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', month: 'long' })
const timeFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })

@Component({
  selector: 'app-agenda-poll-card',
  imports: [NgTemplateOutlet, MatProgressSpinnerModule, PollResponseStatus],
  templateUrl: './agenda-poll-card.html',
  styleUrl: './agenda-poll-card.scss',
})
export class AgendaPollCard {
  readonly poll = input.required<PollSummary>()
  readonly featured = input(false)
  readonly interactive = input(true)
  readonly canAnswer = input(true)
  readonly saving = input(false)
  readonly openPoll = output<void>()

  private readonly deadline = computed(() => {
    const value = this.poll().deadline
    return value && Number.isFinite(Date.parse(value)) ? new Date(value) : null
  })
  protected readonly date = computed(() => {
    const deadline = this.deadline()
    if (!deadline) return null
    const month = monthFormat.format(deadline)
    return {
      ...formatEventDateParts(deadline.toISOString()),
      month,
      shortMonth: month === 'juillet' ? 'JUL' : month.slice(0, 3).normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase(),
      time: timeFormat.format(deadline),
      label: dateFormat.format(deadline),
    }
  })
  protected readonly responseLabel = computed(() => pollResponseLabel(this.poll().answered, this.poll().closed, this.canAnswer()))
}
