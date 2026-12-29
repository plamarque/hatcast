import { Component, computed, effect, inject, signal } from '@angular/core'
import type { Routes } from '@angular/router'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import type { Ingredient } from './impro-game'
import { ImproPage } from './impro-page'

@Component({
  selector: 'app-impro-access',
  imports: [ImproPage],
  styles: `
    :host { display: block; }
    p {
      margin: 0;
      padding: 1rem;
      font: var(--mat-sys-body-large);
      color: var(--mat-sys-on-surface);
    }
  `,
  template: `
    @if (catalogue(); as items) {
      <app-impro-page [catalogue]="items" />
    } @else {
      <p role="status">{{ message() }}</p>
    }
  `,
})
export class ImproAccess {
  private readonly api = inject(TroupeApiService)
  private readonly context = inject(TroupeContextService)
  private readonly troupeId = computed(() => this.context.selectedTroupe()?.id)
  private readonly result = signal<{ id: string; items?: readonly Ingredient[]; message: string } | null>(null)
  protected readonly catalogue = computed(() => {
    const result = this.result()
    return result?.id === this.troupeId() ? result?.items : undefined
  })
  protected readonly message = computed(() => {
    const id = this.troupeId()
    if (!id) return 'Choisis une troupe pour jouer.'
    const result = this.result()
    return result?.id === id ? result.message : 'Chargement du catalogue…'
  })

  constructor() {
    effect(onCleanup => {
      const id = this.troupeId()
      this.result.set(null)
      if (!id) return
      const request = new AbortController()
      onCleanup(() => request.abort())
      void this.api.improCatalogue(id, request.signal).then(response => {
        if (request.signal.aborted) return
        this.result.set({
          id,
          items: response.data,
          message: response.status === 403
            ? 'Départs d’impro est indisponible pour cette troupe.'
            : 'Impossible de charger le catalogue. Réessaie en rechargeant la page.',
        })
      })
    })
  }
}

export const improRoutes: Routes = [{ path: '', component: ImproAccess }]
