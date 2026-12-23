import { MatSelect } from '@angular/material/select'
import { By } from '@angular/platform-browser'
import { Subject } from 'rxjs'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNativeDateAdapter } from '@angular/material/core'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog'
import { provideRouter } from '@angular/router'
import { OrganizerApiService } from '../../core/permissions/organizer-api.service'
import { describe, expect, it, vi } from 'vitest'
import { of } from 'rxjs'
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed'
import { MatSelectHarness } from '@angular/material/select/testing'
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing'
import { MatButtonHarness } from '@angular/material/button/testing'

import { EventApiService } from '../../core/events/event-api.service'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'
import { emptyRoleSlots, type GroupEventTypeCatalog } from '../../core/events/event-types'
import type { EventResponse } from '../../core/events/event-api.service'
import {
  buildStartsAtIso,
  EventFormDialog,
  EVENT_FORM_PAGE_HOST,
  type EventFormPageHost,
  formatStartTime,
  parseStartsAt,
  parseStartTime,
  resolveStartTimeParts,
  startTimeForForm,
  type EventFormDialogData,
} from './event-form-dialog'

function event(id: string): EventResponse {
  return {
    id,
    seasonId: 'season-1',
    slug: 'spectacle-test',
    title: 'Spectacle',
    description: null,
    location: null,
    startsAt: '2030-06-15T18:00:00Z',
    archived: false,
    templateType: 'custom',
    roleSlots: emptyRoleSlots(),
    createdAt: '',
    updatedAt: '',
  }
}

async function setup(
  data: EventFormDialogData,
  apiOverrides: Partial<Pick<EventApiService, 'createEvent' | 'updateEvent' | 'openAvailabilityResilient' | 'closeAvailability'>> = {},
  listEventTypes: TroupeApiService['listEventTypes'] = vi.fn().mockResolvedValue({ ok: true, data: {} }),
  listRoles: TroupeApiService['listRoles'] = vi.fn().mockResolvedValue({ ok: true, data: {} }),
  pageHost?: EventFormPageHost,
) {
  const close = vi.fn()
  const organizerApi = {
    listEventOrganizers: vi.fn().mockResolvedValue({ ok: true, data: [] }),
    removeEventOrganizer: vi.fn().mockResolvedValue({ ok: true, status: 204 }),
  }

  await TestBed.configureTestingModule({
    imports: [EventFormDialog, NoopAnimationsModule],
    providers: [
      provideNativeDateAdapter(),
      provideRouter([]),
      { provide: OrganizerApiService, useValue: organizerApi },
      { provide: TroupeApiService, useValue: { listEventTypes, listRoles, listCategories: vi.fn().mockResolvedValue({ ok: true, data: [{ slug: 'deplacements', label: 'Déplacements' }] }) } },
      { provide: MatDialogRef, useValue: { close } },
      { provide: MAT_DIALOG_DATA, useValue: data },
      ...(pageHost ? [{ provide: EVENT_FORM_PAGE_HOST, useValue: pageHost }] : []),
      {
        provide: EventApiService,
        useValue: {
          updateEvent: vi.fn(),
          createEvent: vi.fn(),
          ...apiOverrides,
        },
      },
    ],
  }).compileComponents()

  const fixture = TestBed.createComponent(EventFormDialog)
  fixture.detectChanges()
  await fixture.whenStable()
  return { fixture, close, organizerApi }
}

const CREATE_START_DATE = new Date(2030, 5, 15, 12, 0, 0, 0)
const CREATE_START_TIME = formatStartTime(20, 0)

/** Accès test aux membres protected du dialog. */
function dialogHarness(fixture: ComponentFixture<EventFormDialog>): {
  form: { getRawValue: () => Record<string, unknown>; patchValue: (v: Record<string, unknown>) => void; controls: Record<string, { value: unknown; invalid: boolean; disabled: boolean }> }
  submit: () => Promise<void>
  formError: string
} {
  return fixture.componentInstance as unknown as {
    form: { getRawValue: () => Record<string, unknown>; patchValue: (v: Record<string, unknown>) => void; controls: Record<string, { value: unknown; invalid: boolean; disabled: boolean }> }
    submit: () => Promise<void>
    formError: string
  }
}

function fillRequiredCreateFields(fixture: ComponentFixture<EventFormDialog>): void {
  dialogHarness(fixture).form.patchValue({
    title: 'Cabaret test',
    startDate: CREATE_START_DATE,
    startTime: CREATE_START_TIME,
  })
}

describe('EventFormDialog datetime pickers', () => {
  it('does not use datetime-local input', async () => {
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' })
    const html = fixture.nativeElement.innerHTML
    expect(html).not.toMatch(/datetime-local/i)
    expect(fixture.nativeElement.querySelector('[formcontrolname="startsAtLocal"]')).toBeNull()
  })

  it.each(['create', 'edit'] as const)('groups each date with its optional time in %s mode', async mode => {
    const { fixture } = await setup({ mode, seasonId: 'season-1', event: mode === 'edit' ? event('ev-1') : undefined })
    for (const [part, label] of [['start', 'début'], ['end', 'fin']]) {
      const date: HTMLInputElement = fixture.nativeElement.querySelector(`[formcontrolname="${part}Date"]`)
      const field = date.closest('mat-form-field')!
      expect(field.querySelector('mat-datepicker')).not.toBeNull()
      expect(date.required).toBe(part === 'start')
      const time = field.querySelector<HTMLInputElement>(`[formcontrolname="${part}Time"]`)!
      expect(time.type).toBe('time')
      expect(time.required).toBe(false)
      expect(time.readOnly).toBe(false)
      expect(time.getAttribute('aria-label')).toBe(`Heure de ${label} (facultative)`)
    }
    expect(fixture.nativeElement.querySelector('[formcontrolname="startHour"]')).toBeNull()
    expect(fixture.nativeElement.querySelector('[formcontrolname="startMinute"]')).toBeNull()
  })

  it('parses French dates entered from the keyboard', async () => {
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' })
    const form = dialogHarness(fixture).form
    const input: HTMLInputElement = fixture.nativeElement.querySelector('[formcontrolname="startDate"]')
    input.value = '15/06/2030'
    input.dispatchEvent(new Event('input'))
    expect(form.controls['startDate'].value).toEqual(CREATE_START_DATE)

    input.value = '31/06/2030'
    input.dispatchEvent(new Event('input'))
    expect(form.controls['startDate'].invalid).toBe(true)
  })

  it('createEvent sends civil dates and time without converting them in the browser zone', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledWith('season-1', expect.objectContaining({
      schedule: { startDate: '2030-06-15', startTime: '20:00', endDate: null, endTime: null },
    }))
  })

  it.each(['ANNOUNCEMENT', 'STAGE', 'TRAINING'])('creates %s in information mode', async nature => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    const select = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    select.open()
    fixture.detectChanges()
    const option = select.options.find(item => item.value === nature)!
    option._selectViaInteraction()
    fixture.detectChanges()
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledWith('season-1', expect.objectContaining({
      eventNature: nature, participationMode: 'INFORMATION',
    }))
  })

  it('creates an open training without selecting a survey format', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    const nature = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    nature.options.find(item => item.value === 'TRAINING')!._selectViaInteraction()
    fixture.detectChanges()
    const toggle = fixture.nativeElement.querySelector('.availability button') as HTMLButtonElement
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    toggle.click()
    fixture.detectChanges()
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledWith('season-1', expect.objectContaining({
      eventNature: 'TRAINING', participationMode: 'AVAILABILITY',
    }))
  })

  it('edit mode initializes startTime from event.startsAt', async () => {
    const iso = '2030-06-15T18:00:00Z'
    const { fixture } = await setup({
      mode: 'edit',
      seasonId: 'season-1',
      event: { ...event('ev-1'), startsAt: iso },
    })
    const { controls } = dialogHarness(fixture).form
    expect(controls['startTime'].value).toBe('20:00')
    expect(controls['startDate'].value).toEqual(CREATE_START_DATE)
  })

  it('updateEvent sends calendar when time changes', async () => {
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-1') })
    const { fixture } = await setup(
      { mode: 'edit', seasonId: 'season-1', event: event('ev-1') },
      { updateEvent },
    )
    const harness = dialogHarness(fixture)
    harness.form.patchValue({ startTime: '21:30' })
    await harness.submit()
    expect(updateEvent).toHaveBeenCalledWith('season-1', 'ev-1', expect.objectContaining({
      schedule: { startDate: '2030-06-15', startTime: '21:30', endDate: null, endTime: null },
    }))
  })

  it('stays invalid without start date on submit', async () => {
    const createEvent = vi.fn()
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    const harness = dialogHarness(fixture)
    harness.form.patchValue({
      title: 'Sans date',
      startDate: null,
    })
    await harness.submit()
    expect(createEvent).not.toHaveBeenCalled()
    expect(harness.form.controls['startDate'].invalid).toBe(true)
  })
})

