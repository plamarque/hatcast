import { AfterViewInit, Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild, viewChildren, NgZone } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'

export interface AdventReplayEntry {
  name: string
  score: number
  mine: boolean
  elfPortraitUrl?: string | null
  pointsByDay?: Record<number, number>
}

interface Sleigh {
  entry: AdventReplayEntry
  scores: number[]
  firstName: string
  lane: number
  side: number
}

const RACE_DURATION_MS = 10_000
const LANE_COUNT = 6
const SHARED_DISTANCE = 0.4
const LABEL_CLEARANCE_PX = 24 // 18px line, 4px offset and 2px clearance
const MIN_PATH_WIDTH_PX = 56

@Component({
  selector: 'app-advent-ranking-replay',
  imports: [MatButtonModule, MatIconModule],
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
    entry => Object.entries(entry.pointsByDay ?? {}).filter(([, points]) => points > 0).map(([day]) => Number(day)),
  )))
  protected readonly finishScore = computed(() => Math.max(1, ...this.entries().map(entry => entry.score)))

  protected readonly laneCount = LANE_COUNT
  protected readonly sleighs = computed(() => {
    const riders = [...this.entries()]
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map((entry, index) => {
        const scores = [0]
        for (let day = 1; day <= this.lastDay(); day++) {
          scores.push(scores[day - 1] + (entry.pointsByDay?.[day] ?? 0))
        }
        return {
          entry, scores, firstName: entry.name.trim().split(/\s+/, 1)[0],
          lane: index % LANE_COUNT, side: 0,
        }
      })
    // Keep neighbours at the finish side by side, without switching paths during playback.
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      const group = riders.filter(rider => rider.lane === lane).sort((a, b) => b.entry.score - a.entry.score)
      group.forEach((rider, index) => { rider.side = group.length === 1 ? .5 : index % 2 })
    }
    return riders
  })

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
  private readonly host = inject(ElementRef<HTMLElement>)
  private courseHeight = 0
  private sleighSize = 48
  private paired = false
  private maxShift = 0
  private maxShrink = 0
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
    this.resizeCourse()
    this.zone.runOutsideAngular(() => {
      const resize = new ResizeObserver(() => this.resizeCourse())
      resize.observe(course)
      this.destroyRef.onDestroy(() => resize.disconnect())
    })
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      queueMicrotask(() => {
        if (!this.destroyRef.destroyed) this.play()
      })
    }
  }

  private resizeCourse(): void {
    const course = this.course().nativeElement
    const laneWidth = course.clientWidth / LANE_COUNT
    const crowded = this.sleighs().length > LANE_COUNT
    this.paired = crowded && laneWidth >= 2 * MIN_PATH_WIDTH_PX
    const pathWidth = this.paired ? laneWidth / 2 : laneWidth
    const maxSize = crowded && !this.paired ? 64 : 96
    this.sleighSize = Math.max(48, Math.min(maxSize, Math.floor(pathWidth - 4)))
    // Use spare lane width first. Only the artwork shrinks to make room for a pass.
    this.maxShift = this.paired ? 0 : Math.min(laneWidth * .19, this.sleighSize * .3)
    this.maxShrink = Math.max(0, 1 - (laneWidth - 2 * this.maxShift - 1) / this.sleighSize)
    this.host.nativeElement.style.setProperty('--sleigh-size', this.sleighSize + 'px')
    course.classList.toggle('advent-race__course--paired', this.paired)
    this.courseHeight = course.clientHeight
    this.renderPosition(this.renderedPosition)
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
    const positions = motions.map(({ nativeElement }, index) => {
      const { lane, side, scores } = sleighs[index]
      const score = scores[completed] + (scores[next] - scores[completed]) * easedFraction
      const progress = sharedProgress + (1 - SHARED_DISTANCE) * score / finish
      return { nativeElement, y: this.courseHeight * progress, path: this.paired ? lane * 2 + side : lane,
        gap: Infinity, direction: 1 }
    })

    // Paint leaders in front. A name also needs to clear the next portrait, even
    // if that rider's own name is hidden.
    const nearest = new Map<number, typeof positions[number]>()
    positions.sort((a, b) => b.y - a.y)
    positions.forEach((rider, index) => {
      const { nativeElement, y, path } = rider
      nativeElement.style.setProperty('--depth', String(positions.length - index))
      nativeElement.style.transform = `translate3d(0, ${y}px, 0)`
      const ahead = nearest.get(path)
      if (ahead) {
        rider.gap = ahead.y - y
        ahead.gap = Math.min(ahead.gap, rider.gap)
        rider.direction = -ahead.direction
      }
      nativeElement.classList.toggle('advent-race__motion--label', rider.gap >= this.sleighSize + LABEL_CLEARANCE_PX)
      nearest.set(path, rider)
    })

    // Both neighbours move apart, reaching full offset at half a sprite's height.
    for (const { nativeElement, gap, direction } of positions) {
      const proximity = Math.max(0, Math.min(1, 2 * (1 - gap / this.sleighSize)))
      nativeElement.style.setProperty('--sleigh-shift', `${direction * proximity * this.maxShift}px`)
      nativeElement.style.setProperty('--sleigh-scale', String(1 - proximity * this.maxShrink))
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
      const progress = Math.max(0, now - startedAt) / RACE_DURATION_MS
      const position = Math.min(this.lastDay(), start + progress * this.lastDay())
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
