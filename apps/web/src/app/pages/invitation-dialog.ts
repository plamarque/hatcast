import { Component, inject, signal, OnInit } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog'
import { MatButtonModule } from '@angular/material/button'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatSelectModule } from '@angular/material/select'
import { MatInputModule } from '@angular/material/input'
import { csrfHeaders } from '../core/http/hatcast-csrf'
import { TroupeApiService } from '../core/troupes/troupe-api.service'

interface Source { source: 'member'|'season'|'event', id:string, eventId?:string, added?:boolean }
interface Preview { name:string, email:string|null, choices:{key:string,label:string}[], editable:boolean, memberId:string, troupeId:string }

export function invite(dialog:MatDialog, data:Source) {
  return dialog.open(InvitationDialog, {data, width:'28rem', maxWidth:'94vw'})
}

@Component({
  imports:[MatDialogModule,MatButtonModule,MatFormFieldModule,MatSelectModule,MatInputModule],
  template:`
    <h2 mat-dialog-title>{{ data.added ? 'Ajout enregistré' : 'Envoyer une invitation' }}</h2>
    <mat-dialog-content>
      @if (result(); as done) {
        @if (done.path) {
          <p>Recette locale · Aucun e-mail envoyé</p>
          <div [innerHTML]="done.preview"></div>
          <a mat-flat-button [href]="done.path" target="_blank" rel="noopener">Ouvrir le lien de test</a>
        } @else { <p role="status">Invitation envoyée à {{ email() }}.</p> }
      } @else if (info(); as m) {
        <p>Inviter <strong>{{m.name}}</strong> par e-mail ?</p>
        @if (m.editable) {
          <mat-form-field appearance="outline">
            <mat-label>Adresse du carnet</mat-label>
            <input matInput type="email" [value]="email()" (input)="email.set($any($event.target).value)" [disabled]="busy()">
          </mat-form-field>
          @if (email() !== (m.email ?? '')) { <p>Enregistre l’adresse avant l’envoi.</p> }
        } @else { <p>{{m.email || 'Renseigne une adresse sur la fiche avant l’envoi.'}}</p> }
        @if (!m.choices.length) {
          <p>Ajoute cette personne à une saison ou à un spectacle pour lui donner accès.</p>
        } @else if (m.choices.length === 1) {
          <p>Destination · {{ m.choices[0].label }}</p>
        } @else {
          <mat-form-field appearance="outline"><mat-label>Destination</mat-label>
            <mat-select [value]="destination()" (selectionChange)="destination.set($event.value)" [disabled]="busy()">
            @for (c of m.choices; track c.key) { <mat-option [value]="c.key">{{c.label}}</mat-option> }
            </mat-select>
          </mat-form-field>
        }
      } @else if (busy()) { <p role="status">Chargement…</p> }
      @if (error()) { <p role="alert">{{error()}}</p> }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close [disabled]="busy()">{{result() ? 'Fermer' : 'Plus tard'}}</button>
      @if (!result()) {
        @if (info()?.editable && email() !== (info()?.email ?? '')) {
          <button mat-flat-button [disabled]="busy() || !email().trim()" (click)="save()">Enregistrer</button>
        } @else {
          <button mat-flat-button [disabled]="busy() || (!!info() && (!destination() || !email()))" (click)="request(info() ? 'send' : 'preview')">{{error() ? 'Réessayer' : 'Envoyer l’invitation'}}</button>
        }
      }
    </mat-dialog-actions>`,
  styles:['mat-form-field{width:100%} p{overflow-wrap:anywhere} button,a{min-height:48px} [role=alert]{color:var(--mat-sys-error)}']
})
export class InvitationDialog implements OnInit {
  data = inject<Source>(MAT_DIALOG_DATA)
  private api = inject(TroupeApiService)
  info = signal<Preview|null>(null)
  destination = signal('')
  email = signal('')
  busy = signal(false)
  error = signal('')
  result = signal<{path?:string,preview?:string}|null>(null)
  ngOnInit() { void this.request('preview') }
  async save() {
    const m = this.info()!
    this.busy.set(true)
    const r = await this.api.updateMember(m.troupeId,m.memberId,{email:this.email().trim()})
    this.busy.set(false)
    if (r.ok) await this.request('preview')
    else this.error.set('Adresse non enregistrée. Vérifie la fiche de la personne.')
  }
  async request(action:'preview'|'send') {
    if (this.busy()) return
    this.busy.set(true)
    this.error.set('')
    try {
      const {source,id,eventId} = this.data
      const res = await fetch('/v1/invitations/'+action, {method:'POST',
        headers:{'Content-Type':'application/json',...csrfHeaders()},
        body:JSON.stringify({source,id,eventId,destination:this.destination(),email:this.email()})})
      if (!res.ok) {
        if (res.status === 409 || res.status === 410) this.info.set(null)
        this.error.set(res.status === 403 ? 'Tu ne peux pas envoyer cette invitation.' :
          res.status === 409 || res.status === 410 ? 'La fiche ou l’accès a changé. Recharge les informations.' : 'Invitation indisponible. Réessaie dans un instant.')
        return
      }
      const value = await res.json()
      if (action === 'send') this.result.set(value)
      else {
        this.info.set(value)
        this.email.set(value.email ?? '')
        this.destination.set(value.choices.length === 1 ? value.choices[0].key : '')
      }
    } catch { this.error.set('Connexion impossible. Réessaie dans un instant.') }
    finally { this.busy.set(false) }
  }
}