describe('parseStartsAt / buildStartsAtIso / parseStartTime', () => {
  it('round-trips local wall clock', () => {
    const date = new Date(2030, 5, 15, 12, 0, 0, 0)
    const iso = buildStartsAtIso(date, 20, 0)
    const parsed = parseStartsAt(iso)
    expect(parsed.hour).toBe(20)
    expect(parsed.minute).toBe(0)
    expect(parsed.date.getDate()).toBe(15)
    expect(parsed.date.getMonth()).toBe(5)
  })

  it('parseStartTime accepts HH:mm 24h', () => {
    expect(parseStartTime('21:30')).toEqual({ hour: 21, minute: 30 })
    expect(parseStartTime('invalid')).toBeNull()
    expect(parseStartTime('25:00')).toBeNull()
  })

  it('resolveStartTimeParts uses midnight when empty', () => {
    expect(resolveStartTimeParts('')).toEqual({ hour: 0, minute: 0 })
    expect(resolveStartTimeParts('21:30')).toEqual({ hour: 21, minute: 30 })
  })

  it('startTimeForForm hides midnight (unspecified time)', () => {
    expect(startTimeForForm(0, 0)).toBe('')
    expect(startTimeForForm(20, 0)).toBe('20:00')
  })
})

describe('EventFormDialog optional start time', () => {
  it('accepts an end time alone after clearing the start time', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    fixture.detectChanges()
    const changeTime = (name: string, value: string) => {
      const input: HTMLInputElement = fixture.nativeElement.querySelector(`[formcontrolname="${name}"]`)
      input.value = value
      input.dispatchEvent(new Event('input'))
    }
    changeTime('startTime', '')
    changeTime('endTime', '18:30')
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledWith('season-1', expect.objectContaining({
      schedule: { startDate: '2030-06-15', startTime: null, endDate: null, endTime: '18:30' },
    }))
  })

  it('creates a draft without an hour', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    dialogHarness(fixture).form.patchValue({
      title: 'Sans heure',
      startDate: CREATE_START_DATE,
      startTime: '',
    })
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledWith('season-1', expect.objectContaining({
      schedule: { startDate: '2030-06-15', startTime: null, endDate: null, endTime: null },
    }))
  })

  it('keeps the original Paris midnight visible when editing a historical event', async () => {
    const iso = '2030-06-14T22:00:00Z'
    const { fixture } = await setup({
      mode: 'edit',
      seasonId: 'season-1',
      event: { ...event('ev-1'), startsAt: iso },
    })
    expect(dialogHarness(fixture).form.controls['startTime'].value).toBe('00:00')
  })

  it('keeps explicit midnight and a later end date after a failed save', async () => {
    const original = {
      ...event('ev-1'),
      schedule: { startDate: '2030-06-15', startTime: '00:00:00', endDate: '2030-06-16', endTime: null },
    }
    const updateEvent = vi.fn().mockResolvedValue({ ok: false, errorMessage: 'Erreur de test' })
    const { fixture, close } = await setup({ mode: 'edit', seasonId: 'season-1', event: original }, { updateEvent })
    const harness = dialogHarness(fixture)
    expect(harness.form.controls['startTime'].value).toBe('00:00')
    harness.form.patchValue({ endTime: '14:30' })
    await harness.submit()
    expect(updateEvent).toHaveBeenCalledWith('season-1', 'ev-1', expect.objectContaining({
      schedule: { startDate: '2030-06-15', startTime: '00:00', endDate: '2030-06-16', endTime: '14:30' },
    }))
    expect(harness.form.controls['endTime'].value).toBe('14:30')
    expect(harness.formError).toBe('Erreur de test')
    expect(close).not.toHaveBeenCalled()
  })

  it('rejects an earlier end date and keeps the selected values', async () => {
    const createEvent = vi.fn()
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    const harness = dialogHarness(fixture)
    const endDate = new Date(2030, 5, 14)
    harness.form.patchValue({ endDate })
    await harness.submit()
    expect(createEvent).not.toHaveBeenCalled()
    expect(harness.formError).toContain('date de fin')
    expect(harness.form.controls['endDate'].value).toBe(endDate)
  })

  it('does not submit with invalid startTime', async () => {
    const createEvent = vi.fn()
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    const harness = dialogHarness(fixture)
    harness.form.patchValue({
      title: 'Heure invalide',
      startDate: CREATE_START_DATE,
      startTime: '99:99',
    })
    await harness.submit()
    expect(createEvent).not.toHaveBeenCalled()
    expect(harness.form.controls['startTime'].invalid).toBe(true)
  })
})

