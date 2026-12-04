import { AfterViewInit, Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild, viewChildren, NgZone } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { UserAvatarComponent } from '../../shared/user-avatar/user-avatar'

export interface AdventReplayEntry {
  name: string
  score: number
  mine: boolean
  avatarUrl?: string | null
  elfPortraitUrl?: string | null
  pointsByDay?: Record<number, number>
}

interface Sleigh {
  entry: AdventReplayEntry
  scores: number[]
  firstName: string
  lane: number
  slot: number
}

const DAY_DURATION_MS = 1900
const LANE_COUNT = 6
const SHARED_DISTANCE = 0.4
const STACK_SPACING_PX = 6
const LABEL_CLEARANCE_PX = 32

@Component({
  selector: 'app-advent-ranking-replay',
  imports: [MatButtonModule, MatIconModule, UserAvatarComponent],
  templateUrl: './advent-ranking-replay.html',
  styleUrl: './advent-ranking-replay.scss',
})
export class AdventRankingReplay implements AfterViewInit {
  readonly entries = input.required<AdventReplayEntry[]>()

  protected readonly position = signal(0)
  protected readonly completedDay = computed(() => Math.floor(this.position()))
  protected readonly day = computed(() => Math.ceil(this.position()))
  protected readonly playing = signal(false)
  protected readonly selected = signal<Sleigh | null>(null)
  private readonly failedPortraits = signal<ReadonlySet<string>>(new Set())
  protected readonly lastDay = computed(() => Math.max(0, ...this.entries().flatMap(
    entry => Object.keys(entry.pointsByDay ?? {}).map(Number),
  )))
  protected readonly finishScore = computed(() => Math.max(1, ...this.entries().map(entry => entry.score)))

  protected readonly laneCount = LANE_COUNT
  protected readonly sleighs = computed(() => [...this.entries()]
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    .map((entry, index) => {
      const scores = [0]
      for (let day = 1; day <= this.lastDay(); day++) {
        scores.push(scores[day - 1] + (entry.pointsByDay?.[day] ?? 0))
      }
      return {
        entry, scores, firstName: entry.name.trim().split(/\s+/, 1)[0],
        lane: index % LANE_COUNT, slot: Math.floor(index / LANE_COUNT),
      }
    }),
  )

  protected readonly leader = computed(() => {
    const day = this.completedDay()
    const sorted = [...this.sleighs()].sort((a, b) => b.scores[day] - a.scores[day])
    const score = sorted[0]?.scores[day] ?? 0
    return { score, names: sorted.filter(player => player.scores[day] === score).map(player => player.entry.name) }
  })

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading')
  private readonly destroyRef = inject(DestroyRef)
  private readonly course = viewChild.required<ElementRef<HTMLElement>>('course')
  private readonly motion = viewChildren<ElementRef<HTMLElement>>('motion')
  private readonly zone = inject(NgZone)
  private courseHeight = 0
  private frame = 0
  private renderedPosition = 0
  protected readonly laneRiders = computed(() => {
    const selected = this.selected()
    return selected ? this.sleighs().filter(sleigh => sleigh.lane === selected.lane) : []
  })
  private crewTrigger?: HTMLElement

  constructor() {
    this.destroyRef.onDestroy(() => cancelAnimationFrame(this.frame))
  }

  ngAfterViewInit(): void {
    this.heading().nativeElement.focus({ preventScroll: true })
    const course = this.course().nativeElement
    this.courseHeight = course.clientHeight
    this.renderPosition(0)
    this.zone.runOutsideAngular(() => {
      const resize = new ResizeObserver(([entry]) => {
        this.courseHeight = entry.contentRect.height
        this.renderPosition(this.renderedPosition)
      })
      resize.observe(course)
      this.destroyRef.onDestroy(() => resize.disconnect())
    })
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      queueMicrotask(() => {
        if (!this.destroyRef.destroyed) this.play()
      })
    }
  }

  protected elfPortrait(sleigh: Sleigh): string | null {
    const url = sleigh.entry.elfPortraitUrl
    return url && !this.failedPortraits().has(url) ? url : null
  }

  protected onPortraitError(url: string): void {
    this.failedPortraits.update(failed => new Set([...failed, url]))
  }

  private renderPosition(position: number): void {
    this.renderedPosition = position
    const completed = Math.floor(position)
    const next = Math.ceil(position)
    const fraction = position - completed
    // Keep every sleigh moving. Score gains change speed smoothly within each day.
    const easedFraction = (1 - Math.cos(Math.PI * fraction)) / 2
    const sharedProgress = SHARED_DISTANCE * position / Math.max(1, this.lastDay())
    const finish = this.finishScore()
    const sleighs = this.sleighs()
    const motions = this.motion()
    const visibleLabels: number[][] = Array.from({ length: LANE_COUNT }, () => [])
    // Later sleighs paint in front when they overlap in their lane.
    for (let index = motions.length - 1; index >= 0; index--) {
      const { nativeElement } = motions[index]
      const { lane, slot } = sleighs[index]
      const scores = sleighs[index].scores
      const score = scores[completed] + (scores[next] - scores[completed]) * easedFraction
      const progress = sharedProgress + (1 - SHARED_DISTANCE) * score / finish
      nativeElement.style.transform = `translate3d(0, ${100 * progress}%, 0)`
      const labelPosition = this.courseHeight * progress + slot * STACK_SPACING_PX
      const laneLabels = visibleLabels[lane]
      const showLabel = laneLabels.every(other => Math.abs(labelPosition - other) >= LABEL_CLEARANCE_PX)
      nativeElement.classList.toggle('advent-race__motion--label', showLabel)
      if (showLabel) laneLabels.push(labelPosition)
    }

    if (completed !== this.completedDay() || next !== this.day()) {
      this.zone.run(() => this.position.set(position))
    }
  }

  protected inspect(sleigh: Sleigh, event: MouseEvent): void {
    this.pause()
    this.crewTrigger = event.currentTarget as HTMLElement
    this.selected.update(current => current === sleigh ? null : sleigh)
  }

  protected closeCrew(): void {
    this.selected.set(null)
    this.crewTrigger?.focus()
  }

  protected play(): void {
    if (this.playing()) {
      this.pause()
      return
    }
    this.selected.set(null)
    if (this.renderedPosition >= this.lastDay()) this.renderPosition(0)
    const start = this.renderedPosition
    const startedAt = performance.now() + (start === 0 ? 650 : 0)
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.playing.set(true)
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startedAt) / DAY_DURATION_MS
      const position = Math.min(this.lastDay(), start + elapsed)
      this.renderPosition(reducedMotion ? Math.floor(position) : position)
      if (position === this.lastDay()) this.zone.run(() => this.pause())
      else this.frame = requestAnimationFrame(tick)
    }
    this.zone.runOutsideAngular(() => { this.frame = requestAnimationFrame(tick) })
  }

  protected step(direction: -1 | 1): void {
    this.pause()
    this.selected.set(null)
    const current = this.renderedPosition
    const next = direction === 1 ? Math.floor(current) + 1 : Math.ceil(current) - 1
    this.renderPosition(Math.max(0, Math.min(this.lastDay(), next)))
  }

  private pause(): void {
    cancelAnimationFrame(this.frame)
    this.position.set(this.renderedPosition)
    this.playing.set(false)
  }
}
