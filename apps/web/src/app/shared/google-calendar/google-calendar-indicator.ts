import { Component, effect, inject, input, signal } from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { ActivatedRoute } from '@angular/router'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { GoogleCalendarApiService, type CalendarConnection, type CalendarFollow, type CalendarResult } from '../../core/calendar/google-calendar-api.service'

@Component({
  selector: 'app-google-calendar-indicator',
  imports: [NgTemplateOutlet, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './google-calendar-indicator.html',
  styleUrl: './google-calendar-indicator.scss',
})
export class GoogleCalendarIndicator {
  private readonly api = inject(GoogleCalendarApiService)
  private readonly route = inject(ActivatedRoute, { optional: true })
  readonly seasonId = input('')
  readonly eventId = input('')
  readonly troupeId = input<string>()
  protected readonly connection = signal<CalendarConnection | null>(null)
  protected readonly loading = signal(false)
  protected readonly result = signal<CalendarResult | null>(null)
  protected readonly expanded = signal(false)
  private generation = 0

  constructor() {
    effect(onCleanup => {
      this.seasonId()
      const eventId = this.eventId()
      const troupeId = this.troupeId()
      const current = ++this.generation
      this.connection.set(null)
      this.loading.set(false)
      this.expanded.set(false)
      const failed = !eventId && this.route?.snapshot.queryParamMap.get('calendar') === 'failed'
      this.result.set(failed ? { state: 'error' } : null)
      void this.api.connection(troupeId).then(account => {
        if (current === this.generation) this.connection.set(account)
      })
      onCleanup(() => { this.generation++ })
    })
  }

  protected activate(): void {
    const account = this.connection()
    if (!account?.connected || account.expired) {
      this.expanded.update(value => !value)
      return
    }
    const result = this.result()
    if (result && result.state !== 'error') {
      this.expanded.update(value => !value)
    } else {
      void this.check()
    }
  }

  protected async check(): Promise<void> {
    const current = this.generation
    this.loading.set(true)
    this.expanded.set(false)
    this.result.set(null)
    const result = await this.api.availability(this.seasonId(), this.eventId())
    if (current !== this.generation) return
    this.loading.set(false)
    if (result.state === 'expired') {
      this.connection.update(account => account ? { ...account, expired: true } : null)
      this.expanded.set(true)
      return
    }
    this.result.set(result)
    this.expanded.set(result.state !== 'free')
  }

  protected async connect(): Promise<void> {
    this.loading.set(true)
    this.result.set(null)
    if (!await this.api.connect(this.troupeId())) {
      this.loading.set(false)
      this.result.set({ state: 'error' })
    }
  }

  protected calendarLink(id?: string): string {
    return encodeURIComponent(id ?? '')
  }

  protected async changeFollow(item: CalendarFollow, follow: boolean): Promise<void> {
    const current = this.generation
    this.loading.set(true)
    this.result.set(null)
    const updated = await this.api.follow(item.troupeId, follow)
    if (current !== this.generation) return
    this.loading.set(false)
    if (!updated) {
      this.result.set({ state: 'error' })
      return
    }
    this.connection.update(account => account ? {
      ...account, follows: account.follows?.map(old => old.troupeId === item.troupeId ? updated : old),
    } : null)
  }

  protected async disconnect(): Promise<void> {
    this.loading.set(true)
    if (await this.api.disconnect()) {
      this.connection.set({ account: null, connected: false, expired: false })
      this.result.set(null)
    } else {
      this.result.set({ state: 'error' })
    }
    this.loading.set(false)
  }

  protected range(start: string, end: string): string {
    const format = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
    const date = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' })
    const from = new Date(start)
    const until = new Date(end)
    if (date.format(from) !== date.format(until)) {
      return date.format(from) + ' ' + format.format(from) + ' – ' + date.format(until) + ' ' + format.format(until)
    }
    return format.format(from) + ' – ' + format.format(until)
  }

  protected overlap(start: string, end: string): string {
    const minutes = Math.ceil((Date.parse(end) - Date.parse(start)) / 60000)
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    return [hours ? hours + ' h' : '', rest ? rest + ' min' : ''].filter(Boolean).join(' ')
  }
}