describe('EventFormDialog booking URL', () => {
  it.each(['ANNOUNCEMENT', 'STAGE', 'TRAINING'])('hides the booking field and omits its value for %s', async nature => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    const control = dialogHarness(fixture).form.controls['bookingUrl']
    expect(fixture.nativeElement.querySelector('[formControlName="bookingUrl"]')).not.toBeNull()
    dialogHarness(fixture).form.patchValue({ bookingUrl: 'ftp://example.test/tickets' })
    const select = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    select.options.find(item => item.value === nature)!._selectViaInteraction()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[formControlName="bookingUrl"]')).toBeNull()
    expect(control.disabled).toBe(true)
    select.options.find(item => item.value === 'SHOW')!._selectViaInteraction()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[formControlName="bookingUrl"]')).not.toBeNull()
    expect(control.invalid).toBe(true)
    select.options.find(item => item.value === nature)!._selectViaInteraction()
    fixture.detectChanges()
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledOnce()
    expect(createEvent.mock.calls[0][1]).not.toHaveProperty('bookingUrl')
  })

  it('does not expose or resend a legacy booking link when editing an activity', async () => {
    const saved = { ...event('ev-1'), eventNature: 'TRAINING', participationMode: 'AVAILABILITY', bookingUrl: 'https://example.test/tickets' }
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: saved })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: saved }, { updateEvent })
    expect(fixture.nativeElement.querySelector('[formControlName="bookingUrl"]')).toBeNull()
    await dialogHarness(fixture).submit()
    expect(updateEvent).toHaveBeenCalledOnce()
    expect(updateEvent.mock.calls[0][2]).not.toHaveProperty('bookingUrl')
  })

  it('lets an organizer clear the saved link without sending protected fields', async () => {
    const saved = { ...event('ev-1'), bookingUrl: 'https://example.test/tickets' }
    const updateEvent = vi.fn().mockResolvedValue({
      ok: true, status: 200, data: { ...saved, bookingUrl: null },
    })
    const { fixture } = await setup({
      mode: 'edit',
      seasonId: 'season-1',
      event: saved,
      canManageEvents: false,
      canManageBooking: true,
    }, { updateEvent })
    const harness = dialogHarness(fixture)
    expect(harness.form.controls['bookingUrl'].value).toBe(saved.bookingUrl)
    harness.form.patchValue({ bookingUrl: '' })
    await harness.submit()
    expect(updateEvent).toHaveBeenCalledWith('season-1', 'ev-1', { bookingUrl: null })
  })

  it('blocks submission of a link with an unsupported scheme', async () => {
    const updateEvent = vi.fn()
    const { fixture } = await setup({
      mode: 'edit', seasonId: 'season-1', event: event('ev-1'),
    }, { updateEvent })
    const harness = dialogHarness(fixture)
    harness.form.patchValue({ bookingUrl: 'ftp://example.test/tickets' })
    await harness.submit()
    expect(harness.form.controls['bookingUrl'].invalid).toBe(true)
    expect(updateEvent).not.toHaveBeenCalled()
  })
})

describe('EventFormDialog category regression', () => {
  it('does not expose a category field in the form', async () => {
    const { fixture } = await setup({
      mode: 'edit',
      seasonId: 'season-1',
      event: event('ev-1'),
    })
    const html = fixture.nativeElement.innerHTML
    expect(html).not.toMatch(/category/i)
    expect(html).not.toMatch(/Tag \(optionnel\)/)
    expect(fixture.nativeElement.querySelector('[formcontrolname="category"]')).toBeNull()
  })
})

describe('EventFormDialog organizers and participants regression', () => {
  it('does not expose organizer or participant sections', async () => {
    const { fixture } = await setup({
      mode: 'edit',
      seasonId: 'season-1',
      event: event('ev-1'),
    })
    const html = fixture.nativeElement.innerHTML
    expect(html).not.toContain('Organisateur·ices du spectacle')
    expect(html).not.toContain('Participants du spectacle')
  })
})

