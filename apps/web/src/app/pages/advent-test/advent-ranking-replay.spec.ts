import { TestBed } from '@angular/core/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdventRankingReplay } from './advent-ranking-replay'

describe('AdventRankingReplay', () => {
  let resize: () => void

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback }
      observe() {}
      disconnect() {}
    })
    TestBed.configureTestingModule({ imports: [AdventRankingReplay] })
  })

  afterEach(() => vi.unstubAllGlobals())

  function renderRace() {
    const fixture = TestBed.createComponent(AdventRankingReplay)
    // Alice and Gina share lane 1, but Alice leads even though Gina paints last in DOM order.
    const entries = ['Alice', 'Bob', 'Cyril', 'Diane', 'Emma', 'Flo', 'Gina'].map((name, i) => ({
      name, score: i === 0 ? 100 : 90, pointsByDay: { 1: i === 0 ? 100 : 90 },
      mine: false, elfPortraitUrl: i === 0 ? '/portrait.png' : null,
    }))
    fixture.componentRef.setInput('entries', entries)
    fixture.detectChanges()
    const root: HTMLElement = fixture.nativeElement
    const course = root.querySelector<HTMLElement>('.advent-race__course')!
    const riders = root.querySelectorAll<HTMLElement>('.advent-race__motion')
    Object.defineProperty(course, 'clientHeight', { value: 600, configurable: true })
    function setWidth(width: number) {
      Object.defineProperty(course, 'clientWidth', { value: width, configurable: true })
      resize()
    }
    setWidth(360)
    root.querySelector<HTMLButtonElement>('[aria-label="Jour suivant"]')!.click()
    fixture.detectChanges()
    return { fixture, root, riders, setWidth }
  }

  it('reserves room for the leading portrait and keeps both sleds at their score when resized', () => {
    const { riders, setWidth, root } = renderRace()
    const visible = (index: number) => riders[index].classList.contains('advent-race__motion--label')
    expect(visible(0)).toBe(true)
    expect(visible(6)).toBe(false)
    const finish = riders[0].style.transform
    expect(finish).toContain('600px')
    expect(root.style.getPropertyValue('--sleigh-size')).toBe('56px')
    setWidth(1080)
    expect(root.style.getPropertyValue('--sleigh-size')).toBe('86px')
    expect(riders[0].style.transform).toBe(finish)
    expect(riders[0].style.getPropertyValue('--side')).not.toBe(riders[6].style.getPropertyValue('--side'))
    expect(visible(0)).toBe(true)
    expect(visible(6)).toBe(true)
    setWidth(294)
    expect(root.style.getPropertyValue('--sleigh-size')).toBe('48px')
    expect(visible(6)).toBe(false)
  })

  it('offsets close neighbours inside a narrow lane and recentres them when the gap opens', () => {
    const { riders, setWidth, root, fixture } = renderRace()
    const shift = (i: number) => parseFloat(riders[i].style.getPropertyValue('--sleigh-shift'))
    const size = (i: number) => parseFloat(riders[i].style.getPropertyValue('--sleigh-scale'))
    expect(shift(0)).toBeGreaterThan(0)
    expect(shift(6)).toBe(-shift(0))
    expect(shift(1)).toBe(0)
    expect(size(1)).toBe(1)
    setWidth(294)
    expect(shift(0) + 48 * size(0) / 2).toBeLessThanOrEqual(49 / 2)
    setWidth(1080)
    expect(shift(0)).toBe(0)
    expect(size(0)).toBe(1)
    setWidth(360)
    Object.defineProperty(root.querySelector('.advent-race__course'), 'clientHeight', { value: 1200 })
    resize()
    expect(shift(0)).toBe(0)
    expect(shift(6)).toBe(0)
    expect(size(6)).toBe(1)
    root.querySelector<HTMLButtonElement>('[aria-label="Jour précédent"]')!.click()
    fixture.detectChanges()
    expect(shift(0)).toBeGreaterThan(0)
    expect(shift(6)).toBe(-shift(0))
  })

  it('keeps the generic elf on the same sled after an image error and exposes the whole lane', () => {
    const { fixture, root, riders } = renderRace()
    const button = riders[0].querySelector('button')!
    expect(button.getAttribute('aria-label')).toBe('Alice, couloir 1')
    button.querySelector('img')!.dispatchEvent(new Event('error'))
    fixture.detectChanges()
    expect(button.querySelector('img')!.getAttribute('src')).toBe('/advent/welcome-elf-v1.webp')
    expect(button.querySelector('.advent-race__runner')).not.toBeNull()
    button.click()
    fixture.detectChanges()
    const crew = root.querySelector('.advent-race__crew ul')!
    expect(crew.textContent).toContain('Alice · 100 pts')
    expect(crew.textContent).toContain('Gina · 90 pts')
  })
})
