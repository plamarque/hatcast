import { Component, InjectionToken, computed, inject, signal } from '@angular/core'
import { MatAutocompleteModule } from '@angular/material/autocomplete'
import { MatButtonModule } from '@angular/material/button'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatIconModule } from '@angular/material/icon'
import { MatInputModule } from '@angular/material/input'
import { MatMenuModule } from '@angular/material/menu'
import { MatSelectModule } from '@angular/material/select'
import { MatTooltipModule } from '@angular/material/tooltip'
import { available, draw, Ingredient, Kind, types } from './impro-game'

export const IMPRO_CATALOGUE = new InjectionToken<readonly Ingredient[]>('Catalogue commun')

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim()
}

@Component({
  selector: 'app-impro-page',
  imports: [MatAutocompleteModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatSelectModule, MatTooltipModule],
  templateUrl: './impro-page.html',
  styleUrl: './impro-page.scss',
})
export class ImproPage {
  private readonly catalogue = inject(IMPRO_CATALOGUE)
  protected readonly types = types
  protected readonly selected = signal<Ingredient[]>([])
  protected readonly kind = signal<Kind | null>(null)
  protected readonly count = signal(3)
  protected readonly query = signal('')
  protected readonly message = signal('')
  protected readonly suggestions = computed(() => {
    const search = normalize(this.query())
    return available(this.catalogue, this.selected(), this.kind()).filter(item => normalize(item.label).includes(search))
  })

  protected chooseKind(kind: Kind | null) {
    this.kind.set(kind)
    this.query.set('')
    this.message.set('')
  }

  protected add(item: Ingredient) {
    if (!this.suggestions().includes(item)) return
    this.selected.update(items => [...items, item])
    this.query.set('')
    this.message.set('')
  }

  protected drawMore() {
    const items = draw(this.catalogue, this.selected(), this.kind(), this.count())
    this.selected.update(current => [...current, ...items])
    this.query.set('')
    this.message.set(items.length < this.count()
      ? 'Ajoutés : ' + items.length + ' sur ' + this.count() + '. Tous les ingrédients disponibles ont été tirés.'
      : '')
  }

  protected remove(item: Ingredient) {
    this.selected.update(items => items.filter(current => current !== item))
    this.message.set('')
  }

  protected replace(item: Ingredient, kind: Kind | null) {
    const [replacement] = draw(this.catalogue, this.selected(), kind, 1)
    if (!replacement) {
      this.message.set('Aucun autre ingrédient disponible pour ce remplacement.')
      return
    }
    this.selected.update(items => items.map(current => current === item ? replacement : current))
    this.message.set('')
  }

  protected reset() {
    this.selected.set([])
    this.chooseKind(null)
    this.count.set(3)
  }
}