describe('EventFormDialog type and roles regression', () => {
  it('does not expose type or role controls in the form', async () => {
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' })
    const html = fixture.nativeElement.innerHTML
    expect(html).not.toMatch(/Type de spectacle|type de spectacle/)
    expect(fixture.nativeElement.querySelector('[formcontrolname="templateType"]')).toBeNull()
    expect(fixture.nativeElement.querySelector('.roles-grid')).toBeNull()
    expect(html).not.toMatch(/Personnaliser/)
    expect(html).not.toMatch(/Changement de type/)
  })

  it('loads the spectacle types into the single activity selector without interaction', async () => {
    let finish!: (value: { ok: true; status: number; data: GroupEventTypeCatalog }) => void
    const listEventTypes = vi.fn().mockReturnValue(new Promise(resolve => { finish = resolve }))
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1', troupeId: 'group-1' }, {}, listEventTypes)
    const activity = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    expect(activity.disabled).toBe(false)
    expect(activity.options.some(option => option.value === 'ANNOUNCEMENT')).toBe(true)
    expect(activity.options.some(option => option.value === 'show:cabaret')).toBe(false)
    finish({ ok: true, status: 200, data: { cabaret: { label: 'Cabaret local', position: 0, roleSlots: {}, archived: false } } })
    await fixture.whenStable()
    expect(activity.options.some(option => option.value === 'show:cabaret')).toBe(true)
    expect(fixture.nativeElement.textContent).toContain('Cabaret local')
  })

  it('creates the default show with just a title and date, keeping optional details accessible', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-new') })
    const listEventTypes = vi.fn().mockResolvedValue({ ok: true, data: {
      cabaret: { label: 'Cabaret', position: 0, roleSlots: { player: 6 }, archived: false },
    } })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1', troupeId: 'group-1' }, { createEvent }, listEventTypes)
    await fixture.whenStable()
    fixture.detectChanges()
    const root: HTMLElement = fixture.nativeElement
    const activity = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    expect(activity.options.first.value).toBe('show:cabaret')
    expect(activity.value).toBe('show:cabaret')
    expect(root.querySelector('.availability')).toBeNull()
    expect(root.querySelector('#event-details')?.hasAttribute('hidden')).toBe(true)
    root.querySelector<HTMLButtonElement>('.details-toggle')!.click()
    fixture.detectChanges()
    expect(root.querySelector('#event-details')?.hasAttribute('hidden')).toBe(false)
    dialogHarness(fixture).form.patchValue({ title: 'Vendredi', startDate: CREATE_START_DATE })
    await dialogHarness(fixture).submit()
    expect(createEvent.mock.calls[0][1]).toMatchObject({ templateType: 'cabaret', schedule: { startTime: null } })
  })

  it('keeps invalid optional details visible when returning to a show', async () => {
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' })
    const root: HTMLElement = fixture.nativeElement
    const details = root.querySelector<HTMLButtonElement>('.details-toggle')!
    const activity = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    details.click()
    dialogHarness(fixture).form.patchValue({ bookingUrl: 'ftp://invalid.test' })
    details.click()
    fixture.detectChanges()
    expect(details.getAttribute('aria-expanded')).toBe('true')
    activity.options.find(option => option.value === 'STAGE')!._selectViaInteraction()
    fixture.detectChanges()
    details.click()
    fixture.detectChanges()
    expect(details.getAttribute('aria-expanded')).toBe('false')
    activity.options.find(option => option.value === 'SHOW')!._selectViaInteraction()
    fixture.detectChanges()
    expect(details.getAttribute('aria-expanded')).toBe('true')
  })

  it('creates a spectacle from the single activity choice and excludes archived types', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-new') })
    const listEventTypes = vi.fn().mockResolvedValue({ ok: true, data: {
      cabaret: { label: 'Cabaret local', position: 0, roleSlots: {}, archived: false },
      hockey: { label: 'Match de hockey', position: 1, roleSlots: { player: 6 }, archived: false },
      obsolete: { label: 'Ancien', position: 2, roleSlots: {}, archived: true },
    } })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1', troupeId: 'group-1' }, { createEvent }, listEventTypes)
    fillRequiredCreateFields(fixture)
    const selects = fixture.debugElement.queryAll(By.directive(MatSelect))
    expect(selects.length).toBe(1)
    const activity = selects[0].componentInstance as MatSelect
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(activity.options.some(option => option.value === 'show:hockey')).toBe(true)
    })
    expect(activity.options.some(option => option.value === 'show:obsolete')).toBe(false)
    activity.options.find(option => option.value === 'show:hockey')!._selectViaInteraction()
    fixture.detectChanges()
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledWith('season-1', expect.objectContaining({ templateType: 'hockey' }))
    expect(createEvent.mock.calls[0][1]).not.toHaveProperty('roleSlots')
  })

  it('selects a workshop under the stage nature without sending role needs', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-new') })
    const listEventTypes = vi.fn().mockResolvedValue({ ok: true, data: {
      cabaret: { label: 'Cabaret', position: 0, roleSlots: {}, archived: false },
      atelier: { label: 'Atelier', position: 1, roleSlots: {}, archived: false, nature: 'STAGE' },
    } })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1', troupeId: 'group-1' }, { createEvent }, listEventTypes)
    fillRequiredCreateFields(fixture)
    const activity = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(activity.options.some(option => option.value === 'type:atelier')).toBe(true)
    })
    expect(activity.options.some(option => option.value === 'show:atelier')).toBe(false)
    activity.options.find(option => option.value === 'type:atelier')!._selectViaInteraction()
    fixture.detectChanges()
    await dialogHarness(fixture).submit()
    expect(createEvent.mock.calls[0][1]).toMatchObject({ eventNature: 'STAGE', participationMode: 'INFORMATION', templateType: 'atelier' })
    expect(createEvent.mock.calls[0][1]).not.toHaveProperty('roleSlots')
    expect(createEvent.mock.calls[0][1]).not.toHaveProperty('bookingUrl')
  })

  it('enables availability in the edit form after saving an informational stage', async () => {
    const original = { ...event('ev-1'), eventNature: 'STAGE' as const, participationMode: 'INFORMATION' }
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: { ...original, participationMode: 'AVAILABILITY' } })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: original }, { updateEvent })
    fixture.detectChanges()
    const toggle = fixture.nativeElement.querySelector('.availability button') as HTMLButtonElement
    toggle.click()
    fixture.detectChanges()
    await dialogHarness(fixture).submit()
    expect(updateEvent).toHaveBeenCalledWith('season-1', 'ev-1', expect.objectContaining({ participationMode: 'AVAILABILITY' }))
  })

  it('preserves both choices added after enabling availability on an informational stage', async () => {
    const original = { ...event('ev-1'), eventNature: 'STAGE' as const, participationMode: 'INFORMATION' }
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: original })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: original }, { updateEvent })
    const loader = TestbedHarnessEnvironment.loader(fixture)
    ;(fixture.nativeElement.querySelector('.availability button') as HTMLButtonElement).click()
    await (await loader.getHarness(MatButtonHarness.with({ text: /Ajouter un choix/ }))).click()
    await (await loader.getHarness(MatAutocompleteHarness)).enterText('AAA')
    await (await loader.getHarness(MatButtonHarness.with({ text: /Ajouter.*AAA/ }))).click()
    await (await loader.getHarness(MatButtonHarness.with({ text: /Ajouter un choix/ }))).click()
    await (await loader.getHarness(MatAutocompleteHarness)).enterText('BBB')

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Enregistrer' }))).click()
    expect(updateEvent).not.toHaveBeenCalled()
    expect(fixture.nativeElement.textContent).toContain('Ajoute le choix en cours ou annule sa saisie')

    const input = fixture.nativeElement.querySelector('input[aria-autocomplete]') as HTMLInputElement
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelectorAll('.wish-row')).toHaveLength(2)
    await dialogHarness(fixture).submit()
    expect(updateEvent).toHaveBeenCalledWith('season-1', 'ev-1', expect.objectContaining({
      participationMode: 'SELECTION', newWishes: [
        { label: 'AAA', capacity: null, reusable: false },
        { label: 'BBB', capacity: null, reusable: false },
      ],
    }))
  })

  it('disables availability without sending a destructive replacement of configured wishes', async () => {
    const original = { ...event('ev-1'), eventNature: 'STAGE' as const, participationMode: 'SELECTION',
      rolePoll: true, manualSelection: true, roleSlots: { coach: 1 }, roleCapacities: { coach: 1 } }
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: { ...original, participationMode: 'INFORMATION' } })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: original }, { updateEvent })
    fixture.detectChanges()
    const toggle = fixture.nativeElement.querySelector('.availability button') as HTMLButtonElement
    toggle.click()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.wish-editor')).toBeNull()
    await dialogHarness(fixture).submit()
    const patch = updateEvent.mock.calls[0][2]
    expect(patch.participationMode).toBe('INFORMATION')
    expect(patch).not.toHaveProperty('roleSlots')
    expect(patch).not.toHaveProperty('roleCapacities')
  })

  it('copies workshop wishes only after activating availability and allows an unlimited wish', async () => {
    const first = 'role_0000000010_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const second = 'role_0000000011_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    const role = (label: string, position: number) => ({ label, position, archived: false,
      pluralLabel: label, masculineLabel: label, feminineLabel: label, masculinePluralLabel: label, femininePluralLabel: label })
    const createEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1', troupeId: 'group-1' }, { createEvent },
      vi.fn().mockResolvedValue({ ok: true, data: { atelier: { label: 'Atelier', position: 1, roleSlots: { [first]: 14, [second]: 14 }, archived: false, nature: 'STAGE' } } }),
      vi.fn().mockResolvedValue({ ok: true, data: { [first]: role('Groupe 18 h 20', 10), [second]: role('Groupe 20 h 30', 11) } }))
    fillRequiredCreateFields(fixture)
    const activity = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    await vi.waitFor(() => { fixture.detectChanges(); expect(activity.options.some(option => option.value === 'type:atelier')).toBe(true) })
    activity.options.find(option => option.value === 'type:atelier')!._selectViaInteraction()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelectorAll('input[type=number]')).toHaveLength(0)
    const toggle = fixture.nativeElement.querySelector('.availability button') as HTMLButtonElement
    toggle.click()
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.nativeElement.querySelectorAll('input[type=number]')).toHaveLength(2) })
    const inputs = fixture.nativeElement.querySelectorAll('input[type=number]') as NodeListOf<HTMLInputElement>
    expect(inputs[0].value).toBe('14')
    expect(inputs[1].value).toBe('14')
    inputs[1].value = ''
    inputs[1].dispatchEvent(new Event('input'))
    fixture.detectChanges()
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledWith('season-1', expect.objectContaining({
      participationMode: 'SELECTION', templateType: 'atelier', roleSlots: { [first]: 14, [second]: 14 }, roleCapacities: { [first]: 14 },
    }))
  })

  it('keeps new wishes local unless explicitly marked reusable', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1', troupeId: 'group-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    const activity = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    activity.options.find(option => option.value === 'STAGE')!._selectViaInteraction()
    fixture.detectChanges()
    ;(fixture.nativeElement.querySelector('.availability button') as HTMLButtonElement).click()
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.nativeElement.querySelector('.wish-editor mat-chip-set')?.textContent).toMatch(/Pas dispo.*Dispo/s) })
    const loader = TestbedHarnessEnvironment.loader(fixture)
    async function addWish(label: string) {
      await (await loader.getHarness(MatButtonHarness.with({ text: /Ajouter un choix/ }))).click()
      const picker = await loader.getHarness(MatAutocompleteHarness)
      await picker.enterText(label)
      await (await loader.getHarness(MatButtonHarness.with({ text: new RegExp(`Ajouter.*${label}`) }))).click()
    }
    await addWish('Groupe 19 h 00')
    expect(fixture.nativeElement.textContent).toContain('Groupe 19 h 00')
    await addWish('Coach invité')
    const reuseButtons = await loader.getAllHarnesses(MatButtonHarness.with({ selector: '.wish-reuse' }))
    expect(reuseButtons.length).toBe(2)
    expect(await (await reuseButtons[0].host()).getAttribute('aria-pressed')).toBe('false')
    await reuseButtons[1].click()
    expect(await (await reuseButtons[1].host()).getAttribute('aria-pressed')).toBe('true')
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledWith('season-1', expect.objectContaining({
      participationMode: 'SELECTION', newWishes: [
        { label: 'Groupe 19 h 00', capacity: null, reusable: false },
        { label: 'Coach invité', capacity: null, reusable: true },
      ],
    }))
  })

  it('shows the simple poll choices and searches catalog suggestions only after typing', async () => {
    const group20 = 'role_0000000010_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const group18 = 'role_0000000011_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    const other = 'role_0000000012_cccccccccccccccccccccccccccccccc'
    const role = (label: string, position: number) => ({ label, position, archived: false,
      pluralLabel: label, masculineLabel: label, feminineLabel: label, masculinePluralLabel: label, femininePluralLabel: label, emoji: '🎭' })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1', troupeId: 'group-1' }, {},
      vi.fn().mockResolvedValue({ ok: true, data: {} }),
      vi.fn().mockResolvedValue({ ok: true, data: { [group20]: role('Groupe 20 h 30', 10), [group18]: role('Groupe 18 h 20', 11), [other]: role('Coach', 12) } }))
    const activity = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    activity.options.find(option => option.value === 'STAGE')!._selectViaInteraction()
    fixture.detectChanges()
    ;(fixture.nativeElement.querySelector('.availability button') as HTMLButtonElement).click()
    const loader = TestbedHarnessEnvironment.loader(fixture)
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.nativeElement.querySelector('.wish-editor mat-chip-set')?.textContent).toMatch(/Pas dispo.*Dispo/s) })
    await (await loader.getHarness(MatButtonHarness.with({ text: /Ajouter un choix/ }))).click()
    const picker = await loader.getHarness(MatAutocompleteHarness)
    expect(await picker.isOpen()).toBe(false)
    const component = fixture.componentInstance as any
    expect(component.matchingWishes).toEqual([])
    await picker.enterText('gr')
    expect(component.matchingWishes).toEqual([group18, group20])
    expect(component.wishEmoji(group18)).toBe('🎭')
  })

  it('allows another activity even when the group has no active spectacle type', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1', troupeId: 'group-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    const activity = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect
    activity.options.find(option => option.value === 'TRAINING')!._selectViaInteraction()
    fixture.detectChanges()
    await dialogHarness(fixture).submit()
    expect(createEvent.mock.calls[0][1]).toMatchObject({ eventNature: 'TRAINING', participationMode: 'INFORMATION' })
    expect(createEvent.mock.calls[0][1]).not.toHaveProperty('templateType')
    expect(createEvent.mock.calls[0][1]).not.toHaveProperty('bookingUrl')
  })

  it('createEvent payload omits templateType and roleSlots', async () => {
    const createEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-new') })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    await dialogHarness(fixture).submit()
    const body = createEvent.mock.calls[0]?.[1] as Record<string, unknown>
    expect(body).not.toHaveProperty('templateType')
    expect(body).not.toHaveProperty('roleSlots')
  })

  it('updateEvent payload omits templateType and roleSlots', async () => {
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-1') })
    const { fixture } = await setup(
      { mode: 'edit', seasonId: 'season-1', event: event('ev-1') },
      { updateEvent },
    )
    const harness = dialogHarness(fixture)
    harness.form.patchValue({ title: 'Nouveau titre' })
    await harness.submit()
    const body = updateEvent.mock.calls[0]?.[2] as Record<string, unknown>
    expect(body).not.toHaveProperty('templateType')
    expect(body).not.toHaveProperty('roleSlots')
  })
})

