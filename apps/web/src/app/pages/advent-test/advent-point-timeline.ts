import { Component, computed, input, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'

export interface AdventRankingStep {
  day: number
  bonus: boolean
  correct: boolean
  responsePoints: number
  participationPoints: number
  streakPoints: number
  giftPoints?: number
  portraitPoints?: number
  compensationReason?: string
  christmasMatches?: number
  quizPoints: number
  cumulativePoints: number
}

interface PointEvent {
  day: number
  quiz: string
  label: string
  points: number
  icon: string
  tone: 'green' | 'red' | 'gold'
}

@Component({
  selector: 'app-advent-point-timeline',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './advent-point-timeline.html',
  styleUrl: './advent-point-timeline.scss',
})
export class AdventPointTimeline {
  readonly steps = input.required<readonly AdventRankingStep[]>()
  readonly selected = signal<(PointEvent & { cumulativePoints: number }) | null>(null)

  readonly weeks = computed(() => {
    const weeks = new Map<number, PointEvent[]>()
    for (const step of this.steps()) {
      const firstDay = 1 + Math.floor((step.day - 1) / 7) * 7
      const events = weeks.get(firstDay) ?? []
      if (step.compensationReason) {
        events.push({ day: step.day, quiz: 'Bonus compensatoire', label: step.compensationReason, points: step.quizPoints, icon: 'star', tone: 'gold' })
        weeks.set(firstDay, events)
        continue
      }
      if (step.portraitPoints) {
        events.push({ day: step.day, quiz: 'Bonus Avent', label: 'Portrait de lutin adopté', points: step.portraitPoints, icon: 'portrait', tone: 'gold' })
        weeks.set(firstDay, events)
        continue
      }
      if (step.christmasMatches !== undefined) {
        const count = step.christmasMatches
        events.push({ day: step.day, quiz: 'Quiz de Noël', label: count + (count === 1 ? ' bonne association' : ' bonnes associations'), points: step.responsePoints, icon: 'redeem', tone: 'gold' })
        weeks.set(firstDay, events)
        continue
      }
      const quiz = step.bonus ? 'Quiz bonus' : 'Quiz quotidien'
      const base = { day: step.day, quiz }
      if (step.responsePoints > 0) {
        events.push({ ...base, label: 'Bonne réponse', points: step.responsePoints, icon: 'check', tone: 'green' })
      }
      events.push({
        ...base,
        label: step.correct ? 'Participation' : 'Participation malgré une mauvaise réponse',
        points: Math.min(1, step.participationPoints),
        icon: step.correct ? 'ac_unit' : 'close',
        tone: step.correct ? 'green' : 'red',
      })
      if (step.participationPoints > 1) {
        events.push({ ...base, label: 'Bonus pour les deux quiz', points: step.participationPoints - 1, icon: 'redeem', tone: 'gold' })
      }
      if (step.streakPoints > 0) {
        events.push({ ...base, label: 'Série de trois bonnes réponses', points: step.streakPoints, icon: 'star', tone: 'gold' })
      }
      if (step.giftPoints && step.giftPoints > 0) {
        events.push({ ...base, label: 'Cadeau surprise', points: step.giftPoints, icon: 'redeem', tone: 'gold' })
      }
      weeks.set(firstDay, events)
    }
    let cumulativePoints = 0
    return Array.from(weeks, ([firstDay, events]) => ({
      firstDay,
      events: events.map(event => {
        cumulativePoints += event.points
        return { ...event, cumulativePoints }
      }),
    }))
  })

  select(event: PointEvent & { cumulativePoints: number }): void {
    this.selected.update(current => current === event ? null : event)
  }
}
