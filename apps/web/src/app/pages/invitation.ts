import { Component, inject, signal, OnInit } from '@angular/core'
import { ActivatedRoute, Router } from '@angular/router'
import { MatButtonModule } from '@angular/material/button'
import { MatCardModule } from '@angular/material/card'
import { AuthApiService } from '../core/auth/auth-api.service'

@Component({
  imports: [MatCardModule, MatButtonModule],
  template: `<mat-card appearance="outlined"><mat-card-content>
    <h1>{{ troupe() || 'Ton invitation HatCast' }}</h1>
    <p role="status">{{ message() }}</p>
    @if (troupe()) {
      <h2>Agenda public</h2>
      @for (event of events(); track $index) {
        <p><strong>{{ event.title }}</strong><br>{{ event.date }} · {{ event.location }}</p>
      } @empty { <p>{{ agendaMessage() }}</p> }
    }
    @if (switchAccount()) {
      <button mat-flat-button (click)="change()">Changer de compte</button>
    }
    @if (retry()) { <button mat-button (click)="ngOnInit()">Réessayer</button> }
  </mat-card-content></mat-card>`,
  styles: ['mat-card {max-width:28rem;margin:10vh auto;padding:1rem} button {min-height:48px}']
})
export class Invitation implements OnInit {
  private auth = inject(AuthApiService)
  private router = inject(Router)
  private id = inject(ActivatedRoute).snapshot.paramMap.get('id')
  message = signal('Ouverture en cours…')
  switchAccount = signal(false)
  retry = signal(false)
  troupe = signal('')
  events = signal<{title:string, date:string, location:string}[]>([])
  agendaMessage = signal('Chargement…')

  private async showAgenda(slug: string) {
    try {
      const res = await fetch('/v1/public/troupes/' + encodeURIComponent(slug) + '/agenda')
      if (!res.ok && res.status !== 404) throw Error()
      const events = res.ok ? (await res.json()).events : []
      this.events.set(events.map((e: {title:string, startsAt:string, location?:string}) => ({
        title: e.title, location: e.location || 'Lieu à préciser',
        date: new Date(e.startsAt).toLocaleString('fr-FR', {dateStyle:'long', timeStyle:'short', timeZone:'Europe/Paris'})
      })))
      this.agendaMessage.set('Aucun spectacle public à venir.')
    } catch {
      this.agendaMessage.set('Agenda momentanément indisponible.')
    }
  }

  private login() {
    return this.router.navigate(['/connexion'], {queryParams: {returnUrl: '/invitation/' + this.id}, replaceUrl:true})
  }

  async change() {
    if (await this.auth.logout()) await this.login()
    else this.message.set('Déconnexion impossible. Réessaie.')
  }

  async ngOnInit() {
    this.retry.set(false)
    try {
      const session = await this.auth.ensureHatcastSession()
      if (session.status === 401) return void await this.login()
      if (!session.ok) throw Error()
      const res = await fetch('/v1/invitations/' + encodeURIComponent(this.id ?? ''), {cache:'no-store'})
      if (res.status === 401) return void await this.login()
      if (res.status === 409 || res.status === 403) {
        this.message.set(res.status === 409 ?
          'Cette invitation est pour une autre adresse. Utilise celle qui a reçu le message ou contacte les orgas.' :
          'Reconnecte-toi pour vérifier ton adresse et ouvrir cette invitation.')
        this.switchAccount.set(true)
      } else if (res.ok) {
        const {path, troupeName, troupeSlug} = await res.json()
        if (troupeName && troupeSlug) {
          this.troupe.set(troupeName)
          this.message.set('Lecture seule. Pour indiquer tes disponibilités, demande aux orgas de t’ajouter à la saison.')
          return void await this.showAgenda(troupeSlug)
        }
        await this.router.navigateByUrl(path, {replaceUrl:true})
      } else if (res.status >= 500) throw Error()
      else this.message.set('Ce lien a expiré ou cet accès a été retiré. Contacte les orgas.')
    } catch {
      this.message.set('Impossible d’ouvrir l’invitation pour le moment.')
      this.retry.set(true)
    }
  }
}
