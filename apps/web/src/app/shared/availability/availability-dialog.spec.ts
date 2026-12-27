import { TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { describe, expect, it, vi } from 'vitest'

import { GoogleCalendarApiService } from '../../core/calendar/google-calendar-api.service'
import { AvailabilityApiService } from '../../core/availability/availability-api.service'
import { MemberProfileApiService } from '../../core/member-profile/member-profile-api.service'
import { ROLE_TEMPLATES } from '../../core/events/event-types'
import { AvailabilityDialog, type AvailabilityDialogData } from './availability-dialog'
import { AvailabilityForm } from './availability-form'

const dialogData: AvailabilityDialogData = {
  seasonId: 'season-1',
  eventId: 'event-1',
  eventTitle: 'Match du samedi',
  eventStartsAt: '2030-06-15T18:00:00Z',
  subjectDisplayName: 'Patrice',
  initialStatus: 'unknown',
  troupeId: 'troupe-1',
  roleSlots: ROLE_TEMPLATES.cabaret,
  initialRoleKeys: [],
}

async function setup(data: Partial<AvailabilityDialogData> = {}) {
  const setMyAvailability = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    data: { status: 'available', roleKeys: ['player'] },
  })
  const getPreferredRoles = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    data: { preferredRoleKeys: ['player', 'mc'] },
  })
  const calendar = {
    connection: vi.fn().mockResolvedValue({ connected: true, account: 'test@example.test' }),
    availability: vi.fn().mockResolvedValue({
      state: 'busy', conflicts: [{ title: 'Répétition', start: '2030-06-15T17:30:00Z', end: '2030-06-15T19:00:00Z',
        overlapStart: '2030-06-15T18:00:00Z', overlapEnd: '2030-06-15T19:00:00Z' }],
    }),
  }
  const snackOpen = vi.fn()
  const close = vi.fn()

  await TestBed.configureTestingModule({
    imports: [AvailabilityDialog, NoopAnimationsModule],
    providers: [
      { provide: GoogleCalendarApiService, useValue: calendar },
      { provide: MatDialogRef, useValue: { close } },
      {
        provide: MAT_DIALOG_DATA,
        useValue: { ...dialogData, ...data },
      },
      {
        provide: AvailabilityApiService,
        useValue: { setMyAvailability },
      },
      {
        provide: MemberProfileApiService,
        useValue: { getPreferredRoles },
      },
      {
        provide: MatSnackBar,
        useValue: { open: snackOpen },
      },
    ],
  }).compileComponents()

  const fixture = TestBed.createComponent(AvailabilityDialog)
  fixture.detectChanges()
  await fixture.whenStable()
  fixture.detectChanges()
  return { fixture, calendar, setMyAvailability, getPreferredRoles, close, snackOpen }
}

