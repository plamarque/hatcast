import { prepareThumbnailUpload, THUMBNAIL_UPLOAD_HINT } from './prepare-thumbnail-upload'
import { Component, DestroyRef, inject, input, OnInit, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { csrfHeaders } from '../../core/http/hatcast-csrf'

type ThumbnailSource = 'event' | 'category' | 'format' | 'generic'

const SOURCE_LABEL: Record<ThumbnailSource, string> = {
  event: 'Image de ce spectacle',
  category: 'Image de la catégorie',
  format: 'Image standard du format',
  generic: 'Image générique',
}

export function eventPublicThumbnailPath(seasonId: string, eventId: string): string {
  return `/v1/seasons/${encodeURIComponent(seasonId)}/events/${encodeURIComponent(eventId)}/public-listing/thumbnail`
}

@Component({
  selector: 'app-public-thumbnail-panel',
  imports: [MatButtonModule],
  template: `
    <div class="thumbnail-panel">
      @if (imageUrl(); as url) {
        <img [src]="url" alt="Aperçu de la vignette du site" />
        <p>{{ sourceLabel() }}</p>
      } @else if (busy() && !source()) {
        <p role="status">Chargement de la vignette…</p>
      } @else if (kind() === 'category' && !error()) {
        <p>Cette catégorie utilise les images standard des spectacles.</p>
      }
      @if (error()) {
        <p role="alert" class="thumbnail-error">{{ error() }}</p>
      }
      @if (editable()) {
        <div class="thumbnail-actions">
          <input #filePicker hidden type="file" accept="image/jpeg,image/png" (change)="choose($event)" />
          <button type="button" mat-stroked-button [disabled]="busy()" (click)="filePicker.click()">
            Choisir une image
          </button>
          @if (source() === kind()) {
            <button type="button" mat-button [disabled]="busy()" (click)="change(null)">Retirer l’image</button>
          }
        </div>
        <p>{{ uploadHint }}</p>
      }
    </div>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .thumbnail-panel { display: grid; gap: 0.5rem; }
    img { display: block; max-width: 100%; max-height: 9rem; border-radius: 0.5rem; object-fit: contain; }
    p { margin: 0; font: var(--mat-sys-body-medium); }
    .thumbnail-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .thumbnail-actions button { min-height: 48px; }
    .thumbnail-error { color: var(--mat-sys-error); }
  `,
})
export class PublicThumbnailPanel implements OnInit {
  protected readonly uploadHint = THUMBNAIL_UPLOAD_HINT
  private readonly destroyRef = inject(DestroyRef)
  readonly endpoint = input.required<string>()
  readonly kind = input<'event' | 'category'>('event')
  readonly editable = input(false)
  protected readonly busy = signal(true)
  protected readonly error = signal('')
  protected readonly imageUrl = signal<string | null>(null)
  protected readonly source = signal<ThumbnailSource | null>(null)

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.replaceImage(null))
    void this.load().finally(() => this.busy.set(false))
  }

  protected sourceLabel(): string {
    const source = this.source()
    return source ? SOURCE_LABEL[source] : ''
  }

  protected choose(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    void this.change(file)
  }

  protected async change(file: File | null): Promise<void> {
    this.error.set('')
    this.busy.set(true)
    try {
      const body = file ? new FormData() : undefined
      if (body && file) body.append('file', await prepareThumbnailUpload(file))
      const response = await fetch(this.endpoint(), {
        method: file ? 'POST' : 'DELETE',
        credentials: 'include',
        headers: csrfHeaders(),
        body,
      })
      if (!response.ok) {
        const problem = await response.json().catch(() => null) as { message?: string } | null
        this.error.set(problem?.message ?? 'Impossible de modifier la vignette.')
        return
      }
      await this.load()
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible de modifier la vignette.')
    } finally {
      this.busy.set(false)
    }
  }

  private async load(): Promise<void> {
    this.error.set('')
    try {
      const response = await fetch(this.endpoint() + '?size=small', { credentials: 'include', cache: 'no-store' })
      if (response.status === 404 && this.kind() === 'category') {
        this.source.set(null)
        this.replaceImage(null)
        return
      }
      if (!response.ok) throw new Error('Thumbnail unavailable')
      const source = response.headers.get('X-HatCast-Thumbnail-Source')
      const image = await response.blob()
      if (this.destroyRef.destroyed) return
      this.source.set(source && source in SOURCE_LABEL ? source as ThumbnailSource : null)
      this.replaceImage(URL.createObjectURL(image))
    } catch {
      this.error.set('Impossible de charger la vignette.')
    }
  }

  private replaceImage(url: string | null): void {
    const previous = this.imageUrl()
    if (previous) URL.revokeObjectURL(previous)
    this.imageUrl.set(url)
  }
}
