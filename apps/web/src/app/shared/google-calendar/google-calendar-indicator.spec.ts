import { TestBed } from '@angular/core/testing'
import { describe, expect, it, vi } from 'vitest'
import { GoogleCalendarApiService } from '../../core/calendar/google-calendar-api.service'
import { GoogleCalendarIndicator } from './google-calendar-indicator'

describe('GoogleCalendarIndicator', () => {
  it('keeps an uncertain removal visible and distinguishes reader access from Google display', async () => {
    const item = { troupeId: 'a', name: 'Les Improbots', state: 'available' }
    const follow = vi.fn()
      .mockResolvedValueOnce({ ...item, state: 'reader', calendarId: 'a+b@example.test' })
      .mockResolvedValueOnce({ ...item, state: 'removal-pending' })
    TestBed.configureTestingModule({
      imports: [GoogleCalendarIndicator],
      providers: [{ provide: GoogleCalendarApiService, useValue: {
        connection: async () => ({ connected: true, account: 'member@example.test', expired: false, follows: [item] }),
        follow,
      } }],
    })
    const fixture = TestBed.createComponent(GoogleCalendarIndicator)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const block = fixture.nativeElement.querySelector('.calendar-follow')
    block.querySelector('button').click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(follow).toHaveBeenCalledWith('a', true)
    expect(block.querySelector('a').href).toContain('a%2Bb%40example.test')
    block.querySelector('button').click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(follow).toHaveBeenCalledWith('a', false)
    expect(block.textContent).toContain('Retrait à confirmer')
    expect(block.querySelector('a')).toBeNull()
  })
})
