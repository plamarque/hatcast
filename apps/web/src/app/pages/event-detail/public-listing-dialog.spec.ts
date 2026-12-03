import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { TestBed } from '@angular/core/testing'
import { parisStartCandidates, PublicListingDialog } from './public-listing-dialog'

describe('public listing confirmation', () => {
  it('resolves both Paris offsets and rejects the spring gap', () => {
    expect(parisStartCandidates('2032-01-03T20:00')).toEqual([
      { start: '2032-01-03T19:00:00.000Z', offset: 'UTC+01:00' },
    ])
    expect(parisStartCandidates('2032-07-03T20:00')).toEqual([
      { start: '2032-07-03T18:00:00.000Z', offset: 'UTC+02:00' },
    ])
    expect(parisStartCandidates('2032-03-28T02:30')).toEqual([])
    expect(parisStartCandidates('2032-10-31T02:30').map(candidate => candidate.start)).toEqual([
      '2032-10-31T00:30:00.000Z', '2032-10-31T01:30:00.000Z',
    ])
  })

  it('leaves public description empty and keeps internal publishing available', () => {
    TestBed.configureTestingModule({
      providers: [{
        provide: MAT_DIALOG_DATA,
        useValue: {
          draft: true,
          event: {
            title: 'Cabaret',
            description: 'Note interne',
            location: 'Salle',
            startsAt: '2032-01-03T19:00:00Z',
          },
        },
      }],
    })
    const fixture = TestBed.createComponent(PublicListingDialog)
    fixture.detectChanges()
    const host: HTMLElement = fixture.nativeElement
    const description = host.querySelector('textarea')!
    expect(description.value).toBe('')
    const [start, end] = [...host.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]')]
    expect(start.value).toBe('2032-01-03T20:00')
    expect(end.value).toBe('')
    const buttons = [...host.querySelectorAll('button')]
    const internal = buttons.find(button => button.textContent?.includes('Publier dans HatCast seul'))!
    const publicButton = buttons.find(button => button.textContent?.includes('Publier et diffuser sur le site'))!
    expect(internal.disabled).toBe(false)
    expect(publicButton.disabled).toBe(true)
    description.value = 'Texte public'
    description.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(publicButton.disabled).toBe(false)
    end.value = start.value
    end.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(publicButton.disabled).toBe(true)
    expect(host.textContent).toContain('L’heure de fin publique doit être après l’heure de début.')
    end.value = '2032-01-03T21:30'
    end.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(publicButton.disabled).toBe(false)
  })
})
