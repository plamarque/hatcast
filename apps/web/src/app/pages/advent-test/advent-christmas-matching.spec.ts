import { ComponentFixture, TestBed } from '@angular/core/testing'
import { OverlayContainer } from '@angular/cdk/overlay'
import { MatDialog, MAT_DIALOG_DEFAULT_OPTIONS } from '@angular/material/dialog'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdventChristmasMatching, ChristmasMatchingView } from './advent-christmas-matching'

describe('AdventChristmasMatching', () => {
  let fixture: ComponentFixture<AdventChristmasMatching>
  let overlay: HTMLElement
  const view: ChristmasMatchingView = {
    status: 'play',
    pointsByCorrectCount: [0, 2, 4, 6, 9, 12, 16, 20, 25],
    anecdotes: Array.from({ length: 8 }, (_, index) => ({ id: `story-${index}`, title: `Anecdote ${index}` })),
    portraits: Array.from({ length: 8 }, (_, index) => ({ id: `elf-${index}`, name: `Lutin ${index}`, url: '/advent/elf-encouragement-v1.webp' })),
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdventChristmasMatching],
      providers: [{ provide: MAT_DIALOG_DEFAULT_OPTIONS, useValue: { enterAnimationDuration: 0, exitAnimationDuration: 0 } }],
    })
    fixture = TestBed.createComponent(AdventChristmasMatching)
    overlay = TestBed.inject(OverlayContainer).getContainerElement()
    fixture.componentRef.setInput('view', view)
    fixture.detectChanges()
  })

  async function choose(index: number, portrait: number) {
    const card: HTMLButtonElement = fixture.nativeElement.querySelectorAll('.matching__card')[index]
    card.click()
    fixture.componentInstance.index.set(portrait)
    fixture.detectChanges()
    const select = overlay.querySelector<HTMLButtonElement>('mat-dialog-actions button')!
    select.click()
    await fixture.whenStable()
    fixture.detectChanges()
    await vi.waitFor(() => expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0))
  }

  it('shows Foletto’s farewell only once the grid is recorded and keeps results private', () => {
    expect(fixture.nativeElement.textContent).not.toContain('Un dernier mot de Foletto')
    fixture.componentRef.setInput('view', { status: 'waiting' })
    fixture.detectChanges()
    fixture.componentInstance.finishSpeech()
    fixture.detectChanges()
    const text = fixture.nativeElement.textContent
    expect(text).toContain('Tes réponses sont enregistrées')
    expect(text).toContain('Un dernier mot de Foletto')
    expect(text).toContain('On te souhaite un joyeux Noël !')
    expect(text).toContain('Reviens demain pour le classement final. Le palmarès suivra !')
    expect(text).not.toContain('points')
  })

  it('displays the progressive points scale supplied by the server', () => {
    expect(fixture.nativeElement.textContent).toContain('Jusqu’à 25 points')
    const table: HTMLDListElement = fixture.nativeElement.querySelector('#matching-scoring')
    expect(table.hidden).toBe(true)
    fixture.nativeElement.querySelector('.matching__scoring-button').click()
    fixture.detectChanges()
    expect(table.hidden).toBe(false)
    expect([...table.querySelectorAll('dd')].map(entry => entry.textContent?.trim()))
      .toEqual(['0 pt', '2 pts', '4 pts', '6 pts', '9 pts', '12 pts', '16 pts', '20 pts', '25 pts'])
  })

  it('shows the guest matching result without advertising its positive points', () => {
    const solution = view.anecdotes!.map((story, index) => ({ anecdoteId: story.id, portraitId: view.portraits![index].id }))
    fixture.componentRef.setInput('guestPlay', true)
    fixture.componentRef.setInput('view', { ...view, status: 'result',
      result: { choices: solution, solution, correctCount: 8, points: 25 } })
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('8 sur 8')
    expect(fixture.nativeElement.textContent).toContain('Bien associé')
    expect(fixture.nativeElement.textContent).not.toContain('25 points')
  })

  it('shows the solution and full story in anecdote order and wraps in both directions', () => {
    const anecdotes = view.anecdotes!.map((entry, index) => ({ ...entry, story: `Récit ${index}` }))
    const solution = anecdotes.map((entry, index) => ({ anecdoteId: entry.id, portraitId: view.portraits![7 - index].id }))
    const choices = [...solution].reverse().map((pair, index) => ({ ...pair, anecdoteId: anecdotes[index].id }))
    fixture.componentRef.setInput('view', { ...view, status: 'result', anecdotes,
      result: { choices, solution, correctCount: 0, points: 0 } })
    fixture.detectChanges()
    const result: HTMLElement = fixture.nativeElement.querySelector('.matching__result')
    expect(result.textContent).toContain('Lutin 7')
    expect(result.textContent).toContain('Ton choix : Lutin 0')
    expect(result.textContent).toContain('Récit 0')
    expect(result.textContent).not.toContain('Récit 1')
    result.querySelector<HTMLButtonElement>('[aria-label="Portrait précédent"]')!.click()
    fixture.detectChanges()
    expect(result.textContent).toContain('Récit 7')
    result.querySelector<HTMLButtonElement>('[aria-label="Portrait suivant"]')!.click()
    fixture.detectChanges()
    expect(result.textContent).toContain('Récit 0')
  })

  it('moves an already assigned portrait and swaps two assigned portraits', async () => {
    await choose(0, 0)
    await choose(1, 0)
    expect([...fixture.componentInstance.matches()]).toEqual([['story-1', 'elf-0']])
    await choose(0, 1)
    await choose(1, 1)
    expect(fixture.componentInstance.matches().get('story-0')).toBe('elf-0')
    expect(fixture.componentInstance.matches().get('story-1')).toBe('elf-1')
  })

  it('preloads private portraits once and aborts the batch when leaving the quiz', async () => {
    const prefix = '/v1/advent/christmas-matching/portraits/'
    const load = vi.fn((_url: string, _signal?: AbortSignal) => new Promise<Blob>(() => undefined))
    const portraits = view.portraits!.map(portrait => ({ ...portrait, url: prefix + portrait.id }))
    fixture.componentRef.setInput('view', { ...view, portraits })
    fixture.componentRef.setInput('loadPortrait', load)
    fixture.detectChanges()
    expect(load.mock.calls.map(([url]) => url)).toEqual(portraits.map(portrait => portrait.url))

    fixture.nativeElement.querySelector('.matching__card').click()
    fixture.detectChanges()
    await fixture.whenStable()
    overlay.querySelector<HTMLButtonElement>('[aria-label="Portrait suivant"]')!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    overlay.querySelector<HTMLButtonElement>('[aria-label="Portrait précédent"]')!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    expect(load).toHaveBeenCalledTimes(8)
    expect(load.mock.calls.every(([, signal]) => !signal?.aborted)).toBe(true)

    fixture.destroy()
    expect(load.mock.calls.every(([, signal]) => signal?.aborted)).toBe(true)
  })

  it('only emits a complete eight-pair grid', async () => {
    const confirm = vi.fn()
    fixture.componentInstance.confirmPairs.subscribe(confirm)
    fixture.componentInstance.submit()
    expect(confirm).not.toHaveBeenCalled()
    for (let index = 0; index < 8; index++) await choose(index, index)
    fixture.componentInstance.submit()
    expect(confirm).toHaveBeenCalledWith(
      Array.from({ length: 8 }, (_, index) => ({ anecdoteId: `story-${index}`, portraitId: `elf-${index}` })),
    )
  })
})
