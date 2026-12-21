import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { MatTooltip } from '@angular/material/tooltip'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MePreferencesApiService } from '../../core/account/me-preferences-api.service'
import { SeasonAgenda } from './season-agenda'
import type { MonthEventGroup } from './season-events.utils'
import { emptyRoleSlots } from '../../core/events/event-types'

const monthGroups: MonthEventGroup[] = [
  {
    monthKey: '2026-05',
    monthLabel: 'mai 2026',
    events: [
      {
        id: 'event-1',
        seasonId: 'season-1',
        slug: 'aperock-mai',
        title: 'Apérock Mai',
        description: null,
        location: 'Salle A',
        startsAt: '2026-05-12T19:00:00.000Z',
        archived: false,
        templateType: 'cabaret',
        roleSlots: emptyRoleSlots(),
        createdAt: '',
        updatedAt: '',
        compositionLifecycle: 'preparing',
        teamStatusBadge: {
          key: 'collecting',
          label: 'Collecte des dispos',
          tone: 'collecting',
          shortLabel: 'Collecte',
        },
        dayNumber: 12,
        dayName: 'mardi',
      },
    ],
  },
]

describe('SeasonAgenda', () => {
  let fixture: ComponentFixture<SeasonAgenda>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SeasonAgenda],
    }).compileComponents()

    fixture = TestBed.createComponent(SeasonAgenda)
    fixture.componentRef.setInput('monthGroups', monthGroups)
    fixture.detectChanges()
  })

  it('shows the workshop team badge instead of an autonomous poll after activation', () => {
    const group = monthGroups[0]
    const event = { ...group.events[0], eventNature: 'STAGE', rolePoll: true, manualSelection: true }
    fixture.componentRef.setInput('monthGroups', [{ ...group, events: [event] }])
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('app-composition-status-badge')).toBeTruthy()
    expect(fixture.nativeElement.textContent).not.toContain('Sondage avec souhaits')
  })

  it('emits the event slug when a card is clicked', () => {
    const spy = vi.fn()
    fixture.componentInstance.eventClick.subscribe(spy)

    const card = fixture.nativeElement.querySelector('.agenda-card__clickable') as HTMLElement
    card.click()

    expect(spy).toHaveBeenCalledWith('aperock-mai')
  })

  it('emits the event slug on keyboard activation', () => {
    const spy = vi.fn()
    fixture.componentInstance.eventClick.subscribe(spy)

    const card = fixture.nativeElement.querySelector('.agenda-card__clickable') as HTMLElement
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))

    expect(spy).toHaveBeenCalledWith('aperock-mai')
  })

  it('shows a category badge when the event has a category', () => {
    const withTag: MonthEventGroup[] = [
      {
        ...monthGroups[0],
        events: [
          {
            ...monthGroups[0].events[0],
            category: 'deplacements',
          },
        ],
      },
    ]
    fixture.componentRef.setInput('monthGroups', withTag)
    fixture.componentRef.setInput('categoryLabels', { deplacements: 'Dépl.' })
    fixture.detectChanges()

    const badge = fixture.nativeElement.querySelector('.agenda-card__badge--category')
    expect(badge?.textContent?.trim()).toBe('Dépl.')
  })

  it('renders composition team status badge on agenda cards', () => {
    const badge = fixture.nativeElement.querySelector('.composition-status-badge--collecting')
    expect(badge?.textContent?.trim()).toBe('Collecte')
  })

  it('applique le style carte brouillon quand le spectacle est en draft', () => {
    const draftGroups: MonthEventGroup[] = [
      {
        ...monthGroups[0],
        events: [
          {
            ...monthGroups[0].events[0],
            availabilityOpenedAt: null,
            teamStatusBadge: {
              key: 'draft',
              label: 'Brouillon',
              tone: 'draft',
              shortLabel: 'Brouillon',
            },
          },
        ],
      },
    ]
    fixture.componentRef.setInput('monthGroups', draftGroups)
    fixture.detectChanges()

    const card = fixture.nativeElement.querySelector('.agenda-card')
    expect(card?.classList.contains('agenda-card--draft')).toBe(true)
  })

  it('does not announce missing availability on an informational history card', () => {
    fixture.componentRef.setInput('monthGroups', [{
      ...monthGroups[0],
      events: [{ ...monthGroups[0].events[0], participationMode: 'INFORMATION' }],
    }])
    fixture.componentRef.setInput('variant', 'history')
    fixture.detectChanges()
    const card = fixture.nativeElement.querySelector('.agenda-card')
    expect(card.querySelector('.agenda-card__clickable').getAttribute('aria-label')).toContain('Information, aucune réponse attendue')
    expect(card.querySelector('.agenda-card__clickable').getAttribute('aria-label')).not.toContain('Non renseigné')
    expect(card.querySelector('.agenda-card__status')).toBeNull()
  })

  it.each(['agenda', 'history'])('omits collective workshop wish counts in %s', variant => {
    const group = monthGroups[0]
    const event = { ...group.events[0], eventNature: 'TRAINING', participationMode: 'SELECTION', rolePoll: true, availabilityOpenedAt: group.events[0].startsAt,
      availabilityCounts: { available: 2, unavailable: 3, unknown: 24 } }
    fixture.componentRef.setInput('monthGroups', [{ ...group, events: [event] }])
    fixture.componentRef.setInput('variant', variant)
    fixture.detectChanges()
    const card = fixture.nativeElement.querySelector('.agenda-card')
    expect(card.textContent).not.toContain('24 Non renseigné')
    expect(card.textContent).not.toContain('Sondage avec souhaits')
    expect(card.querySelector('.agenda-card__clickable').getAttribute('aria-label')).toContain('Atelier')
    expect(card.querySelector('.agenda-card__clickable').getAttribute('aria-label') ?? '').not.toContain('24 Non renseigné')
    expect(card.querySelector('app-agenda-participation-status')).toBeTruthy()

    fixture.componentRef.setInput('monthGroups', [{ ...group, events: [{ ...event, availabilityOpenedAt: null }] }])
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.agenda-card').textContent).toContain('Brouillon')
  })

  it('displays the activity emoji and opens its tooltip on tap independently of navigation', async () => {
    const group = monthGroups[0]
    const event = { ...group.events[0], title: 'Raclette', eventNature: 'ANNOUNCEMENT', participationMode: 'AVAILABILITY', availabilityOpenedAt: group.events[0].startsAt }
    fixture.componentRef.setInput('monthGroups', [{ ...group, events: [event] }])
    fixture.detectChanges()
    const icon = fixture.debugElement.query(By.css('.agenda-card__activity-icon'))
    const tooltip = icon.injector.get(MatTooltip)
    const show = vi.spyOn(tooltip, 'show')
    const navigate = vi.fn()
    fixture.componentInstance.eventClick.subscribe(navigate)
    expect(tooltip.message).toBe('Annonce')
    expect(fixture.nativeElement.textContent).not.toContain('Disponibilité simple')
    icon.nativeElement.click()
    await vi.waitFor(() => expect(show).toHaveBeenCalledWith(0))
    expect(navigate).not.toHaveBeenCalled()
  })

  it.each(['agenda', 'history'])('omits collective simple availability counts in %s', variant => {
    const group = monthGroups[0]
    fixture.componentRef.setInput('monthGroups', [{ ...group, events: [{ ...group.events[0],
      eventNature: 'ANNOUNCEMENT', participationMode: 'AVAILABILITY',
      availabilityCounts: { available: 0, unavailable: 0, unknown: 32 } }] }])
    fixture.componentRef.setInput('variant', variant)
    fixture.detectChanges()
    const card = fixture.nativeElement.querySelector('.agenda-card')
    expect(card.textContent).not.toContain('32 Non renseigné')
    expect(card.querySelector('.agenda-card__clickable').getAttribute('aria-label')).not.toContain('32 Non renseigné')
    expect(card.querySelector('app-agenda-participation-status')).toBeTruthy()
  })

  it.each(['agenda', 'history'])('uses the shared card with date, thumbnail, details and wide status in %s', variant => {
    const group = monthGroups[0]
    const event = { ...group.events[0], description: 'Improvisation en public', schedule: {
      startDate: '2026-05-12', startTime: '21:00', endDate: '2026-05-13', endTime: null,
    } }
    fixture.componentRef.setInput('monthGroups', [{ ...group, events: [event] }])
    fixture.componentRef.setInput('variant', variant)
    fixture.detectChanges()
    const card = fixture.nativeElement.querySelector('app-agenda-event-card')
    expect(card.querySelector('.agenda-card__thumbnail').getAttribute('src')).toBe('/v1/seasons/season-1/events/event-1/public-listing/thumbnail?size=small')
    expect(card.querySelector('.agenda-card__month').textContent).toBe('MAI')
    expect(card.querySelector('.agenda-card__time').textContent).toContain('21:00')
    expect(card.querySelector('.agenda-card__meta-desc').textContent).toContain('Improvisation en public')
    expect(card.querySelector('.agenda-card__meta-loc').textContent).toContain('Salle A')
    expect(card.textContent).toContain('Jusqu’au 13 mai')
    expect(card.querySelector('.agenda-participation-status--wide')).toBeTruthy()
  })

  it('omits an unknown start time and keeps history actions read-only', () => {
    const group = monthGroups[0]
    const event = { ...group.events[0], schedule: { startDate: '2026-05-12', startTime: null, endDate: null, endTime: null } }
    fixture.componentRef.setInput('monthGroups', [{ ...group, events: [event] }])
    fixture.componentRef.setInput('variant', 'history')
    fixture.componentRef.setInput('canEditAvailability', true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.agenda-card__time')).toBeNull()
    expect(fixture.nativeElement.querySelector('.agenda-participation-status__trigger')).toBeNull()
  })

  it('shows participation status cell when availability editing is disabled', () => {
    fixture.componentRef.setInput('canEditAvailability', false)
    fixture.detectChanges()

    const cell = fixture.nativeElement.querySelector('.participation-event-cell--neutral')
    expect(cell).toBeTruthy()
    expect(fixture.nativeElement.querySelector('.agenda-participation-status__hint')).toBeNull()
  })

  it('shows selected participation cell on history cards when participantFocus is set', () => {
    const withFocus: MonthEventGroup[] = [
      {
        ...monthGroups[0],
        events: [
          {
            ...monthGroups[0].events[0],
            participantFocus: {
              availabilityStatus: 'available',
              compositionRoleKey: 'player',
              inTeam: true,
              slotParticipationStatus: 'confirmed',
            },
          },
        ],
      },
    ]
    fixture.componentRef.setInput('monthGroups', withFocus)
    fixture.componentRef.setInput('variant', 'history')
    fixture.componentRef.setInput('canEditAvailability', true)
    fixture.detectChanges()

    const cell = fixture.nativeElement.querySelector('.participation-event-cell--selected')
    expect(cell?.textContent).toContain('Comédien·ne')
    const card = fixture.nativeElement.querySelector('.agenda-card__clickable') as HTMLElement
    expect(card.getAttribute('aria-label')).toContain('Comédien·ne')
    expect(fixture.nativeElement.querySelector('.agenda-participation-status__trigger')).toBeNull()
  })

  it('emits availabilityClick without opening the event when the status cell is clicked', () => {
    const eventSpy = vi.fn()
    const availabilitySpy = vi.fn()
    fixture.componentRef.setInput('canEditAvailability', true)
    fixture.detectChanges()
    fixture.componentInstance.eventClick.subscribe(eventSpy)
    fixture.componentInstance.availabilityClick.subscribe(availabilitySpy)

    const trigger = fixture.nativeElement.querySelector(
      '.agenda-participation-status__trigger',
    ) as HTMLButtonElement
    trigger.click()

    expect(availabilitySpy).toHaveBeenCalledWith({ eventId: 'event-1', status: 'unknown' })
    expect(eventSpy).not.toHaveBeenCalled()
  })

  it('emits participationClick when the in-team cell is clicked', () => {
    const eventSpy = vi.fn()
    const participationSpy = vi.fn()
    const withFocus = [
      {
        monthKey: '2026-01',
        monthLabel: 'janvier 2026',
        events: [
          {
            id: 'event-confirm',
            slug: 'event-confirm',
            title: 'Cabaret',
            dayNumber: 12,
            dayName: 'lun.',
            startsAt: '2026-01-12T19:30:00Z',
            templateType: 'cabaret',
            myAvailabilityStatus: 'available' as const,
            participantFocus: {
              availabilityStatus: 'available' as const,
              compositionRoleKey: 'player',
              inTeam: true,
              slotParticipationStatus: 'pending' as const,
            },
          },
        ],
      },
    ]
    fixture.componentRef.setInput('monthGroups', withFocus)
    fixture.componentRef.setInput('variant', 'agenda')
    fixture.detectChanges()
    fixture.componentInstance.eventClick.subscribe(eventSpy)
    fixture.componentInstance.participationClick.subscribe(participationSpy)

    const trigger = fixture.nativeElement.querySelector(
      '.agenda-participation-status__trigger',
    ) as HTMLButtonElement
    trigger.click()

    expect(participationSpy).toHaveBeenCalledWith({ eventId: 'event-confirm' })
    expect(eventSpy).not.toHaveBeenCalled()
  })

  it('does not render agenda card overflow menu when user can manage events', () => {
    fixture.componentRef.setInput('canManageEvents', true)
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('.agenda-card__menu')).toBeNull()
    expect(fixture.nativeElement.querySelector('[aria-label="Actions spectacle"]')).toBeNull()
  })

  it('keeps cards visible and disables load more while refreshing', () => {
    fixture.componentRef.setInput('loading', true)
    fixture.componentRef.setInput('truncated', true)
    fixture.componentRef.setInput('loadedEventsCount', 200)
    fixture.componentRef.setInput('totalElements', 250)
    fixture.detectChanges()

    const el = fixture.nativeElement as HTMLElement
    const button = el.querySelector('.season-agenda__notice button') as HTMLButtonElement

    expect(el.querySelector('.agenda-card')).toBeTruthy()
    expect(el.textContent).toContain('200 prochains spectacles')
    expect(button.disabled).toBe(true)
  })

  it('does not fetch preferences in participation status when viewerGender is provided', async () => {
    const getPreferences = vi.fn()
    await TestBed.resetTestingModule()
    await TestBed.configureTestingModule({
      imports: [SeasonAgenda],
      providers: [{ provide: MePreferencesApiService, useValue: { getPreferences } }],
    }).compileComponents()

    const isolated = TestBed.createComponent(SeasonAgenda)
    isolated.componentRef.setInput('monthGroups', monthGroups)
    isolated.componentRef.setInput('viewerGender', 'female')
    isolated.detectChanges()
    await isolated.whenStable()

    expect(isolated.nativeElement.querySelector('app-agenda-participation-status')).toBeTruthy()
    expect(getPreferences).not.toHaveBeenCalled()
  })

  it('fetches preferences in participation status when viewerGender is not provided', async () => {
    const getPreferences = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      data: { memberDisplayName: 'Léa', preferredRoleKeys: [], gender: 'female' },
    })
    await TestBed.resetTestingModule()
    await TestBed.configureTestingModule({
      imports: [SeasonAgenda],
      providers: [{ provide: MePreferencesApiService, useValue: { getPreferences } }],
    }).compileComponents()

    const isolated = TestBed.createComponent(SeasonAgenda)
    isolated.componentRef.setInput('monthGroups', monthGroups)
    isolated.detectChanges()
    await isolated.whenStable()

    expect(isolated.nativeElement.querySelector('app-agenda-participation-status')).toBeTruthy()
    expect(getPreferences).toHaveBeenCalledTimes(1)
  })
})
