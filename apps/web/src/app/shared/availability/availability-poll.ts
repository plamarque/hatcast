import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatIconModule } from '@angular/material/icon'
import { MatInputModule } from '@angular/material/input'
import { MatSnackBar } from '@angular/material/snack-bar'

import type { CompositionPoolPreviewSegment } from '../../core/composition/composition-api.service'
import type { ActorScope } from '../../core/analytics/organizer-analytics'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'
import {
  AvailabilityApiService,
  type EventAvailabilitySummary,
  type SummaryParticipant,
  type SummaryRoleCandidate,
} from '../../core/availability/availability-api.service'
import {
  candidateRolesForEvent,
  mandatoryVolunteerCoverage,
  normalizeCandidateRoleKeys,
} from '../../core/availability/availability-role-rules'
import {
  effectiveMemberGender,
  type MemberGender,
} from '../../core/account/member-gender'
import {
  totalSlots,
  type RoleKey,
  type RoleSlots,
} from '../../core/events/event-types'
import { getRoleLabel, roleEmoji } from '../event-roles/event-roles'
import { ChanceBreakdownService } from '../composition/chance-breakdown.service'
import {
  AVAILABILITY_COMMENT_MAX_LENGTH,
  AvailabilityPersistService,
} from './availability-persist.service'
import { AvailabilityPollRow } from './availability-poll-row'
import {
  checkedRoleKeysFromSubject,
  computeVoteFromChecks,
  flatAvailableCount,
  flatUnavailableCount,
  isRoleChecked,
  isSubjectAvailableFlat,
  isSubjectUnavailable,
  patchSummaryOptimistic,
  roleGaugeFillPercent,
  toggleRoleCheck,
} from './availability-vote.utils'

export type AvailabilityPollSavedPayload = {
  status: 'available' | 'unavailable' | 'unknown'
  roleKeys: string[]
  comment: string | null
  scope: 'status' | 'details'
}

