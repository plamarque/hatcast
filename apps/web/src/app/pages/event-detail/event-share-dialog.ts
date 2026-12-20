import { Component, OnDestroy, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { EventApiService, type PublicListing } from '../../core/events/event-api.service'

interface EventShareData {
  seasonId: string
  eventId: string
  troupeSlug: string
  troupeName: string
}

export function canShareShow(event: {
  archived: boolean
  publicListing?: PublicListing | null
}): boolean {
  return !event.archived && !!event.publicListing && Date.parse(event.publicListing.startsAt) > Date.now()
}

@Component({
  selector: 'app-event-share-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  template: `
    <h2 mat-dialog-title>Partager le spectacle</h2>
    <mat-dialog-content>
      @if (imageUrl(); as url) {
        <img [src]="url" alt="Carte à partager" />
      }
      @if (loading()) {
        <p role="status">Préparation de la carte…</p>
      }
      @if (message() && !loading()) {
        <div class="secondary-actions">
          <button mat-button (click)="copy()">
            <mat-icon aria-hidden="true">content_copy</mat-icon>Copier le message
          </button>
          @if (imageUrl(); as url) {
            <a mat-button [href]="url" download="spectacle.jpg">
              <mat-icon aria-hidden="true">download</mat-icon>Télécharger l’image
            </a>
          }
        </div>
        @if (imageUrl()) {
          <details>
            <summary>Voir le message</summary>
            <p class="message">{{ message() }}</p>
          </details>
        } @else {
          <p class="message">{{ message() }}</p>
        }
      }
      @if (feedback(); as text) {
        <p role="status">{{ text }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Fermer</button>
      @if (nativeShare && message() && !loading()) {
        <button mat-flat-button (click)="share()">
          <mat-icon aria-hidden="true">share</mat-icon>Partager…
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    img {
      display: block;
      width: auto;
      height: auto;
      max-width: 100%;
      max-height: min(36dvh, 18rem);
      margin-inline: auto;
      border-radius: .5rem;
    }
    .message { white-space: pre-wrap; overflow-wrap: anywhere; }
    .secondary-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      margin-block: .5rem;
    }
    details { font: var(--mat-sys-body-medium); }
    summary {
      display: list-item;
      align-content: center;
      min-height: 48px;
      cursor: pointer;
    }
    mat-dialog-actions {
      flex-shrink: 0;
      border-top: 1px solid var(--mat-sys-outline-variant);
      gap: .25rem;
    }
    .secondary-actions > *, mat-dialog-actions > * { min-height: 48px; }
  `,
})
export class EventShareDialog implements OnDestroy {
  private readonly data = inject<EventShareData>(MAT_DIALOG_DATA)
  private readonly events = inject(EventApiService)
  private file?: File
  private readonly request = new AbortController()

  protected readonly loading = signal(true)
  protected readonly feedback = signal('')
  protected readonly message = signal('')
  protected readonly imageUrl = signal('')
  protected readonly nativeShare = typeof navigator.share === 'function'

  constructor() {
    void this.prepare()
  }

  ngOnDestroy(): void {
    this.request.abort()
    if (this.imageUrl()) URL.revokeObjectURL(this.imageUrl())
  }

  protected async share(): Promise<void> {
    this.feedback.set('')
    const data: ShareData = { text: this.message() }
    const files = this.file ? [this.file] : []
    if (files.length && navigator.canShare?.({ ...data, files })) data.files = files
    try {
      await navigator.share(data)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        this.feedback.set('Le partage a échoué. Tu peux copier le message ou télécharger l’image.')
      }
    }
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.message())
      this.feedback.set('Message copié.')
    } catch {
      this.feedback.set('La copie automatique a échoué. Tu peux sélectionner le message pour le copier.')
    }
  }

  private async prepare(): Promise<void> {
    const { seasonId, eventId, troupeName, troupeSlug } = this.data
    const { signal } = this.request
    try {
      const result = await this.events.getEvent(seasonId, eventId)
      if (signal.aborted) return
      const event = result.data
      const listing = event?.publicListing
      if (!event || !listing || !canShareShow(event)) {
        this.feedback.set('Ce spectacle ne peut pas être partagé.')
        return
      }

      const path = '/v1/public/troupes/' + encodeURIComponent(troupeSlug) +
        '/agenda/' + encodeURIComponent(eventId) + '/thumbnail'
      const response = await fetch(path, { cache: 'no-store', signal })
      if ([401, 403, 404].includes(response.status)) {
        this.feedback.set('Ce spectacle ne peut pas être partagé.')
        return
      }

      const date = new Intl.DateTimeFormat('fr-FR', {
        dateStyle: 'full', timeStyle: 'short', timeZone: 'Europe/Paris',
      }).format(new Date(listing.startsAt))
      const lines = [listing.title, troupeName, date, listing.location]
      const bookingUrl = (event.eventNature ?? 'SHOW') === 'SHOW' && typeof event.bookingUrl === 'string'
        && /^https?:\/\//i.test(event.bookingUrl) ? event.bookingUrl : ''
      this.message.set([...lines, ...(bookingUrl ? ['Réserver ' + bookingUrl] : [])].join('\n'))

      if (!response.ok) throw new Error('Thumbnail unavailable')
      const file = await renderCard(await response.blob(), lines)
      if (signal.aborted) return
      this.file = file
      this.imageUrl.set(URL.createObjectURL(file))
    } catch {
      if (signal.aborted) return
      this.feedback.set(this.message()
        ? 'L’image est indisponible. Tu peux partager le message.'
        : 'La préparation de la carte a échoué.')
    } finally {
      if (!signal.aborted) this.loading.set(false)
    }
  }
}

async function renderCard(artwork: Blob, fields: string[]): Promise<File> {
  const image = await createImageBitmap(artwork)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    const artworkHeight = Math.round(Math.min(800, 900 * image.height / image.width))
    const artworkWidth = Math.round(artworkHeight * image.width / image.height)
    const groups = fields.map((field, index) => {
      const font = index === 0 ? 'bold 56px sans-serif' : '38px sans-serif'
      ctx.font = font
      return { font, lines: wrapText(ctx, field, 804), height: index === 0 ? 68 : 49 }
    })
    canvas.height = artworkHeight + 96 + groups.reduce((height, group) =>
      height + group.lines.length * group.height, 0)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, (canvas.width - artworkWidth) / 2, 0, artworkWidth, artworkHeight)
    ctx.fillStyle = '#202124'
    ctx.textBaseline = 'top'
    let y = artworkHeight + 48
    for (const group of groups) {
      ctx.font = group.font
      for (const line of group.lines) {
        ctx.fillText(line, 48, y)
        y += group.height
      }
    }
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    if (!blob) throw new Error('Image encoding failed')
    return new File([blob], 'spectacle.jpg', { type: blob.type })
  } finally {
    image.close()
  }
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const candidate = line ? line + ' ' + word : word
    if (line && ctx.measureText(candidate).width > width) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}