describe('EventFormDialog slug field regression', () => {
  it('does not expose a slug field in the form', async () => {
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' })
    const html = fixture.nativeElement.innerHTML
    expect(html).not.toMatch(/Identifiant URL/)
    expect(html).not.toMatch(/Lien partageable/)
    expect(fixture.nativeElement.querySelector('[formcontrolname="slug"]')).toBeNull()
  })

  it('createEvent payload omits slug', async () => {
    const created = event('ev-new')
    const createEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: created })
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent })
    fillRequiredCreateFields(fixture)
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledWith('season-1', expect.not.objectContaining({ slug: expect.anything() }))
    const body = createEvent.mock.calls[0]?.[1] as Record<string, unknown>
    expect(body).not.toHaveProperty('slug')
  })

  it('updateEvent payload omits slug', async () => {
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: event('ev-1') })
    const { fixture } = await setup(
      { mode: 'edit', seasonId: 'season-1', event: event('ev-1') },
      { updateEvent },
    )
    const harness = dialogHarness(fixture)
    harness.form.patchValue({ title: 'Nouveau titre' })
    await harness.submit()
    expect(updateEvent).toHaveBeenCalledWith('season-1', 'ev-1', expect.not.objectContaining({ slug: expect.anything() }))
    const body = updateEvent.mock.calls[0]?.[2] as Record<string, unknown>
    expect(body).not.toHaveProperty('slug')
  })

  it('surfaces generic API error on failed update', async () => {
    const updateEvent = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      errorMessage: 'Mise à jour impossible : conflit.',
    })
    const { fixture, close } = await setup(
      { mode: 'edit', seasonId: 'season-1', event: event('ev-1') },
      { updateEvent },
    )
    const harness = dialogHarness(fixture)
    await harness.submit()
    expect(updateEvent).toHaveBeenCalled()
    expect(close).not.toHaveBeenCalled()
    expect(harness.formError).toContain('Mise à jour impossible')
  })

  it('surfaces generic API error on failed create', async () => {
    const createEvent = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      errorMessage: 'Création impossible : conflit sur le titre.',
    })
    const { fixture, close } = await setup(
      { mode: 'create', seasonId: 'season-1' },
      { createEvent },
    )
    fillRequiredCreateFields(fixture)
    const harness = dialogHarness(fixture)
    await harness.submit()
    expect(createEvent).toHaveBeenCalled()
    expect(close).not.toHaveBeenCalled()
    expect(harness.formError).toContain('Création impossible')
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.form-error')?.textContent).toContain('Création impossible')
  })

  it('closes with created event on success', async () => {
    const created = event('ev-new')
    const createEvent = vi.fn().mockResolvedValue({ ok: true, status: 200, data: created })
    const { fixture, close } = await setup(
      { mode: 'create', seasonId: 'season-1' },
      { createEvent },
    )
    fillRequiredCreateFields(fixture)
    await dialogHarness(fixture).submit()
    expect(close).toHaveBeenCalledWith(created)
  })
})


