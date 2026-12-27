import { Component, ElementRef, input, output, signal, ViewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'

export interface PersonalFilm {
  day: number
  bonus: boolean
  name: string
}

@Component({
  selector: 'app-advent-personal-film',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <section class="ph-no-capture ph-no-replay" aria-labelledby="personal-film-title">
      <header>
        <h1 #heading tabindex="-1" id="personal-film-title">
          {{ film().name }} · {{ film().day }} décembre{{ film().bonus ? ' · Bonus' : '' }}
        </h1>
        <button mat-button type="button" aria-label="Voir le quiz de ce lutin" (click)="closed.emit()">
          Voir le quiz <mat-icon iconPositionEnd aria-hidden="true">arrow_forward</mat-icon>
        </button>
      </header>
      <div class="screen">
        <video #player controls playsinline aria-label="Ton anecdote en images"
          [hidden]="!url() || state() === 'failed'"
          (playing)="state.set('playing')" (ended)="state.set('ended')" (error)="state.set('failed')">
        </video>
        @if (state() === 'loading') {
          <p role="status">Ton film se prépare…</p>
        } @else if (state() === 'failed') {
          <div>
            <p role="alert">Impossible de lire ton film.</p>
            <button mat-flat-button type="button" (click)="load()">Réessayer</button>
          </div>
        }
      </div>
      <footer>
        @if (state() === 'waiting' || state() === 'ended') {
          <button mat-stroked-button type="button" (click)="play()">
            <mat-icon aria-hidden="true">{{ state() === 'ended' ? 'replay' : 'play_arrow' }}</mat-icon>
            {{ state() === 'ended' ? 'Revoir' : 'Lire la vidéo' }}
          </button>
        }
        @if (state() === 'ended' && canShare()) {
          <button mat-flat-button type="button" (click)="share()" [disabled]="sharing()">
            <mat-icon aria-hidden="true">share</mat-icon> Partager la vidéo
          </button>
        }
        @if (url() && (state() === 'ended' || state() === 'failed')) {
          <a mat-stroked-button [href]="url()" [download]="fileName">
            <mat-icon aria-hidden="true">download</mat-icon> Télécharger
          </a>
        }
        @if (shareFailed()) {
          <p role="alert">Télécharge la vidéo pour la partager depuis ton téléphone.</p>
        }
      </footer>
    </section>
  `,
  styles: `
    :host { display: block; min-height: 0; overflow: auto; }
    section {
      display: grid;
      height: 100%;
      grid-template-rows: auto minmax(9rem, 1fr) auto;
      background: var(--advent-surface);
      color: var(--advent-text);
      font-family: var(--advent-body-font);
      text-align: center;
    }
    header, footer { display: flex; align-items: center; gap: .5rem; }
    header { justify-content: space-between; padding-inline: 1rem .5rem; }
    h1 { margin: .5rem 0; font: 600 1.25rem/1.2 var(--advent-heading-font); text-align: start; overflow-wrap: anywhere; }
    h1:focus-visible { outline: 2px solid var(--advent-focus); outline-offset: 3px; border-radius: .25rem; }
    header button { flex-shrink: 0; color: var(--advent-primary); }
    .screen { display: grid; grid-template-rows: minmax(0, 1fr); place-items: center; background: var(--advent-text); color: var(--advent-snow); min-height: 0; }
    video { width: 100%; height: 100%; min-height: 0; object-fit: contain; }
    footer { flex-wrap: wrap; justify-content: center; padding: .5rem .5rem max(.5rem, env(safe-area-inset-bottom)); }
    footer p { margin: 0; flex-basis: 100%; color: var(--advent-error); }
    a, button { min-width: 48px; min-height: 48px; }
    a:focus-visible, button:focus-visible { outline: 3px solid var(--advent-border); outline-offset: 2px; }
  `,
})
export class AdventPersonalFilm {
  readonly film = input.required<PersonalFilm>()
  readonly readVideo = input.required<(signal: AbortSignal) => Promise<Blob>>()
  readonly closed = output<void>()
  @ViewChild('player') private player!: ElementRef<HTMLVideoElement>
  @ViewChild('heading') private heading!: ElementRef<HTMLElement>
  readonly fileName = 'mon-lutin.mp4'
  readonly state = signal<'loading' | 'waiting' | 'playing' | 'ended' | 'failed'>('loading')
  readonly url = signal<string | null>(null)
  readonly canShare = signal(false)
  readonly sharing = signal(false)
  readonly shareFailed = signal(false)
  private readonly controller = new AbortController()
  private file?: File

  ngAfterViewInit(): void {
    this.heading.nativeElement.focus()
    void this.load()
  }

  ngOnDestroy(): void {
    this.controller.abort()
    this.releaseFile()
  }

  private releaseFile(): void {
    const url = this.url()
    if (url) URL.revokeObjectURL(url)
    this.url.set(null)
    this.file = undefined
  }

  async load(): Promise<void> {
    this.releaseFile()
    this.state.set('loading')
    this.shareFailed.set(false)
    try {
      const source = await this.readVideo()(this.controller.signal)
      if (this.controller.signal.aborted) return
      // Prepare the file ahead of the gesture, so share() can run synchronously on tap.
      this.file = new File([source], this.fileName, { type: 'video/mp4' })
      const url = URL.createObjectURL(this.file)
      this.url.set(url)
      this.player.nativeElement.src = url
      this.canShare.set(!!navigator.share && !!navigator.canShare?.({ files: [this.file] }))
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        this.state.set('waiting')
      } else {
        await this.play()
      }
    } catch {
      if (!this.controller.signal.aborted) this.state.set('failed')
    }
  }

  async play(): Promise<void> {
    const player = this.player.nativeElement
    this.shareFailed.set(false)
    if (this.state() === 'ended') player.currentTime = 0
    try {
      await player.play()
    } catch (error) {
      if (this.controller.signal.aborted) return
      this.state.set(error instanceof DOMException && error.name === 'NotAllowedError' ? 'waiting' : 'failed')
    }
  }

  async share(): Promise<void> {
    if (!this.file || this.sharing() || this.state() !== 'ended') return
    this.sharing.set(true)
    this.shareFailed.set(false)
    try {
      await navigator.share({ files: [this.file] })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) this.shareFailed.set(true)
    } finally {
      this.sharing.set(false)
    }
  }
}
