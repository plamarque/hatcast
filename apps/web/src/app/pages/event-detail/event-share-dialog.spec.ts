import { TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { EventApiService } from '../../core/events/event-api.service'
import { EventShareDialog } from './event-share-dialog'

const listing = {
  title: 'Apérock',
  description: 'Description publique',
  location: 'Salle publique',
  startsAt: '2099-12-10T19:00:00Z',
}

async function open(event: object, thumbnailStatus: number) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: thumbnailStatus })))
  TestBed.configureTestingModule({
    imports: [EventShareDialog],
    providers: [
      { provide: EventApiService, useValue: { getEvent: async () => ({ ok: true, data: event }) } },
      {
        provide: MAT_DIALOG_DATA,
        useValue: { seasonId: 'season', eventId: 'show', troupeSlug: 'la-malice', troupeName: 'La Malice' },
      },
    ],
  })
  const fixture = TestBed.createComponent(EventShareDialog)
  const element = fixture.nativeElement as HTMLElement
  await vi.waitFor(() => {
    fixture.detectChanges()
    expect(element.textContent).not.toContain('Préparation de la carte…')
  })
  return element
}

describe('EventShareDialog', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('prepares public text and a booking link even when image generation is unavailable', async () => {
    const element = await open({
      publicListing: listing,
      archived: false,
      title: 'Titre interne',
      location: 'Lieu interne',
      bookingUrl: 'https://example.org/billetterie',
    }, 503)

    const message = element.querySelector('.message')?.textContent
    expect(message).toContain('Apérock\nLa Malice')
    expect(message).toContain('Salle publique\nRéserver https://example.org/billetterie')
    expect(message).not.toContain('interne')
    expect(element.textContent).toContain('Copier le message')
  })

  it('omits the booking line when the URL is absent', async () => {
    const element = await open({ publicListing: listing, archived: false }, 503)
    expect(element.querySelector('.message')?.textContent).toContain('Salle publique')
    expect(element.textContent).not.toContain('Réserver')
  })

  it('does not append a legacy ticket link to a public activity share', async () => {
    const element = await open({ publicListing: listing, archived: false, eventNature: 'STAGE', bookingUrl: 'https://example.org/billetterie' }, 503)
    expect(element.querySelector('.message')?.textContent).toContain('Salle publique')
    expect(element.textContent).not.toContain('Réserver')
  })

  it('withholds the message after public access to the artwork is withdrawn', async () => {
    const element = await open({ publicListing: listing, archived: false }, 404)
    expect(element.querySelector('.message')).toBeNull()
    expect(element.textContent).toContain('Ce spectacle ne peut pas être partagé.')
  })
})