describe('EventFormDialog public listing', () => {
  it('uses the same combined date and time field for public information', async () => {
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), publicListing: true })
    expect(fixture.nativeElement.querySelector('h2').textContent.trim()).toBe('Informations pour le site public')
    const date = fixture.nativeElement.querySelector('input[formControlName="startDate"]') as HTMLInputElement
    const time = fixture.nativeElement.querySelector('input[formControlName="startTime"]') as HTMLInputElement
    expect(time.type).toBe('time')
    expect(time.getAttribute('aria-required')).toBe('true')
    expect(date.closest('mat-form-field')).toBe(time.closest('mat-form-field'))
  })

  it('converts historical public times using the Paris offset including seconds', async () => {
    const original = { ...event('ev-1'), location: 'Salle' }
    const { fixture, close } = await setup({ mode: 'edit', seasonId: 'season-1', event: original, publicListing: true })
    const form = dialogHarness(fixture)
    form.form.patchValue({ startDate: new Date(1900, 0, 1, 12), startTime: '12:00', publicEnd: '1900-01-01T13:00', description: 'Public' })
    await form.submit()
    expect(close).toHaveBeenCalledWith(expect.objectContaining({ startsAt: '1900-01-01T11:50:39.000Z', endsAt: '1900-01-01T12:50:39.000Z' }))
  })

  it('preserves the second occurrence of a public clock overlap when unchanged', async () => {
    const listing = { title: 'Public', description: 'Public', location: 'Salle', startsAt: '2030-10-27T01:30:12Z', endsAt: '2030-10-27T02:30:12Z' }
    const { fixture, close } = await setup({ mode: 'edit', seasonId: 'season-1', event: { ...event('ev-1'), description: 'Public', publicListing: listing }, publicListing: true })
    const harness = dialogHarness(fixture)
    expect(harness.form.controls['startTime'].value).toBe('02:30')
    await harness.submit()
    expect(close).toHaveBeenCalledWith(expect.objectContaining({ startsAt: listing.startsAt, endsAt: '2030-10-27T02:30:12.000Z' }))
  })

  it('prefills the Paris civil hour and preserves unknown time', async () => {
    const scheduled = { ...event('ev-1'), startsAt: '2030-06-15T18:00:00Z', schedule: { startDate: '2030-06-15', startTime: '20:00', endDate: '2030-06-15', endTime: null } }
    const { fixture, close } = await setup({ mode: 'edit', seasonId: 'season-1', event: scheduled, publicListing: true })
    const harness = dialogHarness(fixture)
    expect(harness.form.controls['startTime'].value).toBe('20:00')
    harness.form.patchValue({ location: 'Salle', description: 'Public' })
    await harness.submit()
    expect(close).toHaveBeenCalledWith(expect.objectContaining({ startsAt: '2030-06-15T18:00:00.000Z' }))
  })

  it('does not prefill a synthetic midnight for an unknown time', async () => {
    const scheduled = { ...event('ev-1'), startsAt: '2030-06-14T22:00:00Z', schedule: { startDate: '2030-06-15', startTime: null, endDate: '2030-06-15', endTime: null } }
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: scheduled, publicListing: true })
    expect(dialogHarness(fixture).form.controls['startTime'].value).toBe('')
  })

  it('uses the same description when preparing publication', async () => {
    const original = { ...event('ev-1'), location: 'Salle', description: 'Note interne' }
    const updateEvent = vi.fn()
    const { fixture, close } = await setup({
      mode: 'edit', seasonId: 'season-1', event: original, publicListing: true,
    }, { updateEvent })
    const form = dialogHarness(fixture)
    expect(form.form.getRawValue()).toMatchObject({ title: original.title, location: 'Salle', description: 'Note interne' })
    form.form.patchValue({ description: '' })
    await form.submit()
    expect(close).not.toHaveBeenCalled()

    form.form.patchValue({ startTime: '20:00', description: 'Annonce publique', publicEnd: '2000-01-01T22:00' })
    await form.submit()
    expect(close).not.toHaveBeenCalled()
    expect(form.formError).toContain('après l’heure de début')

    form.form.patchValue({ publicEnd: '' })
    await form.submit()
    expect(close).toHaveBeenCalledWith(expect.objectContaining({
      title: original.title, location: 'Salle', description: 'Annonce publique', endsAt: null,
    }))
    expect(updateEvent).not.toHaveBeenCalled()
  })
})

