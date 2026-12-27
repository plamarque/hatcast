import { BreakpointObserver } from '@angular/cdk/layout'
import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, Directive, ElementRef, TemplateRef, afterRenderEffect, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatDialog, MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'

export interface ChristmasMatchPair { anecdoteId: string; portraitId: string }

export interface ChristmasMatchingView {
  status: 'summary' | 'priority' | 'play' | 'waiting' | 'result'
  pointsByCorrectCount?: number[]
  anecdotes?: { id: string; title: string; story?: string | null }[]
  portraits?: { id: string; name: string; url: string }[]
  result?: { choices: ChristmasMatchPair[]; solution: ChristmasMatchPair[]; correctCount: number; points: number }
}

const genericPortrait = '/advent/elf-encouragement-v1.webp'
const privatePortraitPrefix = '/v1/advent/christmas-matching/portraits/'
type PortraitLoader = (url: string, signal?: AbortSignal) => Promise<Blob>

@Directive({
  selector: 'img[adventMatchingPortrait]',
  exportAs: 'matchingPortrait',
  host: { '[src]': 'src()' },
})
export class AdventMatchingPortrait {
  readonly source = input<string | undefined>(undefined, { alias: 'adventMatchingPortrait' })
  readonly loader = input<PortraitLoader>()
  readonly src = signal(genericPortrait)
  readonly state = signal<'ready' | 'loading' | 'unavailable'>('ready')