@Component({
  selector: 'app-availability-poll',
  imports: [
    AvailabilityPollRow,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  templateUrl: './availability-poll.html',
  styleUrl: './availability-poll.scss',
})
export class AvailabilityPoll {
  private readonly api = inject(AvailabilityApiService)
  private readonly persist = inject(AvailabilityPersistService)
  private readonly chanceBreakdown = inject(ChanceBreakdownService)
  private readonly analytics = inject(ProductAnalyticsService)
  private readonly snack = inject(MatSnackBar)

  readonly seasonId = input.required<string>()
  readonly eventId = input.required<string>()
  readonly troupeId = input.required<string>()
  readonly roleSlots = input.required<RoleSlots>()
  readonly roleCatalog = input<import('../../core/events/event-types').GroupRoleCatalog>()
  readonly rolePoll = input(false)
  readonly summary = input.required<EventAvailabilitySummary>()
  readonly subject = input.required<SummaryParticipant>()
  readonly readOnly = input(false)
  readonly proxyMode = input(false)
  readonly archived = input(false)
  readonly explainabilityEnabled = input(false)
  readonly currentUserId = input('')
  readonly availabilityOpenedAt = input<string | null>(null)
  readonly actorScope = input<ActorScope | undefined>(undefined)

  readonly summaryPatch = output<EventAvailabilitySummary>()
  readonly saved = output<AvailabilityPollSavedPayload>()

  protected readonly expandedRowKey = signal<string | null>(null)
  protected readonly savingRowKey = signal<string | null>(null)
  protected readonly loadingChances = signal(false)
  protected readonly commentText = signal('')
  protected readonly savedComment = signal('')
  protected readonly commentError = signal<string | null>(null)
  protected readonly savingComment = signal(false)
  protected readonly summaryIncludesChances = signal(false)

  private readonly initialStatus = signal<'available' | 'unavailable' | 'unknown'>('unknown')
  private chancesLoadGeneration = 0

  protected readonly hasRoles = computed(() => totalSlots(this.roleSlots()) > 0)

  protected readonly roleRows = computed(() => {
    const summary = this.summary()
    return summary.roles.filter((role) => role.requiredCount > 0)
  })

  protected readonly subjectGender = computed((): MemberGender =>
    effectiveMemberGender(this.subject().gender),
  )

  protected readonly busy = computed(() => this.savingRowKey() !== null || this.savingComment())
  protected readonly rolesDisabled = computed(() => this.readOnly() || this.archived() || this.busy())

  protected readonly commentDirty = computed(
    () => this.commentText().trim() !== this.savedComment().trim(),
  )

  protected readonly showCommentBlock = computed(() => {
    const subject = this.subject()
    return subject.status !== 'unknown' || !!this.commentText().trim()
  })

  protected readonly canEdit = computed(() => !this.readOnly() && !this.archived())

  constructor() {
    effect(() => {
      const subject = this.subject()
      this.commentText.set(subject.comment ?? '')
      this.savedComment.set(subject.comment ?? '')
      this.commentError.set(null)
      this.initialStatus.set(subject.status)
    })

    effect(() => {
      if (!this.explainabilityEnabled()) {
        return
      }
      const expanded = this.expandedRowKey()
      if (
        !expanded?.startsWith('role:') ||
        this.summaryIncludesChances() ||
        this.loadingChances()
      ) {
        return
      }
      void this.ensureChancesLoaded()
    })
  }

  protected unavailableCount(): number {
    return flatUnavailableCount(this.summary().participants)
  }

  protected unavailableFillPercent(): number {
    const total = this.summary().participants.length
    return roleGaugeFillPercent(this.unavailableCount(), total)
  }

  protected flatAvailableCountValue(): number {
    return flatAvailableCount(this.summary().participants)
  }

  protected flatAvailableFillPercent(): number {
    const total = this.summary().participants.length
    return roleGaugeFillPercent(this.flatAvailableCountValue(), total)
  }

  protected unavailableAvatars(): SummaryRoleCandidate[] {
    return this.summary()
      .participants.filter((p) => p.status === 'unavailable')
      .map((p) => ({
        participantId: p.participantId,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl ?? null,
        gender: p.gender,
      }))
  }

  protected flatAvailableAvatars(): SummaryRoleCandidate[] {
    return this.summary()
      .participants.filter((p) => p.status === 'available')
      .map((p) => ({
        participantId: p.participantId,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl ?? null,
        gender: p.gender,
      }))
  }

  protected roleLabel(roleKey: string): string {
    return getRoleLabel(roleKey as RoleKey, this.subjectGender(), false, this.roleCatalog())
  }

  protected roleEmojiFor(roleKey: string): string {
    return roleEmoji(roleKey as RoleKey, this.roleCatalog())
  }

  protected isUnavailableChecked(): boolean {
    return isSubjectUnavailable(this.subject())
  }

  protected isAvailableFlatChecked(): boolean {
    return isSubjectAvailableFlat(this.subject())
  }

  protected isRoleRowChecked(roleKey: string): boolean {
    return isRoleChecked(this.roleSlots(), this.subject(), roleKey as RoleKey)
  }

  protected roleFillPercent(roleKey: string): number {
    const role = this.summary().roles.find((r) => r.roleKey === roleKey)
    if (!role) return 0
    const denominator = this.rolePoll() ? (role.capacity ?? this.summary().participants.length) : role.requiredCount
    return roleGaugeFillPercent(role.candidates.filter((candidate) => candidate.isCandidate !== false).length, denominator)
  }

  protected roleCounterText(roleKey: string): string {
    const role = this.summary().roles.find((r) => r.roleKey === roleKey)
    if (!role) return '0/0'
    const count = role.candidates.filter((candidate) => candidate.isCandidate !== false).length
    if (this.rolePoll()) return role.capacity ? `${count}/${role.capacity}` : `${count}`
    return `${count}/${role.requiredCount}`
  }

  protected roleAvatars(roleKey: string): SummaryRoleCandidate[] {
    return this.summary().roles.find((r) => r.roleKey === roleKey)?.candidates ?? []
  }

  protected isRowExpanded(rowKey: string): boolean {
    return this.expandedRowKey() === rowKey
  }

  protected isRowSaving(rowKey: string): boolean {
    return this.savingRowKey() === rowKey
  }

  protected chanceSourceHint(): string | null {
    const source = this.summary().chanceSource
    if (source === 'estimated') {
      return 'Pourcentages au moment du tirage estimés.'
    }
    if (source === 'snapshot') {
      return 'Pourcentages capturés au moment du tirage.'
    }
    return null
  }

  protected poolSegments(roleKey: string): CompositionPoolPreviewSegment[] {
    return this.candidatesToPoolSegments(this.roleAvatars(roleKey))
  }

  protected roleHasChancePool(roleKey: string): boolean {
    return this.roleAvatars(roleKey).some((candidate) => candidate.chancePercent != null)
  }

  protected rolePoolShowChancePreview(roleKey: string): boolean {
    return this.explainabilityEnabled() && this.roleHasChancePool(roleKey)
  }

  protected rolePoolShowNeutral(roleKey: string): boolean {
    return !this.explainabilityEnabled() && this.roleAvatars(roleKey).length > 0
  }

  protected unavailablePoolShowNeutral(): boolean {
    // An unavailable response is not a draw candidate, so it never has chances to preview.
    return this.unavailableAvatars().length > 0
  }

  protected flatAvailablePoolShowNeutral(): boolean {
    // A flat availability vote has no role-specific chance pool, even when
    // chance explainability is enabled for the event.
    return this.flatAvailableAvatars().length > 0
  }

  protected unavailablePoolSegments(): CompositionPoolPreviewSegment[] {
    return this.candidatesToPoolSegments(this.unavailableAvatars())
  }

  protected flatAvailablePoolSegments(): CompositionPoolPreviewSegment[] {
    return this.candidatesToPoolSegments(this.flatAvailableAvatars())
  }

  protected poolInteractive(roleKey: string): boolean {
    return this.explainabilityEnabled() && this.roleAvatars(roleKey).some(
      (candidate) => candidate.publishedAssignment || candidate.chancePercent != null ||
        (this.summary().chanceSource === 'baseline' && candidate.isCandidate !== false),
    )
  }

  private candidatesToPoolSegments(
    candidates: SummaryRoleCandidate[],
  ): CompositionPoolPreviewSegment[] {
    return candidates
      .filter((candidate) => candidate.chancePercent != null)
      .map((candidate) => ({
        participantId: candidate.participantId,
        displayName: candidate.displayName,
        chancePercent: candidate.chancePercent!,
        weight: candidate.chancePercent!,
        avatarUrl: candidate.avatarUrl ?? null,
        gender: candidate.gender ?? this.participantGender(candidate.participantId),
      }))
  }

  protected async onUnavailableToggle(checked: boolean): Promise<void> {
    if (!this.canEdit() || this.busy()) return
    const currentRoles = checkedRoleKeysFromSubject(this.roleSlots(), this.subject())
    const vote = computeVoteFromChecks({
      hasRoles: this.hasRoles(),
      unavailableChecked: checked,
      availableChecked: false,
      checkedRoleKeys: checked ? [] : currentRoles,
    })
    await this.persistVote('unavailable', vote.status, vote.roleKeys)
  }

  protected async onAvailableFlatToggle(checked: boolean): Promise<void> {
    if (!this.canEdit() || this.busy()) return
    const vote = computeVoteFromChecks({
      hasRoles: false,
      unavailableChecked: false,
      availableChecked: checked,
      checkedRoleKeys: [],
    })
    await this.persistVote('available-flat', vote.status, vote.roleKeys)
  }

  protected async onRoleToggle(roleKey: string, checked: boolean): Promise<void> {
    if (!this.canEdit() || this.rolesDisabled()) return

    if (!this.rolePoll() && roleKey === 'volunteer' && !checked && this.subject().status === 'available') return
    const currentKeys = checkedRoleKeysFromSubject(this.roleSlots(), this.subject())
    const nextKeys = this.rolePoll()
      ? normalizeCandidateRoleKeys(this.roleSlots(), checked ? [...currentKeys, roleKey] : currentKeys.filter(key => key !== roleKey), false)
      : toggleRoleCheck(this.roleSlots(), currentKeys, roleKey as RoleKey, checked, true)

    const vote = computeVoteFromChecks({
      hasRoles: true,
      unavailableChecked: false,
      availableChecked: false,
      checkedRoleKeys: nextKeys,
    })
    await this.persistVote(`role:${roleKey}`, vote.status, vote.roleKeys)
  }

  protected async onPoolTrigger(rowKey: string): Promise<void> {
    const next = this.expandedRowKey() === rowKey ? null : rowKey
    const willLoadChances =
      next?.startsWith('role:') &&
      this.explainabilityEnabled() &&
      !this.summaryIncludesChances()
    if (willLoadChances) {
      this.loadingChances.set(true)
    }
    this.expandedRowKey.set(next)
    if (willLoadChances) {
      await this.ensureChancesLoaded()
    }
  }

  protected async onPoolSegmentTap(
    event: { participantId: string; chancePercent: number | null },
    roleKey: string,
  ): Promise<void> {
    const candidate = this.summary()
      .roles.find((role) => role.roleKey === roleKey)
      ?.candidates.find((row) => row.participantId === event.participantId)
    if (!candidate || (!candidate.publishedAssignment && candidate.chancePercent == null &&
      (this.summary().chanceSource !== 'baseline' || candidate.isCandidate === false))) {
      return
    }
    await this.chanceBreakdown.open({
      seasonId: this.seasonId(),
      eventId: this.eventId(),
      roleKey,
      participantId: event.participantId,
      viewerParticipantIds: this.viewerParticipantIds(),
      analyticsContext: {
        ...this.analytics.eventContext(this.eventId(), this.seasonId(), this.troupeId()),
        ...(this.actorScope() ? { actor_scope: this.actorScope() } : {}),
      },
      entryPoint: 'dispos_poll',
    })
  }

  protected onCommentInput(value: string): void {
    if (!this.canEdit() || this.busy()) return
    this.commentText.set(value)
    this.commentError.set(null)
  }

  protected async saveComment(): Promise<void> {
    if (!this.canEdit() || !this.commentDirty() || this.busy()) {
      return
    }
    if (this.commentText().length > AVAILABILITY_COMMENT_MAX_LENGTH) {
      this.commentError.set(
        `Le commentaire ne peut pas dépasser ${AVAILABILITY_COMMENT_MAX_LENGTH} caractères.`,
      )
      return
    }

    const subject = this.subject()
    const rawRoleKeys = checkedRoleKeysFromSubject(this.roleSlots(), subject)
    if (subject.status === 'available' && this.hasRoles() && rawRoleKeys.length === 0) {
      this.commentError.set(this.rolePoll() ? 'Indique au moins un choix avant de modifier cette disponibilité.' : 'Choisis au moins un rôle avant de modifier cette disponibilité.')
      return
    }
    const roleKeys = subject.status === 'available'
      ? normalizeCandidateRoleKeys(this.roleSlots(), rawRoleKeys, !this.rolePoll()) : []
    this.savingComment.set(true)
    let result
    try {
      result = await this.persist.saveCommentOnly({
        seasonId: this.seasonId(),
        eventId: this.eventId(),
        subjectParticipantId: subject.participantId,
        proxyMode: this.proxyMode(),
        status: subject.status,
        roleKeys,
        applyVolunteerRule: !this.rolePoll(),
        comment: this.commentText().trim() ? this.commentText().trim() : null,
      })
    } catch {
      this.commentError.set('Enregistrement impossible. Réessaie en conservant tes modifications.')
      return
    } finally {
      this.savingComment.set(false)
    }

    if (!result.ok || !result.data) {
      if (result.status === 400) {
        this.commentError.set(
          `Réponse invalide. Vérifie les ${this.rolePoll() ? 'choix' : 'rôles'} et le commentaire.`,
        )
      }
      return
    }

    const comment = result.data.comment ?? null
    this.savedComment.set(comment ?? '')
    this.commentText.set(comment ?? '')
    this.saved.emit({
      status: result.data.status,
      roleKeys: result.data.roleKeys,
      comment,
      scope: 'details',
    })
  }

  private async persistVote(
    rowKey: string,
    status: 'available' | 'unavailable' | 'unknown',
    roleKeys: RoleKey[],
  ): Promise<void> {
    if (!this.canEdit() || this.busy()) return
    // A summary fetched before this vote must never overwrite its newer state.
    const shouldRefreshChances = this.summaryIncludesChances() || this.loadingChances()
    this.chancesLoadGeneration++
    this.loadingChances.set(false)
    this.savingRowKey.set(rowKey)
    const subject = this.subject()
    const previousSummary = this.summary()
    const optimistic = patchSummaryOptimistic(
      previousSummary,
      subject.participantId,
      status,
      roleKeys,
    )
    this.summaryPatch.emit(optimistic)
    let result
    try {
      result = await this.persist.saveVote({
        seasonId: this.seasonId(),
        eventId: this.eventId(),
        troupeId: this.troupeId(),
        roleSlots: this.roleSlots(),
        subjectParticipantId: subject.participantId,
        proxyMode: this.proxyMode(),
        status,
        roleKeys,
        applyVolunteerRule: !this.rolePoll(),
        savedComment: this.savedComment(),
        initialStatus: this.initialStatus(),
        availabilityOpenedAt: this.availabilityOpenedAt(),
        actorScope: this.actorScope(),
      })

    } catch {
      this.summaryPatch.emit(previousSummary)
      this.snack.open('Enregistrement impossible.', 'OK', { duration: 5000 })
      return
    } finally {
      this.savingRowKey.set(null)
    }

    if (!result.ok || !result.data) {
      this.summaryPatch.emit(previousSummary)
      return
    }

    const savedRoleKeys = this.persist.normalizeSavedRoleKeys(this.roleSlots(), result.data.roleKeys)
    this.saved.emit({
      status: result.data.status,
      roleKeys: savedRoleKeys,
      comment: result.data.comment ?? null,
      scope: 'status',
    })
    if (shouldRefreshChances && this.explainabilityEnabled()) {
      await this.ensureChancesLoaded()
    }
  }

  protected volunteerLocked(roleKey: string): boolean {
    return !this.rolePoll() && roleKey === 'volunteer' && this.subject().status === 'available' && this.subject().roleKeys.includes('volunteer') && mandatoryVolunteerCoverage(this.roleSlots())
  }

  protected async clearResponse(): Promise<void> {
    if (!this.canEdit() || this.busy()) return
    await this.persistVote('clear', 'unknown', [])
  }

  private async ensureChancesLoaded(): Promise<void> {
    this.loadingChances.set(true)
    const generation = ++this.chancesLoadGeneration
    try {
      const result = await this.api.getEventAvailabilitySummary(
        this.seasonId(),
        this.eventId(),
        true,
      )
      if (generation !== this.chancesLoadGeneration) {
        return
      }
      if (!result.ok || !result.data) {
        this.snack.open('Impossible de charger les pourcentages.', 'OK', { duration: 6000 })
        return
      }
      this.summaryIncludesChances.set(true)
      this.summaryPatch.emit(result.data)
    } finally {
      if (generation === this.chancesLoadGeneration) {
        this.loadingChances.set(false)
      }
    }
  }

  private participantGender(participantId: string) {
    return this.summary().participants.find((row) => row.participantId === participantId)?.gender
  }

  private viewerParticipantIds(): string[] {
    const userId = this.currentUserId().trim()
    if (!userId) {
      return []
    }
    return this.summary()
      .participants.filter((participant) => participant.userId === userId)
      .map((participant) => participant.participantId)
  }

  protected roleChoiceKeys(): RoleKey[] {
    return candidateRolesForEvent(this.roleSlots())
  }
}