describe('EventFormDialog unified editing permissions', () => {
  it('publishes for a composition-only organizer without an empty PATCH', async () => {
    const original = event('ev-1')
    const published = { ...original, availabilityOpenedAt: '2030-01-01T00:00:00Z' }
    const updateEvent = vi.fn()
    const openAvailabilityResilient = vi.fn().mockResolvedValue({ ok: true, data: published })
    const { fixture, close } = await setup({ mode: 'edit', seasonId: 'season-1', event: original, canManageEvents: false, canManageComposition: true, canManagePublication: true }, { updateEvent, openAvailabilityResilient })
    ;(fixture.componentInstance as unknown as { publishDraft: boolean }).publishDraft = true
    await dialogHarness(fixture).submit()
    expect(updateEvent).not.toHaveBeenCalled()
    expect(openAvailabilityResilient).toHaveBeenCalledWith('season-1', 'ev-1')
    expect(close).toHaveBeenCalledWith(published)
  })

  it('closes unchanged for a composition-only organizer without a PATCH', async () => {
    const original = event('ev-1')
    const updateEvent = vi.fn()
    const { fixture, close } = await setup({ mode: 'edit', seasonId: 'season-1', event: original, canManageEvents: false, canManageComposition: true }, { updateEvent })
    await dialogHarness(fixture).submit()
    expect(updateEvent).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledWith(original)
  })

  it('cancels a return to draft before saving any edits', async () => {
    const updateEvent = vi.fn()
    const closeAvailability = vi.fn()
    const { fixture, close } = await setup({ mode: 'edit', seasonId: 'season-1', event: { ...event('ev-1'), availabilityOpenedAt: '2030-01-01T00:00:00Z' }, canManageEvents: true, canManagePublication: true }, { updateEvent, closeAvailability })
    vi.spyOn((fixture.componentInstance as unknown as { dialog: MatDialog }).dialog, 'open').mockReturnValue({ afterClosed: () => of(false) } as never)
    dialogHarness(fixture).form.patchValue({ title: 'Titre modifié' })
    ;(fixture.componentInstance as unknown as { revertToDraft: boolean }).revertToDraft = true
    await dialogHarness(fixture).submit()
    expect(updateEvent).not.toHaveBeenCalled()
    expect(closeAvailability).not.toHaveBeenCalled()
    expect(close).not.toHaveBeenCalled()
  })

  it('shows an empty state when there are no dedicated organizers', async () => {
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', canManageEventOrganizers: true, organizers: [] })
    expect(fixture.nativeElement.textContent).toContain('Aucun·e organisateur·ice attitré·e')
  })

  it('hides organizer and category management when permissions are absent', async () => {
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', troupeSlug: 'improbots', canManageEvents: false, canManageComposition: true, canManageEventOrganizers: false, canManageTroupe: false })
    expect(fixture.nativeElement.textContent).not.toContain('Ajouter un·e organisateur·ice')
    expect(fixture.nativeElement.textContent).not.toContain('Gérer les catégories')
  })

  it('keeps organizer removals saved immediately when the other form changes are cancelled', async () => {
    const updateEvent = vi.fn()
    const { fixture, close, organizerApi } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', canManageEvents: true, canManageEventOrganizers: true, organizers: [{ userId: 'u1', email: 'a@example.test', displayName: 'Alice', grantedAt: '' }] }, { updateEvent })
    const changed = vi.fn()
    fixture.componentInstance.organizersChanged.subscribe(changed)
    dialogHarness(fixture).form.patchValue({ title: 'Non enregistré' })
    const dialogText = fixture.nativeElement.textContent as string
    expect(dialogText).not.toContain('enregistrés immédiatement, même si tu annules')
    const remove = fixture.nativeElement.querySelector('[aria-label="Retirer Alice"]') as HTMLElement
    expect(remove).not.toBeNull()
    remove.click()
    await vi.waitFor(() => expect(organizerApi.removeEventOrganizer).toHaveBeenCalledWith('season-1', 'ev-1', 'u1'))
    await vi.waitFor(() => expect(changed).toHaveBeenCalledOnce())
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Alice')
    const cancel = [...fixture.nativeElement.querySelectorAll('button')].find((button: HTMLButtonElement) => button.textContent?.trim() === 'Annuler') as HTMLButtonElement
    cancel.click()
    expect(close).toHaveBeenCalled()
    expect(updateEvent).not.toHaveBeenCalled()
  })

  it('shows organizer removal errors without changing the list or notifying the parent', async () => {
    const { fixture, organizerApi } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', canManageEventOrganizers: true, organizers: [{ userId: 'u1', email: 'a@example.test', displayName: 'Alice', grantedAt: '' }] })
    organizerApi.removeEventOrganizer.mockResolvedValue({ ok: false, status: 403 })
    const changed = vi.fn()
    fixture.componentInstance.organizersChanged.subscribe(changed)
    ;(fixture.nativeElement.querySelector('[aria-label="Retirer Alice"]') as HTMLElement).click()
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Retrait impossible.') })
    expect(fixture.nativeElement.textContent).toContain('Alice')
    expect(changed).not.toHaveBeenCalled()
  })

  it('refreshes and reports an organizer added through the existing picker', async () => {
    const { fixture, organizerApi } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', canManageEventOrganizers: true, organizers: [] })
    organizerApi.listEventOrganizers.mockResolvedValue({ ok: true, data: [{ userId: 'u1', email: 'a@example.test', displayName: 'Alice', grantedAt: '' }] })
    const changed = vi.fn()
    fixture.componentInstance.organizersChanged.subscribe(changed)
    const dialog = (fixture.componentInstance as unknown as { dialog: MatDialog }).dialog
    vi.spyOn(dialog, 'open').mockReturnValue({ afterClosed: () => of(true) } as never)
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((element: HTMLButtonElement) => element.textContent?.includes('Ajouter un·e organisateur·ice')) as HTMLButtonElement
    expect(button).toBeTruthy()
    button.click()
    expect(changed).toHaveBeenCalledOnce()
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Alice') })
    expect(organizerApi.listEventOrganizers).toHaveBeenCalledWith('season-1', 'ev-1')
  })

  it('keeps all pending changes while managing categories and refreshes their labels', async () => {
    const { fixture, close } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', troupeSlug: 'improbots', canManageTroupe: true, canManageEvents: true, canManageComposition: true, canManagePublication: true })
    const categories = vi.mocked(TestBed.inject(TroupeApiService).listCategories)
    categories.mockResolvedValue({ ok: true, data: [{ slug: 'deplacements', label: 'Déplacements modifiés' }, { slug: 'nouveau', label: 'Nouveau' }] } as never)
    const closed = new Subject<void>()
    const open = vi.spyOn((fixture.componentInstance as unknown as { dialog: MatDialog }).dialog, 'open').mockReturnValue({ afterClosed: () => closed.asObservable() } as never)
    const component = fixture.componentInstance as unknown as { selectedTemplate: string; selectedCategory: string | null; publishDraft: boolean; categoryOptions: { slug: string | null; label: string }[] }
    const changed = vi.fn()
    fixture.componentInstance.categoriesChanged.subscribe(changed)
    dialogHarness(fixture).form.patchValue({ title: 'Titre modifié', startDate: new Date(2031, 1, 2), startTime: '21:30' })
    component.selectedTemplate = 'cabaret'
    component.selectedCategory = 'deplacements'
    component.publishDraft = true
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((element: HTMLButtonElement) => element.textContent?.includes('Gérer les catégories')) as HTMLButtonElement
    button.click()
    expect(open).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ data: { troupeId: 'troupe-1' } }))
    expect(close).not.toHaveBeenCalled()
    closed.next()
    await vi.waitFor(() => expect(component.categoryOptions).toContainEqual({ slug: 'nouveau', label: 'Nouveau' }))
    expect(component.categoryOptions).toContainEqual({ slug: 'deplacements', label: 'Déplacements modifiés' })
    expect(dialogHarness(fixture).form.getRawValue()).toMatchObject({ title: 'Titre modifié', startDate: new Date(2031, 1, 2), startTime: '21:30' })
    expect(component.selectedTemplate).toBe('cabaret')
    expect(component.selectedCategory).toBe('deplacements')
    expect(component.publishDraft).toBe(true)
    expect(changed).toHaveBeenCalledOnce()
  })

  it('retains a deleted selected category and requires another selection', async () => {
    const { fixture, close } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', troupeSlug: 'improbots', canManageTroupe: true, canManageEvents: true })
    vi.mocked(TestBed.inject(TroupeApiService).listCategories).mockResolvedValue({ ok: true, data: [] } as never)
    const closed = new Subject<void>()
    vi.spyOn((fixture.componentInstance as unknown as { dialog: MatDialog }).dialog, 'open').mockReturnValue({ afterClosed: () => closed.asObservable() } as never)
    const component = fixture.componentInstance as unknown as { selectedCategory: string | null; selectedCategoryMissing: boolean; onCategoryChanged: (slug: string | null) => void }
    component.selectedCategory = 'deplacements'
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((element: HTMLButtonElement) => element.textContent?.includes('Gérer les catégories')) as HTMLButtonElement
    button.click(); closed.next()
    await vi.waitFor(() => expect(component.selectedCategoryMissing).toBe(true))
    fixture.detectChanges()
    expect(component.selectedCategory).toBe('deplacements')
    expect(fixture.nativeElement.textContent).toContain('La catégorie sélectionnée a été supprimée')
    await dialogHarness(fixture).submit()
    expect(close).not.toHaveBeenCalled()
    component.onCategoryChanged(null)
    expect(component.selectedCategoryMissing).toBe(false)
  })

  it('shows refresh errors and lets the user retry without losing the form', async () => {
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', troupeSlug: 'improbots', canManageTroupe: true, canManageEvents: true })
    const categories = vi.mocked(TestBed.inject(TroupeApiService).listCategories)
    categories.mockResolvedValueOnce({ ok: false, status: 500 } as never).mockResolvedValueOnce({ ok: true, data: [] } as never)
    const closed = new Subject<void>()
    vi.spyOn((fixture.componentInstance as unknown as { dialog: MatDialog }).dialog, 'open').mockReturnValue({ afterClosed: () => closed.asObservable() } as never)
    dialogHarness(fixture).form.patchValue({ title: 'Conservé' })
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((element: HTMLButtonElement) => element.textContent?.includes('Gérer les catégories')) as HTMLButtonElement
    button.click(); closed.next()
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Impossible de charger les catégories.') })
    const retry = [...fixture.nativeElement.querySelectorAll('button')].find((element: HTMLButtonElement) => element.textContent?.trim() === 'Réessayer') as HTMLButtonElement
    retry.click()
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.nativeElement.textContent).not.toContain('Impossible de charger les catégories.') })
    expect(dialogHarness(fixture).form.getRawValue()['title']).toBe('Conservé')
  })

  it('explains that changing the type preserves existing needs', async () => {
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), canManageComposition: true })
    const component = fixture.componentInstance as unknown as { selectedTemplate: string }
    component.selectedTemplate = 'match'
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Les besoins actuels de l’événement sont conservés.')
  })

  it('changes type without sending existing archived or custom needs', async () => {
    const custom = 'role_0000000009_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const role = (label: string, position: number, archived = false) => ({ label, position, archived, pluralLabel: label, masculineLabel: label, feminineLabel: label, masculinePluralLabel: label, femininePluralLabel: label })
    const ev = { ...event('ev-1'), roleSlots: {player: 1, [custom]: 2}, roleCatalog: { player: role('Jeu', 0, true), volunteer: role('Aide', 1, true), [custom]: role('Photo', 9, true) } }
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: ev })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: ev, canManageEvents: false, canManageComposition: true }, { updateEvent })
    const [format] = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatSelectHarness)
    await format.open()
    await format.clickOptions({ text: /Match/ })
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Les besoins actuels de l’événement sont conservés.')
    await dialogHarness(fixture).submit()
    expect(updateEvent.mock.calls[0][2]).not.toHaveProperty('roleSlots')
  })

  it('lets a composition manager change the format without sending general details', async () => {
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-1') })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), canManageEvents: false, canManageComposition: true }, { updateEvent })
    const [format] = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatSelectHarness)
    await format.open()
    await format.clickOptions({ text: /Cabaret/ })
    await dialogHarness(fixture).submit()
    expect(updateEvent).toHaveBeenCalledWith('season-1', 'ev-1', {
      templateType: 'cabaret', eventTypeCatalogAware: true,
    })
  })


  it('loads categories and saves the selected category for an authorized editor', async () => {
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-1') })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', canManageEvents: true }, { updateEvent })
    const [, category] = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatSelectHarness)
    await category.open()
    await category.clickOptions({ text: 'Déplacements' })
    await dialogHarness(fixture).submit()
    expect(updateEvent.mock.calls[0][2]).toHaveProperty('category', 'deplacements')
  })

  it('does not send a category when event editing is denied', async () => {
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-1') })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), troupeId: 'troupe-1', canManageEvents: false, canManageComposition: true }, { updateEvent })
    const component = fixture.componentInstance as unknown as { selectedCategory: string | null; submit: () => Promise<void> }
    component.selectedCategory = 'deplacements'
    await component.submit()
    expect(updateEvent).not.toHaveBeenCalled()
  })

  it('does not include format changes when composition management is denied', async () => {
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: event('ev-1') })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: event('ev-1'), canManageEvents: true, canManageComposition: false }, { updateEvent })
    const component = fixture.componentInstance as unknown as { selectedTemplate: string; submit: () => Promise<void> }
    component.selectedTemplate = 'cabaret'
    await component.submit()
    expect(updateEvent.mock.calls[0][2]).not.toHaveProperty('templateType')
    expect(updateEvent.mock.calls[0][2]).not.toHaveProperty('roleSlots')
  })
})