  constructor() {
    effect(onCleanup => {
      const url = this.source()
      const load = this.loader()
      if (!url?.startsWith(privatePortraitPrefix)) {
        this.src.set(url ?? genericPortrait)
        this.state.set('ready')
        return
      }
      this.src.set(genericPortrait)
      if (!load) {
        this.state.set('unavailable')
        return
      }
      this.state.set('loading')
      const request = new AbortController()
      let objectUrl: string | undefined
      onCleanup(() => {
        request.abort()
        if (objectUrl) URL.revokeObjectURL(objectUrl)
      })
      void load(url, request.signal).then(blob => {
        if (request.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        this.src.set(objectUrl)
        this.state.set('ready')
      }).catch(() => {
        if (!request.signal.aborted) this.state.set('unavailable')
      })
    })
  }
}

@Component({
  selector: 'app-advent-christmas-matching',
  imports: [AdventMatchingPortrait, NgTemplateOutlet, MatButtonModule, MatDialogModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './advent-christmas-matching.html',
  styleUrl: './advent-christmas-matching.scss',
})
export class AdventChristmasMatching {
  private readonly dialog = inject(MatDialog)
  private readonly breakpoints = inject(BreakpointObserver)
  private dialogRef?: ReturnType<MatDialog['open']>
  private swipeStart?: { id: number; x: number; y: number }
  private portraitBatch?: { request: AbortController; images: Map<string, Promise<Blob>> }
  private readonly phaseHeading = viewChild<ElementRef<HTMLElement>>('phaseHeading')

  private readonly correction = viewChild<ElementRef<HTMLElement>>('correction')

  readonly view = input.required<ChristmasMatchingView>()
  readonly guestPlay = input(false)
  readonly pairCount = computed(() => this.view().anecdotes?.length ?? 0)
  readonly busy = input(false)
  readonly error = input(false)
  readonly trial = input(false)
  readonly previewFarewell = input(false)
  readonly loadPortrait = input<PortraitLoader>()
  readonly confirmPairs = output<ChristmasMatchPair[]>()
  readonly refresh = output<void>()
  readonly continueToSummary = output<void>()
  readonly continuePreview = output<void>()
  readonly skipPreviewGame = output<void>()
  readonly openRanking = output<void>()
  readonly openCalendar = output<void>()

  readonly farewell = [
    'Bravo, et merci d’avoir joué avec moi pendant tout l’Avent ! J’espère que ça t’a plu et que tu repars avec plein de nouvelles histoires dans ta tête de Malicieux.',
    'Le Père Noël et moi, on va aller se reposer un peu. On te souhaite un joyeux Noël !',
    'Ah, et une dernière chose… Reviens demain pour le classement final. Le palmarès suivra !',
  ]
  readonly spokenLength = signal(0)
  readonly spokenParts = computed(() => {
    let remaining = this.spokenLength()
    return this.farewell.map(part => {
      const visible = part.slice(0, remaining)
      remaining = Math.max(0, remaining - part.length)
      return visible
    })
  })
  readonly farewellLength = this.farewell.reduce((length, part) => length + part.length, 0)
  finishSpeech(): void { this.spokenLength.set(this.farewellLength) }

  readonly matches = signal<ReadonlyMap<string, string>>(new Map())
  readonly announcement = signal('')
  readonly scoringOpen = signal(false)
  readonly active = signal<string | null>(null)
  readonly index = signal(0)
  readonly portrait = computed(() => this.view().portraits?.[this.index()])
  readonly selectedElsewhere = computed(() => {
    const id = this.portrait()?.id
    return [...this.matches()].find(([anecdote, portrait]) => portrait === id && anecdote !== this.active())?.[0]
  })
  readonly pickerTitle = computed(() => this.view().anecdotes?.find(anecdote => anecdote.id === this.active())?.title)
  readonly resultRows = computed(() => {
    const { result, anecdotes, portraits } = this.view()
    if (!result) return []
    const names = new Map(portraits?.map(portrait => [portrait.id, portrait]))
    const solution = new Map(result.solution.map(pair => [pair.anecdoteId, pair.portraitId]))
    const choices = new Map(result.choices.map(pair => [pair.anecdoteId, pair.portraitId]))
    return (anecdotes ?? []).map(anecdote => {
      const expected = solution.get(anecdote.id)
      const actual = choices.get(anecdote.id)
      return { title: anecdote.title, story: anecdote.story, correct: expected === actual, answer: names.get(expected ?? ''), chosen: names.get(actual ?? '') }
    })
  })

  readonly loadGamePortrait: PortraitLoader = (url, signal) => {
    const load = this.loadPortrait()
    if (!load) return Promise.reject(new Error('Portrait loader unavailable'))
    const batch = this.portraitBatch
    if (!batch) return load(url, signal)
    const existing = batch.images.get(url)
    if (existing) return existing
    const pending = load(url, batch.request.signal).catch(error => {
      batch.images.delete(url)
      throw error
    })
    batch.images.set(url, pending)
    return pending
  }

  constructor() {
    effect(onCleanup => {
      const view = this.view()
      if (!['play', 'result'].includes(view.status) || !this.loadPortrait()) return
      const request = new AbortController()
      this.portraitBatch = { request, images: new Map() }
      onCleanup(() => {
        this.portraitBatch = undefined
        request.abort()
      })
      untracked(() => {
        for (const { url } of view.portraits ?? []) {
          if (url.startsWith(privatePortraitPrefix)) void this.loadGamePortrait(url).catch(() => undefined)
        }
      })
    })
    effect(() => {
      if (this.view().status !== 'play') {
        this.dialogRef?.close()
        this.matches.set(new Map())
        this.index.set(0)
      }
    })
    effect(onCleanup => {
      if (this.view().status !== 'waiting' && !this.previewFarewell()) return
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        this.finishSpeech()
        return
      }
      this.spokenLength.set(0)
      const timer = setInterval(() => {
        this.spokenLength.update(length => Math.min(length + 1, this.farewellLength))
        if (this.spokenLength() >= this.farewellLength) clearInterval(timer)
      }, 24)
      onCleanup(() => clearInterval(timer))
    })
    afterRenderEffect(() => this.phaseHeading()?.nativeElement.focus())
  }

  ngOnDestroy(): void {
    this.dialogRef?.close()
  }

  assigned(anecdoteId: string) {
    return this.view().portraits?.find(portrait => portrait.id === this.matches().get(anecdoteId))
  }

  pick(template: TemplateRef<unknown>, anecdoteId: string): void {
    const portraits = this.view().portraits ?? []
    if (this.busy() || !portraits.length || this.dialogRef) return
    this.active.set(anecdoteId)
    this.index.set(Math.max(0, portraits.findIndex(portrait => portrait.id === this.matches().get(anecdoteId))))
    const fullScreen = this.breakpoints.isMatched('(max-width: 600px)')
    this.dialogRef = this.dialog.open(template, {
      width: fullScreen ? '100vw' : '34rem',
      height: fullScreen ? '100dvh' : undefined,
      maxWidth: '100vw',
      maxHeight: '100dvh',
      data: { fullScreen },
      ariaLabel: 'Choisir un lutin',
      restoreFocus: true,
    })
    this.dialogRef.afterClosed().subscribe(() => {
      this.active.set(null)
      this.dialogRef = undefined
    })
  }

  step(delta: number): void {
    const correction = this.correction()?.nativeElement
    const count = correction ? this.resultRows().length : this.view().portraits?.length ?? 0
    if (!count) return
    this.index.update(index => (index + delta + count) % count)
    if (correction && correction.getBoundingClientRect().top < 0) {
      correction.scrollIntoView({ block: 'start' })
    }
  }

  startSwipe(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0 || !['touch', 'pen'].includes(event.pointerType)) return
    const target = event.target as HTMLElement
    if (target.closest('button')) return
    this.swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY }
    const carousel = event.currentTarget as HTMLElement
    carousel.setPointerCapture(event.pointerId)
  }

  endSwipe(event: PointerEvent): void {
    const start = this.swipeStart
    if (!start || event.pointerId !== start.id) return
    this.swipeStart = undefined
    const horizontal = event.clientX - start.x
    const vertical = event.clientY - start.y
    if (Math.abs(horizontal) >= 36 && Math.abs(horizontal) > Math.abs(vertical)) {
      this.step(horizontal < 0 ? 1 : -1)
    }
  }

  cancelSwipe(event: PointerEvent): void {
    if (event.pointerId === this.swipeStart?.id) this.swipeStart = undefined
  }

  select(): void {
    const anecdoteId = this.active()
    const portraitId = this.portrait()?.id
    if (!anecdoteId || !portraitId) return
    const matches = new Map(this.matches())
    const previousAnecdote = this.selectedElsewhere()
    if (previousAnecdote) {
      const previousPortrait = matches.get(anecdoteId)
      if (previousPortrait) matches.set(previousAnecdote, previousPortrait)
      else matches.delete(previousAnecdote)
    }
    matches.set(anecdoteId, portraitId)
    this.matches.set(matches)
    const verb = previousAnecdote ? 'Association modifiée.' : 'Lutin associé.'
    this.announcement.set(`${this.portrait()?.name ?? ''}. ${verb} ${matches.size} sur ${this.pairCount()} associés.`)
    this.dialogRef?.close()
  }

  remove(): void {
    const anecdoteId = this.active()
    if (anecdoteId) {
      const matches = new Map(this.matches())
      matches.delete(anecdoteId)
      this.matches.set(matches)
      this.announcement.set(`Lutin retiré. ${matches.size} sur ${this.pairCount()} associés.`)
    }
    this.dialogRef?.close()
  }

  submit(): void {
    if (this.busy() || this.pairCount() === 0 || this.matches().size !== this.pairCount()) return
    this.confirmPairs.emit([...this.matches()].map(([anecdoteId, portraitId]) => ({ anecdoteId, portraitId })))
  }
}