describe('AvailabilityDialog', () => {
  it('shows the meeting below the date only after checking and preserves the draft', async () => {
    const { fixture, calendar, setMyAvailability } = await setup({ availabilityOpenedAt: '2030-01-01T10:00:00Z' })
    expect(calendar.availability).not.toHaveBeenCalled()
    const control = fixture.nativeElement.querySelector('.calendar-date__check')
    control.click()
    fixture.detectChanges()
    expect(control.textContent).toContain('En cours')
    await fixture.whenStable()
    fixture.detectChanges()
    expect(calendar.availability).toHaveBeenCalledWith('season-1', 'event-1')
    expect(fixture.nativeElement.querySelector('.availability-dialog__context').textContent).toContain('Répétition')
    expect(fixture.nativeElement.textContent).toContain('Chevauchement de 1 h')
    control.click()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Répétition')
    expect(setMyAvailability).not.toHaveBeenCalled()
  })

  it.each([false, true])('distinguishes an unknown time from explicit midnight (known=%s)', async startTimeKnown => {
    const { fixture } = await setup({ eventStartsAt: '2026-12-30T23:00:00Z', startTimeKnown })
    const date = fixture.nativeElement.querySelector('.availability-dialog__event-date').textContent
    expect(date).toContain('31 décembre 2026')
    expect(date.includes('00:00')).toBe(startTimeKnown)
  })

  it('explains that entry is closed when no role is required', async () => {
    const { fixture, setMyAvailability } = await setup({ noRequiredRoles: true })
    expect(fixture.nativeElement.textContent).toContain('Aucun rôle n’est recherché')
    expect(fixture.nativeElement.querySelector('app-availability-form')).toBeNull()
    expect(fixture.nativeElement.querySelector('mat-dialog-actions').textContent).not.toContain('Enregistrer')
    expect(setMyAvailability).not.toHaveBeenCalled()
  })
  function form(fixture: Awaited<ReturnType<typeof setup>>['fixture']): AvailabilityForm {
    return fixture.debugElement.query(d => d.componentInstance instanceof AvailabilityForm).componentInstance
  }
  function click(fixture: Awaited<ReturnType<typeof setup>>['fixture'], text: string) {
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((b: any) => b.textContent.includes(text)) as HTMLButtonElement
    button.click()
  }

  it('shows required-role errors in the fixed footer instead of the dirty hint', async () => {
    const { fixture, setMyAvailability } = await setup({ initialStatus: 'available' })
    await form(fixture).submit()
    fixture.detectChanges()
    const footer = fixture.nativeElement.querySelector('mat-dialog-actions')
    expect(footer.querySelector('[role="alert"]').textContent).toContain('Choisis au moins un rôle')
    expect(footer.textContent).not.toContain('Modifications non enregistrées')
    expect(fixture.nativeElement.querySelector('mat-dialog-content [role="alert"]')).toBeNull()
    expect(setMyAvailability).not.toHaveBeenCalled()
  })

  it('shows event context and persistent submit outside scrollable content', async () => {
    const { fixture } = await setup()
    expect(fixture.nativeElement.textContent).toContain('Indique tes disponibilités')
    expect(fixture.nativeElement.textContent).toContain('Match du samedi')
    expect(fixture.nativeElement.querySelector('mat-dialog-actions').textContent).toContain('Enregistrer')
    expect(fixture.nativeElement.querySelector('mat-dialog-content button.availability-form__details-save')).toBeNull()
  })

  it('cancels draft status roles and comment without request or result', async () => {
    const { fixture, close, setMyAvailability } = await setup()
    const editor = form(fixture) as any
    await editor.choose('available')
    editor.toggleRole('mc', true)
    editor.onCommentInput('Brouillon')
    click(fixture, 'Annuler')
    expect(setMyAvailability).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledExactlyOnceWith()
  })

  it('returns server state only after submitting successfully', async () => {
    const { fixture, close, setMyAvailability } = await setup({ initialStatus: 'available', initialRoleKeys: ['mc'] })
    setMyAvailability.mockResolvedValue({ ok: true, status: 200, data: { status: 'available', roleKeys: ['mc'], comment: 'Persisté' } })
    click(fixture, 'Enregistrer')
    await fixture.whenStable()
    expect(close).toHaveBeenCalledExactlyOnceWith({ status: 'available', roleKeys: ['mc'], comment: 'Persisté' })
  })

  it('returns the server totals after a simple availability submission', async () => {
    const { fixture, close, setMyAvailability } = await setup({
      roleSlots: ROLE_TEMPLATES.survey, initialStatus: 'available', initialRoleKeys: [],
    })
    const availabilityCounts = { available: 2, unavailable: 3, unknown: 4 }
    setMyAvailability.mockResolvedValue({ ok: true, status: 200, data: { status: 'available', roleKeys: [], availabilityCounts } })
    click(fixture, 'Enregistrer')
    await fixture.whenStable()
    expect(close).toHaveBeenCalledExactlyOnceWith({ status: 'available', roleKeys: [], comment: null, availabilityCounts })
  })

  it('keeps failed draft open and permits retry', async () => {
    const { fixture, close, setMyAvailability } = await setup({ initialStatus: 'available', initialRoleKeys: ['mc'] })
    setMyAvailability.mockResolvedValueOnce({ ok: false, status: 500 })
    click(fixture, 'Enregistrer')
    await fixture.whenStable()
    fixture.detectChanges()
    expect(close).not.toHaveBeenCalled()
    expect(fixture.nativeElement.textContent).toContain('Enregistrement impossible')
    expect(form(fixture).currentState().roleKeys).toEqual(['mc'])
    click(fixture, 'Enregistrer')
    await fixture.whenStable()
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('reopens with persisted explicit roles and no preferred precheck', async () => {
    const { fixture, getPreferredRoles } = await setup({ initialStatus: 'available', initialRoleKeys: ['mc', 'dj'], initialComment: 'À 19h' })
    expect(form(fixture).currentState()).toEqual({ status: 'available', roleKeys: ['mc', 'dj'], comment: 'À 19h' })
    expect(getPreferredRoles).not.toHaveBeenCalled()
  })
})
