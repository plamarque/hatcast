import { TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { describe, expect, it, vi } from 'vitest'
import { AgendaEventCard } from './agenda-event-card'

const item = { eventId: 'e', eventSlug: 'e', title: 'Cabaret', startsAt: '2030-01-01T18:00:00Z', location: 'Salle', description: 'Description', seasonId: 's', seasonSlug: 's', seasonTitle: 'Saison', troupeId: 't', troupeSlug: 't', troupeName: 'Troupe', myAvailabilityStatus: 'unknown' }

describe('AgendaEventCard', () => {
  it('distinguishes an autonomous wish poll from a workshop selection', async () => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    const poll = { ...item, eventNature: 'STAGE', participationMode: 'SELECTION', rolePoll: true, availabilityOpenedAt: item.startsAt }
    fixture.componentRef.setInput('item', poll)
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Sondage avec souhaits')
    fixture.componentRef.setInput('item', { ...poll, teamStatusBadge: {
      key: 'confirmed', tone: 'confirmed', label: 'Équipe confirmée', shortLabel: 'Confirmé',
    } })
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('app-composition-status-badge')).toBeTruthy()
    expect(fixture.nativeElement.textContent).not.toContain('Sondage avec souhaits')
  })

  it('uses the member thumbnail and leaves the card usable when it fails', async () => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    fixture.componentRef.setInput('item', item)
    fixture.componentRef.setInput('viewerGender', 'non_specified')
    fixture.detectChanges()
    const image: HTMLImageElement = fixture.nativeElement.querySelector('.agenda-card__thumbnail')
    expect(image.getAttribute('src')).toBe('/v1/seasons/s/events/e/public-listing/thumbnail?size=small')
    expect(image.alt).toBe('')
    image.dispatchEvent(new Event('error'))
    expect(image.hidden).toBe(true)
    expect(fixture.nativeElement.textContent).toContain('Cabaret')
    image.dispatchEvent(new Event('load'))
    expect(image.hidden).toBe(false)
    expect(fixture.nativeElement.querySelector('.agenda-participation-status--wide')).toBeTruthy()
  })

  it('distinguishes an unknown time from a known midnight', async () => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    fixture.componentRef.setInput('item', { ...item, startsAt: '2030-06-14T22:00:00Z', startTimeKnown: false })
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.agenda-card__time')).toBeNull()
    expect(fixture.nativeElement.querySelector('.agenda-card__month').textContent).toBe('JUI')
    fixture.componentRef.setInput('item', { ...item, startsAt: '2030-06-14T22:00:00Z', startTimeKnown: true })
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.agenda-card__time').textContent).toContain('00:00')
  })

  it('displays the end date of an announcement without offering a response', async () => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    fixture.componentRef.setInput('item', { ...item, title: 'Week-end associatif', eventNature: 'ANNOUNCEMENT', participationMode: 'INFORMATION', endDate: '2030-01-02' })
    fixture.componentRef.setInput('canEditAvailability', true)
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Jusqu’au 2 janvier')
    expect(fixture.nativeElement.textContent).toContain('Information')
    expect(fixture.nativeElement.textContent).toContain('📣')
    expect(fixture.nativeElement.textContent).toContain('Annonce')
    expect(fixture.nativeElement.querySelector('.agenda-card__status')).toBeNull()
    const navigate = vi.fn()
    fixture.componentInstance.openEvent.subscribe(navigate)
    fixture.nativeElement.querySelector('.agenda-card__clickable').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(navigate).toHaveBeenCalledOnce()
  })

  it('renders simple availability counts once and exposes them in the accessible name', async () => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    fixture.componentRef.setInput('item', { ...item, eventNature: 'TRAINING', participationMode: 'AVAILABILITY', availabilityCounts: { available: 2, unavailable: 3, unknown: 4 } })
    fixture.detectChanges()
    const card = fixture.nativeElement.querySelector('.agenda-card__clickable')
    expect(card.textContent.match(/2 Dispo · 3 Pas dispo · 4 Non renseigné/g)).toHaveLength(1)
    expect(card.getAttribute('aria-label')).toContain('2 Dispo, 3 Pas dispo, 4 Non renseigné')
  })

  it.each([false, true])('preserves metadata and separates badge action from body navigation (featured=%s)', async featured => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    fixture.componentRef.setInput('item', item)
    fixture.componentRef.setInput('featured', featured)
    fixture.componentRef.setInput('viewerGender', 'non_specified')
    fixture.componentRef.setInput('canEditAvailability', true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.agenda-card__month').textContent).toBe('JAN')
    expect(fixture.nativeElement.querySelector('.agenda-card__month').title).toBe('janvier')
    const navigate = vi.fn()
    const availability = vi.fn()
    fixture.componentInstance.openEvent.subscribe(navigate)
    fixture.componentInstance.availabilityClick.subscribe(availability)
    fixture.nativeElement.querySelector('.agenda-participation-status__trigger').click()
    expect(availability).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()
    fixture.nativeElement.querySelector('.agenda-card__clickable').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(fixture.nativeElement.textContent).toContain('Salle')
    expect(fixture.nativeElement.textContent).toContain('Description')
  })
})
