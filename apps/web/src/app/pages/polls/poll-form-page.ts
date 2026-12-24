import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { MatButtonModule } from '@angular/material/button'
import { MatCheckboxModule } from '@angular/material/checkbox'
import { MatDialog } from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatIconModule } from '@angular/material/icon'
import { MatInputModule } from '@angular/material/input'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatRadioModule } from '@angular/material/radio'
import { MatSelectModule } from '@angular/material/select'
import { MatSnackBar } from '@angular/material/snack-bar'
import { ActivatedRoute, Router } from '@angular/router'
import { firstValueFrom, Subscription } from 'rxjs'

import { AuthApiService } from '../../core/auth/auth-api.service'
import { MemberInboxBadgeService } from '../../core/inbox/member-inbox-badge.service'
import { POLLS_DISABLED_MESSAGE, PollApiError, PollApiService, type PollDetail, type PollGroup } from '../../core/polls/poll-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { ContextBreadcrumb } from '../../shared/context-breadcrumb/context-breadcrumb'
import { ConfirmDialog, type ConfirmDialogData } from '../seasons-list/confirm-dialog'
import { pollReturnParams, pollReturnPath, pollReturnQuery } from './poll-page.utils'

type PollEditorMode = 'create' | 'edit' | 'reopen'

@Component({
  selector: 'app-poll-form-page',
  imports: [
    FormsModule, ContextBreadcrumb, MatButtonModule, MatCheckboxModule, MatFormFieldModule,
    MatIconModule, MatInputModule, MatProgressSpinnerModule, MatRadioModule, MatSelectModule,
  ],
  templateUrl: './poll-form-page.html',
  styleUrl: './poll-page.scss',
})
export class PollFormPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly api = inject(PollApiService)
  private readonly auth = inject(AuthApiService)
  private readonly context = inject(TroupeContextService)
  private readonly inbox = inject(MemberInboxBadgeService)
  private readonly dialog = inject(MatDialog)
  private readonly snack = inject(MatSnackBar)

  protected readonly scopedSlug = signal<string | null>(null)
  protected readonly mode = signal<PollEditorMode>('create')
  protected readonly managedPoll = signal<PollDetail | null>(null)
  private readonly pollId = signal<string | null>(null)
  private readonly choiceIds = signal<(string | null)[]>([null, null])
  private initialDraftSignature: string | null = null
  protected readonly targets = signal<PollGroup[]>([])
  protected readonly groupId = signal('')
  protected readonly group = computed(() => this.targets().find(group => group.id === this.groupId()))
  protected readonly loading = signal(true)
  protected readonly loadError = signal('')
  protected readonly error = signal('')
  protected readonly submitting = signal(false)
  protected readonly question = signal('')
  protected readonly choices = signal(['', ''])
  protected readonly multiple = signal(false)
  protected readonly hasDeadline = signal(false)
  protected readonly deadlineDate = signal('')
  protected readonly deadlineTime = signal('')
  private leaving = false
  private generation = 0
  private routeSub?: Subscription

  ngOnInit(): void {
    this.routeSub = this.route.paramMap.subscribe(params => {
      const slug = params.get('slug')
      const mode = (this.route.snapshot.data?.['pollEditorMode'] ?? 'create') as PollEditorMode
      const id = mode === 'create' ? null : params.get('pollId')
      if (slug !== this.scopedSlug() || mode !== this.mode() || id !== this.pollId()) {
        this.resetDraft()
        this.scopedSlug.set(slug)
        this.mode.set(mode)
        this.pollId.set(id)
      }
      void this.load()
    })
  }

  ngOnDestroy(): void {
    this.generation++
    this.routeSub?.unsubscribe()
  }

  private resetDraft(): void {
    this.leaving = false
    this.submitting.set(false)
    this.question.set('')
    this.choices.set(['', ''])
    this.choiceIds.set([null, null])
    this.managedPoll.set(null)
    this.initialDraftSignature = null
    this.multiple.set(false)
    this.hasDeadline.set(false)
    this.deadlineDate.set('')
    this.deadlineTime.set('')
    this.error.set('')
  }

  protected async load(): Promise<void> {
    const generation = ++this.generation
    const slug = this.scopedSlug()
    this.loading.set(true)
    this.loadError.set('')
    this.targets.set([])
    this.groupId.set('')
    try {
      const session = await this.auth.ensureHatcastSession()
      if (!session.ok) throw new Error('Ta session a expiré.')
      const targets = await this.api.listTargets()
      if (generation !== this.generation) return
      this.targets.set(targets)
      const scoped = slug ? targets.find(group => group.slug === slug) : undefined
      if (slug && !scoped) {
        await this.context.load(undefined, { force: true })
        const association = await this.context.resolveTroupeBySlug(slug)
        if (generation !== this.generation) return
        this.loadError.set(association?.slug === slug && association.pollsEnabled === false
          ? POLLS_DISABLED_MESSAGE
          : this.mode() === 'create' ? 'Tu ne peux pas créer de sondage dans cette association.' : 'Tu ne peux pas gérer les sondages de cette association.')
      } else if (targets.length === 0) {
        this.loadError.set('Tu ne peux créer de sondage dans aucune association.')
      } else {
        this.groupId.set(scoped?.id ?? (targets.length === 1 ? targets[0].id : ''))
        const id = this.pollId()
        if (this.mode() !== 'create') {
          if (!id || !scoped) throw new Error('Sondage introuvable.')
          const poll = await this.api.get(scoped.id, id)
          if (generation !== this.generation) return
          if (this.mode() === 'edit' ? !poll.canEdit : !poll.canReopen) {
            throw new Error('Cette action n’est pas disponible pour ce sondage.')
          }
          this.initializeManagement(poll)
        }
      }
    } catch (error) {
      if (generation === this.generation) {
        this.loadError.set(error instanceof Error ? error.message : 'Impossible de charger les associations.')
      }
    } finally {
      if (generation === this.generation) this.loading.set(false)
    }
  }

  private initializeManagement(poll: PollDetail): void {
    this.managedPoll.set(poll)
    this.question.set(poll.question)
    this.choices.set(poll.choices.map(choice => choice.label))
    this.choiceIds.set(poll.choices.map(choice => choice.id))
    this.multiple.set(poll.multiple)
    const deadline = poll.deadline && (this.mode() === 'edit' || Date.parse(poll.deadline) > Date.now()) ? new Date(poll.deadline) : null
    this.hasDeadline.set(deadline !== null)
    this.deadlineDate.set(deadline ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(deadline) : '')
    this.deadlineTime.set(deadline ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(deadline) : '')
    this.initialDraftSignature = this.draftSignature()
  }

  protected choiceVoteCount(index: number): number {
    const id = this.choiceIds()[index]
    return this.managedPoll()?.results?.choices.find(choice => choice.id === id)?.count ?? 0
  }

  protected canRemoveChoice(index: number): boolean {
    return this.choices().length > 2 && this.choiceVoteCount(index) === 0
  }

  protected updateChoice(index: number, value: string): void {
    this.choices.update(choices => choices.map((choice, current) => current === index ? value : choice))
  }

  protected addChoice(): void {
    if (this.choices().length < 30) {
      this.choices.update(choices => [...choices, ''])
      this.choiceIds.update(ids => [...ids, null])
    }
  }

  protected removeChoice(index: number): void {
    if (this.canRemoveChoice(index)) {
      this.choices.update(choices => choices.filter((_, current) => index !== current))
      this.choiceIds.update(ids => ids.filter((_, current) => index !== current))
    }
  }

  protected async publish(): Promise<void> {
    if (this.submitting() || this.loading()) return
    this.error.set('')
    const group = this.group()
    const routeSlug = this.route.snapshot.paramMap.get('slug')
    if (routeSlug !== this.scopedSlug() || (routeSlug && group?.slug !== routeSlug)) {
      this.error.set('Vérifie l’association cible avant de publier le sondage.')
      return
    }
    const question = this.question().trim()
    const choices = this.choices().map(choice => choice.trim())
    if (!group || !question || question.length > 500) {
      this.error.set('Choisis une association et indique une question de 500 caractères maximum.')
      return
    }
    if (choices.length < 2 || choices.length > 30 || choices.some(choice => !choice || choice.length > 255) ||
      new Set(choices.map(choice => choice.toLocaleLowerCase('fr-FR'))).size !== choices.length) {
      this.error.set('Renseigne de 2 à 30 choix distincts, de 255 caractères maximum chacun.')
      return
    }
    if (this.hasDeadline() && (!this.deadlineDate() || !this.deadlineTime())) {
      this.error.set('Renseigne la date et l’heure de l’échéance.')
      return
    }
    const generation = this.generation
    const query = this.route.snapshot.queryParamMap
    this.submitting.set(true)
    try {
      const mode = this.mode()
      const current = this.managedPoll()
      const deadline = {
        deadlineDate: this.hasDeadline() ? this.deadlineDate() : null,
        deadlineTime: this.hasDeadline() ? this.deadlineTime() : null,
      }
      let poll: PollDetail
      if (mode === 'create') {
        poll = await this.api.create(group.id, { question, choices, multiple: this.multiple(), ...deadline })
      } else {
        if (!current) throw new Error('Sondage introuvable.')
        poll = mode === 'edit'
          ? await this.api.update(group.id, current.id, {
            question, choices: choices.map((label, index) => ({ id: this.choiceIds()[index] ?? null, label })),
            ...deadline, revision: current.revision,
          })
          : await this.api.reopen(group.id, current.id, { ...deadline, revision: current.revision })
      }
      void this.inbox.refresh({ force: true, preserveBadgeOnError: true })
      if (generation !== this.generation || routeSlug !== this.route.snapshot.paramMap.get('slug')) return
      this.leaving = true
      this.snack.open(mode === 'edit' ? 'Sondage modifié.' : mode === 'reopen' ? 'Sondage réouvert.' : 'Sondage publié.', 'OK', { duration: 4000 })
      await this.router.navigate(['/troupes', poll.troupeSlug, 'sondages', poll.id], {
        queryParams: pollReturnQuery(query), replaceUrl: true,
      })
    } catch (error) {
      if (generation === this.generation) {
        if (error instanceof PollApiError && error.message === POLLS_DISABLED_MESSAGE) {
          this.loadError.set(error.message)
          this.managedPoll.set(null)
          void this.inbox.refresh({ force: true, preserveBadgeOnError: true })
        } else {
          this.error.set(error instanceof Error ? error.message : 'Impossible d’enregistrer le sondage. Réessaie.')
        }
      }
    } finally {
      if (generation === this.generation) this.submitting.set(false)
    }
  }

  protected goBack(): void {
    const origin = this.route.snapshot.queryParamMap
    const current = this.managedPoll()
    const slug = this.scopedSlug() ?? this.group()?.slug
    if (slug && this.loadError() === POLLS_DISABLED_MESSAGE) {
      this.leaving = true
      void this.router.navigate(['/troupes', slug], { replaceUrl: true })
      return
    }
    if (current) {
      void this.router.navigate(['/troupes', current.troupeSlug, 'sondages', current.id], {
        queryParams: pollReturnQuery(origin), replaceUrl: true,
      })
      return
    }
    void this.router.navigate(pollReturnPath(origin, this.scopedSlug() ?? this.group()?.slug ?? null), { queryParams: pollReturnParams(origin), replaceUrl: true })
  }

  private draftSignature(): string {
    return JSON.stringify([this.question(), this.choices(), this.choiceIds(), this.hasDeadline(), this.deadlineDate(), this.deadlineTime()])
  }

  private hasUnsavedChanges(): boolean {
    if (this.mode() !== 'create') return this.initialDraftSignature !== null && this.initialDraftSignature !== this.draftSignature()
    return !!this.question().trim() || this.choices().some(choice => !!choice.trim()) ||
      this.choices().length > 2 || this.multiple() || this.hasDeadline()
  }

  canLeaveEditor(): boolean | Promise<boolean> {
    if (this.leaving) return true
    if (this.submitting()) return false
    if (!this.hasUnsavedChanges()) return true
    return firstValueFrom(this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data: { title: 'Quitter le formulaire ?', message: 'Les modifications non enregistrées seront perdues.', confirmLabel: 'Quitter' },
      width: 'min(calc(100vw - 2rem), 28rem)',
    }).afterClosed()).then(answer => answer === true)
  }

  @HostListener('window:beforeunload', ['$event'])
  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (!this.leaving && (this.submitting() || this.hasUnsavedChanges())) event.preventDefault()
  }
}
