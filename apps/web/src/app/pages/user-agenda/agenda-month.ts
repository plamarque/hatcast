import { Component, computed, input, output, signal, ElementRef, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatSelectModule } from '@angular/material/select'
import type { UserAgendaItem } from '../../core/agenda/user-agenda-api.service'
import type { PollSummary } from '../../core/polls/poll-api.service'
import { agendaDate, civilDate, coversDay, dateLabel, eventEnd, eventStart, monthDays, monthStart, shiftDay } from './agenda-calendar.utils'

@Component({
  selector: 'app-agenda-month',
  imports: [MatButtonModule, MatIconModule, MatFormFieldModule, MatSelectModule],
  templateUrl: './agenda-month.html',
  styleUrl: './agenda-month.scss',
})
export class AgendaMonth {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  readonly selected = input.required<string>()
  readonly today = input.required<string>()
  readonly events = input.required<UserAgendaItem[]>()
  readonly polls = input<PollSummary[]>([])
  readonly loading = input(false)
  readonly failed = input(false)
  readonly choose = output<string>()
  readonly choosingPeriod = signal(false)
  protected readonly draftYear = signal(2026)
  protected readonly draftMonth = signal(1)
  protected readonly years = Array.from({ length: 201 }, (_, i) => 1900 + i)
  protected readonly months = Array.from({ length: 12 }, (_, i) => ({
    value: i + 1,
    label: dateLabel('2000-' + String(i + 1).padStart(2, '0') + '-01', { month: 'long' }),
  }))
  protected readonly title = computed(() => dateLabel(this.selected(), { month: 'long', year: 'numeric' }))
  protected readonly days = computed(() => monthDays(this.selected()).map(date => {
    if (!date) return null
    const known = !this.loading() && !this.failed()
    const events = known ? this.events().filter(event => coversDay(event, date)) : []
    const pollCount = known ? this.polls().filter(poll => poll.deadline && agendaDate(new Date(poll.deadline)) === date).length : 0
    const count = events.length + pollCount
    const eventLabel = events.length + (events.length === 1 ? ' événement' : ' événements')
    const pollLabel = pollCount + (pollCount === 1 ? ' échéance de sondage' : ' échéances de sondage')
    const itemsLabel = pollCount > 0 ? (events.length > 0 ? eventLabel + ', ' + pollLabel : pollLabel) : eventLabel
    return {
      date, number: Number(date.slice(-2)), count,
      dots: Array.from({ length: Math.min(count, 3) }),
      before: events.some(event => eventStart(event) < date),
      after: events.some(event => eventEnd(event) > date),
      label: dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        + ', ' + (known ? itemsLabel :
          this.loading() ? 'chargement des événements' : 'événements non chargés'),
    }
  }))
  private touchStart: { x: number; y: number } | null = null

  protected changeMonth(offset: number): void {
    this.choose.emit(monthStart(this.selected(), offset))
  }

  protected togglePeriod(): void {
    this.draftYear.set(Number(this.selected().slice(0, 4)))
    this.draftMonth.set(Number(this.selected().slice(5, 7)))
    this.choosingPeriod.update(open => !open)
  }

  protected applyPeriod(): void {
    this.choosingPeriod.set(false)
    this.choose.emit(String(this.draftYear()) + '-' + String(this.draftMonth()).padStart(2, '0') + '-01')
  }

  protected keyDay(event: KeyboardEvent, date: string): void {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    let next: string
    if (event.key in offsets) next = shiftDay(date, offsets[event.key])
    else if (event.key === 'Home') next = shiftDay(date, -((civilDate(date).getUTCDay() + 6) % 7))
    else if (event.key === 'End') next = shiftDay(date, 6 - ((civilDate(date).getUTCDay() + 6) % 7))
    else if (event.key === 'PageUp' || event.key === 'PageDown') next = monthStart(date, event.key === 'PageUp' ? -1 : 1)
    else return
    event.preventDefault()
    this.choose.emit(next)
    requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLElement>('[data-day="' + next + '"]')?.focus())
  }

  protected startSwipe(event: TouchEvent): void {
    this.touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY }
  }

  protected endSwipe(event: TouchEvent): void {
    if (!this.touchStart) return
    const dx = event.changedTouches[0].clientX - this.touchStart.x
    const dy = event.changedTouches[0].clientY - this.touchStart.y
    this.touchStart = null
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) this.changeMonth(dx < 0 ? 1 : -1)
  }
}
