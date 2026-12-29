import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { describe, expect, it, vi } from 'vitest'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { ImproAccess } from './impro.routes'

describe('Accès à Départs d’impro', () => {
  it('retire le jeu au changement de troupe et ignore une réponse périmée', async () => {
    const selectedTroupe = signal({ id: 'a' })
    const improCatalogue = vi.fn()
      .mockResolvedValueOnce({ status: 200, data: [] })
      .mockResolvedValueOnce({ status: 200, data: [] })
      .mockResolvedValueOnce({ status: 403 })
    TestBed.configureTestingModule({
      providers: [
        { provide: TroupeApiService, useValue: { improCatalogue } },
        { provide: TroupeContextService, useValue: { selectedTroupe } },
      ],
    })
    const fixture = TestBed.createComponent(ImproAccess)
    const root = fixture.nativeElement as HTMLElement
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(root.querySelector('app-impro-page')).not.toBeNull()
    selectedTroupe.set({ id: 'b' })
    fixture.detectChanges()
    expect(root.querySelector('app-impro-page')).toBeNull()
    selectedTroupe.set({ id: 'c' })
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(improCatalogue.mock.calls[1][1].aborted).toBe(true)
    expect(root.querySelector('app-impro-page')).toBeNull()
    expect(root.textContent).toContain('indisponible')
  })
})
