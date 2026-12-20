import { TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { By } from '@angular/platform-browser'
import { MatTooltip } from '@angular/material/tooltip'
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
    expect(fixture.nativeElement.textContent).not.toContain('Sondage avec souhaits')
    expect(fixture.nativeElement.querySelector('.agenda-card__activity-icon').textContent).toContain('🎓')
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

  it.each([false, true])('places the event status below the title beside the thumbnail (featured=%s)', async featured => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    fixture.componentRef.setInput('featured', featured)
    fixture.componentRef.setInput('item', { ...item, title: 'Match avec un titre susceptible de se replier',
      teamStatusBadge: { key: 'collecting', label: 'Collecte des dispos', tone: 'collecting', shortLabel: 'Collecte' } })
    fixture.detectChanges()
    const heading = fixture.nativeElement.querySelector('.agenda-card__heading')
    const copy = heading.querySelector('.agenda-card__heading-copy')
    expect(heading.querySelector('.agenda-card__thumbnail')).toBeTruthy()
    expect(copy.firstElementChild.querySelector('.agenda-card__title')).toBeTruthy()
    expect(copy.lastElementChild.querySelector('app-composition-status-badge')?.textContent).toContain('Collecte')
    expect(fixture.nativeElement.querySelectorAll('app-composition-status-badge')).toHaveLength(1)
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
    expect(fixture.nativeElement.textContent).toContain('📣')
    expect(fixture.nativeElement.querySelector('.agenda-card__clickable').getAttribute('aria-label')).toContain('Annonce')
    expect(fixture.nativeElement.querySelector('.agenda-card__status')).toBeNull()
    const navigate = vi.fn()
    fixture.componentInstance.openEvent.subscribe(navigate)
    fixture.nativeElement.querySelector('.agenda-card__clickable').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(navigate).toHaveBeenCalledOnce()
  })

  it.each([
    ['ANNOUNCEMENT', 'AVAILABILITY'], ['TRAINING', 'AVAILABILITY'],
    ['STAGE', 'SELECTION'], ['SHOW', 'SELECTION'],
  ])('omits collective counts for %s / %s cards', async (eventNature, participationMode) => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    fixture.componentRef.setInput('item', { ...item, eventNature, participationMode, availabilityCounts: { available: 2, unavailable: 3, unknown: 4 } })
    fixture.detectChanges()
    const card = fixture.nativeElement.querySelector('.agenda-card__clickable')
    expect(card.textContent).not.toContain('2 Dispo · 3 Pas dispo · 4 Non renseigné')
    expect(card.getAttribute('aria-label')).not.toContain('2 Dispo, 3 Pas dispo, 4 Non renseigné')
    expect(fixture.nativeElement.querySelector('.agenda-card__status')).toBeTruthy()
  })

  it('omits collective counts on workshop wish polls while keeping the personal action', async () => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    const workshop = { ...item, eventNature: 'TRAINING', participationMode: 'SELECTION', rolePoll: true, availabilityOpenedAt: item.startsAt, availabilityCounts: { available: 2, unavailable: 3, unknown: 24 } }
    fixture.componentRef.setInput('item', workshop)
    fixture.componentRef.setInput('canEditAvailability', true)
    fixture.detectChanges()
    const card = fixture.nativeElement.querySelector('.agenda-card__clickable')
    expect(card.textContent).not.toContain('Sondage avec souhaits')
    expect(card.getAttribute('aria-label')).toContain('Atelier')
    expect(card.textContent).not.toContain('24 Non renseigné')
    expect(card.getAttribute('aria-label')).not.toContain('24 Non renseigné')
    const availability = vi.fn()
    fixture.componentInstance.availabilityClick.subscribe(availability)
    fixture.nativeElement.querySelector('.agenda-participation-status__trigger').click()
    expect(availability).toHaveBeenCalledOnce()

    fixture.componentRef.setInput('item', { ...workshop, availabilityOpenedAt: null })
    fixture.detectChanges()
    expect(card.textContent).toContain('Brouillon')
  })

  it('uses the announcement emoji for the type tooltip without opening the card', async () => {
    await TestBed.configureTestingModule({ imports: [AgendaEventCard, NoopAnimationsModule] }).compileComponents()
    const fixture = TestBed.createComponent(AgendaEventCard)
    fixture.componentRef.setInput('item', { ...item, title: 'Raclette', eventNature: 'ANNOUNCEMENT', participationMode: 'AVAILABILITY', availabilityOpenedAt: item.startsAt })
    fixture.detectChanges()
    const icon = fixture.debugElement.query(By.css('.agenda-card__activity-icon'))
    const tooltip = icon.injector.get(MatTooltip)
    const show = vi.spyOn(tooltip, 'show')
    const navigate = vi.fn()
    fixture.componentInstance.openEvent.subscribe(navigate)
    expect(icon.nativeElement.textContent).toBe('📣')
    expect(tooltip.message).toBe('Annonce')
    expect(fixture.nativeElement.textContent).not.toContain('Disponibilité simple')
    expect(fixture.nativeElement.querySelector('.agenda-card__title').textContent).toBe('Raclette')
    icon.nativeElement.click()
    await vi.waitFor(() => expect(show).toHaveBeenCalledWith(0))
    expect(navigate).not.toHaveBeenCalled()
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
