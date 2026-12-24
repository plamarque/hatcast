import { Component, computed, input } from '@angular/core'

export interface ResponseCount {
  label: string
  count: number
  tone?: 'available' | 'unavailable' | 'neutral'
}

@Component({
  selector: 'app-response-counts',
  template: `
    <div class="event-dispos__counts" [class.event-dispos__counts--ranked]="ranked()" role="status"
      [attr.aria-label]="label()" [attr.tabindex]="ranked() ? 0 : null">
      @for (item of displayedCounts(); track item.label) {
        <div class="event-dispos__count"
          [class.event-dispos__count--available]="item.tone === 'available'"
          [class.event-dispos__count--unavailable]="item.tone === 'unavailable'"
          [class.event-dispos__count--unknown]="item.tone === 'neutral'"
          [class.event-dispos__count--rank-upper]="item.rank !== null && item.rank >= 0.5"
          [class.event-dispos__count--rank-lower]="item.rank !== null && item.rank < 0.5"
          [style.--result-strength]="item.strength">
          <strong>{{ item.count }}</strong><span>{{ item.label }}</span>
          @if (ranked() && item.rank === 1) { <span class="cdk-visually-hidden">En tête</span> }
          @else if (ranked() && item.rank === 0) { <span class="cdk-visually-hidden">Dernier</span> }
        </div>
      }
    </div>
  `,
  styleUrl: './response-counts.scss',
})
export class ResponseCounts {
  readonly counts = input.required<ResponseCount[]>()
  readonly label = input.required<string>()
  readonly ranked = input(false)

  protected readonly displayedCounts = computed(() => {
    const counts = this.counts()
    if (!this.ranked()) {
      return counts.map(item => ({ ...item, rank: null, strength: null }))
    }
    const sorted = [...counts].sort((a, b) => b.count - a.count)
    const highest = sorted[0]?.count ?? 0
    const lowest = sorted.at(-1)?.count ?? 0
    const spread = highest - lowest
    return sorted.map(item => {
      const rank = spread > 0 ? (item.count - lowest) / spread : null
      return { ...item, rank, strength: rank === null ? null : Math.abs(rank * 2 - 1) * 100 + '%' }
    })
  })
}