describe('Event form page hosting', () => {
  it('shows all sections and delegates a successful creation to the page host', async () => {
    const host = { complete: vi.fn(), cancel: vi.fn(), persisted: vi.fn() }
    const created = event('created')
    const createEvent = vi.fn().mockResolvedValue({ ok: true, data: created })
    const { fixture, close } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent }, undefined, undefined, host)
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Créer un spectacle')
    expect(fixture.nativeElement.querySelector('.page-columns')?.textContent).toContain('Date et lieu')
    expect(fixture.nativeElement.querySelector('.details-toggle')).toBeNull()
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false)
    const title = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[formControlName="title"]')!
    title.value = 'Spectacle test'
    title.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true)
    fillRequiredCreateFields(fixture)
    await dialogHarness(fixture).submit()
    expect(host.complete).toHaveBeenCalledWith(created)
    expect(close).not.toHaveBeenCalled()
  })

  it('prevents a second create request during an in-flight save', async () => {
    const host = { complete: vi.fn(), cancel: vi.fn(), persisted: vi.fn() }
    let resolveCreate!: (result: { ok: true; data: EventResponse }) => void
    const createEvent = vi.fn().mockImplementation(() => new Promise(resolve => { resolveCreate = resolve }))
    const { fixture } = await setup({ mode: 'create', seasonId: 'season-1' }, { createEvent }, undefined, undefined, host)
    fillRequiredCreateFields(fixture)
    const first = dialogHarness(fixture).submit()
    await dialogHarness(fixture).submit()
    expect(createEvent).toHaveBeenCalledTimes(1)
    resolveCreate({ ok: true, data: event('created') })
    await first
    expect(host.complete).toHaveBeenCalledTimes(1)
  })

  it('can remove the final unused choice in the shared editor without submitting stale needs', async () => {
    const host = { complete: vi.fn(), cancel: vi.fn(), persisted: vi.fn() }
    const key = 'role_0000000001_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const definition = { label: 'Observer', position: 0, archived: false, pluralLabel: 'Observer', masculineLabel: 'Observer', feminineLabel: 'Observer', masculinePluralLabel: 'Observer', femininePluralLabel: 'Observer' }
    const original: EventResponse = { ...event('ev-1'), eventNature: 'EVENT', participationMode: 'SELECTION', rolePoll: true,
      roleSlots: { [key]: 1 }, roleCatalog: { [key]: definition }, roleCapacities: {} }
    const saved = { ...original, participationMode: 'AVAILABILITY', rolePoll: false, roleSlots: {} }
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: saved })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: original }, { updateEvent }, undefined, undefined, host)
    const remove = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[aria-label="Retirer Observer"]')!
    expect(remove.disabled).toBe(false)
    remove.click()
    fixture.detectChanges()
    await dialogHarness(fixture).submit()
    expect(updateEvent).toHaveBeenCalledWith('season-1', 'ev-1', expect.objectContaining({ participationMode: 'AVAILABILITY' }))
    expect(updateEvent.mock.calls[0][2]).not.toHaveProperty('roleSlots')
    expect(updateEvent.mock.calls[0][2]).not.toHaveProperty('roleCapacities')
  })

  it('retries failed publication without recreating a wish already saved', async () => {
    const host = { complete: vi.fn(), cancel: vi.fn(), persisted: vi.fn() }
    const original = { ...event('ev-1'), eventNature: 'STAGE' as const, participationMode: 'AVAILABILITY' }
    const wishKey = 'role_0000000001_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const saved = { ...original, participationMode: 'SELECTION', rolePoll: true, roleSlots: { [wishKey]: 1 }, roleCapacities: {},
      roleCatalog: { [wishKey]: { label: 'Observer', position: 0, archived: false, pluralLabel: 'Observer', masculineLabel: 'Observer', feminineLabel: 'Observer', masculinePluralLabel: 'Observer', femininePluralLabel: 'Observer' } } }

    const published = { ...saved, availabilityOpenedAt: '2030-01-01T00:00:00Z' }
    const updateEvent = vi.fn().mockResolvedValue({ ok: true, data: saved })
    const openAvailabilityResilient = vi.fn().mockResolvedValueOnce({ ok: false, errorMessage: 'Publication impossible.' }).mockResolvedValueOnce({ ok: true, data: published })
    const { fixture } = await setup({ mode: 'edit', seasonId: 'season-1', event: original, canManagePublication: true }, { updateEvent, openAvailabilityResilient }, undefined, undefined, host)
    const loader = TestbedHarnessEnvironment.loader(fixture)
    await (await loader.getHarness(MatButtonHarness.with({ text: /Ajouter un choix/ }))).click()
    await (await loader.getHarness(MatAutocompleteHarness)).enterText('Observer')
    await (await loader.getHarness(MatButtonHarness.with({ text: /Ajouter.*Observer/ }))).click()
    ;(fixture.componentInstance as unknown as { publishDraft: boolean }).publishDraft = true
    await dialogHarness(fixture).submit()
    expect(updateEvent).toHaveBeenCalledWith('season-1', 'ev-1', expect.objectContaining({ newWishes: [{ label: 'Observer', capacity: null, reusable: false }] }))
    expect(host.persisted).toHaveBeenCalledWith(saved)
    expect(host.complete).not.toHaveBeenCalled()
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true)
    await dialogHarness(fixture).submit()
    expect(updateEvent.mock.calls[1][2]).not.toHaveProperty('newWishes')
    expect(host.complete).toHaveBeenCalledWith(published)
  })

})
