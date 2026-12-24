import { NgTemplateOutlet } from '@angular/common'
import { Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild, viewChildren } from '@angular/core'
import { firstValueFrom } from 'rxjs'
import { MatButtonModule } from '@angular/material/button'
import { MatChipsModule } from '@angular/material/chips'
import { MatDialog, MatDialogModule, type MatDialogRef } from '@angular/material/dialog'
import { MatDividerModule } from '@angular/material/divider'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar'
import { MatTooltip, MatTooltipModule } from '@angular/material/tooltip'

import { MePreferencesApiService } from '../../core/account/me-preferences-api.service'
import { effectiveMemberGender, type MemberGender } from '../../core/account/member-gender'
import {
  DrawPolicyApiService,
  type EffectiveDrawPolicy,
} from '../../core/draw/draw-policy-api.service'
import {
  declineBadgeLabel,
  participationDeclineConfirmLabel,
  participationDeclineConfirmMessage,
  participationDeclineConfirmTitle,
  participationDeclineSuccessToast,
  type ParticipationLiveStatus,
} from '../../core/participation/participation-withdrawal-copy'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'
import type { ActorScope } from '../../core/analytics/organizer-analytics'
import { computeRawCompositionLifecycle } from '../../core/composition/composition-lifecycle'
import {
  CompositionApiService,
  type CompositionDrawStep,
  type CompositionResponse,
  type CompositionReconciliationItem,
  type CompositionSlot,
  type SlotParticipationUpdateStatus,
} from '../../core/composition/composition-api.service'
import {
  CONSECUTIVE_SHOW_WARNING_SHORT_LABEL,
  formatConsecutiveShowWarningTooltip,
} from '../../core/composition/consecutive-show-warning'
import {
  formatMultiRoleOnEventWarningTooltip,
  MULTI_ROLE_ON_EVENT_WARNING_SHORT_LABEL,
} from '../../core/composition/multi-role-on-event-warning'
import {
  canValidateComposition,
  isEquipePrimaryAction,
  resolveEquipeToolbarLayout,
  type EquipeActionId,
} from '../../core/composition/composition-equipe-actions'
import { computeCompositionPlayerGenderParity } from '../../core/composition/composition-player-gender-parity'
import { canShowCompositionExplainability } from '../../core/composition/composition-explainability'
import { resolveCompositionEquipeStatus } from '../../core/composition/composition-equipe-status'
import { showCompositionDraftBanner } from '../../core/composition/composition-visibility'
import { EventApiService, type EventResponse } from '../../core/events/event-api.service'
import { isEventDraft } from '../../core/events/event-draft'
import {
  normalizeRoleSlots,
  groupRoleKeys,
  rolesWithSlots,
  type RoleKey,
} from '../../core/events/event-types'
import { getRoleLabel, roleEmoji } from '../../shared/event-roles/event-roles'
import { roleActionChipDisplayText } from '../../shared/event-roles/role-action-chip/role-action-chip-label'
import { RoleActionChip } from '../../shared/event-roles/role-action-chip/role-action-chip'
import { ChanceBreakdownService } from '../../shared/composition/chance-breakdown.service'
import { CompositionDrawAnimation } from '../../shared/composition/composition-draw-animation'
import { CompositionEquipeStatusHeader } from '../../shared/composition/composition-equipe-status-header'
import { CompositionPoolPreview } from '../../shared/composition/composition-pool-preview'
import {
  CompositionParticipationDialog,
  type CompositionParticipationDialogData,
  type CompositionParticipationDialogResult,
} from '../../shared/composition/composition-participation-dialog'
import {
  CompositionSlotPickerDialog,
  type CompositionSlotPickerDialogData,
  type CompositionSlotPickerDialogResult,
} from '../../shared/composition/composition-slot-picker-dialog'
import type {
  RoleAssignmentLine,
  ShareAnnounceIntent,
} from '../../core/messaging/share-announce-messages'
import {
  ShareAnnounceDialog,
  type ShareAnnounceDialogData,
} from '../../shared/share-announce/share-announce-dialog'
import { UserAvatarComponent } from '../../shared/user-avatar/user-avatar'
import { ConfirmDialog, type ConfirmDialogData } from '../seasons-list/confirm-dialog'
import { WorkshopAllocationScopeDialog } from './workshop-allocation-scope-dialog'
import { EventEquipeEmpty } from './event-equipe-empty'
import {
  EventTypeRolesDialog,
  type EventTypeRolesDialogData,
  type EventTypeRolesDialogResult,
} from './event-type-roles-dialog'

// PostgreSQL stores instants to microsecond precision; validation can return
// the original nanoseconds before the same instant is read back from storage.
function sameDatabaseInstant(left: string | null | undefined, right: string | null | undefined): boolean {
  if (left == null || right == null) return left == null && right == null
  if (left === right) return true
  const parse = (value: string): { second: number; nanos: number } | null => {
    const parts = /T\d{2}:\d{2}:\d{2}(?:\.(\d{1,9}))?(?:Z|[+-]\d{2}:\d{2})$/i.exec(value)
    const millis = Date.parse(value)
    if (!parts || !Number.isFinite(millis)) return null
    return { second: Math.floor(millis / 1000), nanos: Number((parts[1] ?? '').padEnd(9, '0')) }
  }
  const a = parse(left)
  const b = parse(right)
  if (!a || !b) return false
  return Math.abs((a.second - b.second) * 1_000_000_000 + a.nanos - b.nanos) < 1_000
}

interface SlotRow {
  roleKey: string
  slotIndex: number
  roleLabel: string
  roleEmoji: string
  slot: CompositionSlot | null
  outsideModel: boolean
}

@Component({
  selector: 'app-event-equipe-tab',
  imports: [
    NgTemplateOutlet,
    MatButtonModule,
    MatChipsModule,
    MatDialogModule,
    MatDividerModule,
    MatIconModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTooltipModule,
    EventEquipeEmpty,
    CompositionDrawAnimation,
    CompositionEquipeStatusHeader,
    CompositionPoolPreview,
    UserAvatarComponent,
    RoleActionChip,
  ],
  templateUrl: './event-equipe-tab.html',
  styleUrls: ['./event-equipe-tab.scss', '../../shared/composition/composition-equipe-status-header.scss'],
})
export class EventEquipeTab {
  protected readonly roleChipDisplayText = roleActionChipDisplayText
  protected readonly roleKeys = computed(() => groupRoleKeys(this.event().roleCatalog).filter(key => !this.event().roleCatalog?.[key]?.archived))
  protected roleLabel(key: RoleKey): string { return getRoleLabel(key, undefined, false, this.event().roleCatalog) }
  protected roleEmoji(key: RoleKey): string { return roleEmoji(key, this.event().roleCatalog) }

  private readonly destroyRef = inject(DestroyRef)
  private readonly compositionApi = inject(CompositionApiService)
  private readonly eventsApi = inject(EventApiService)
  private readonly drawPolicyApi = inject(DrawPolicyApiService)
  private readonly mePreferencesApi = inject(MePreferencesApiService)
  private readonly analytics = inject(ProductAnalyticsService)
  private readonly snack = inject(MatSnackBar)
  private readonly dialog = inject(MatDialog)
  private readonly chanceBreakdown = inject(ChanceBreakdownService)

  private readonly drawAnimation = viewChild(CompositionDrawAnimation)
  private readonly slotActions = viewChildren<ElementRef<HTMLButtonElement>>('slotAction')

  readonly seasonId = input.required<string>()
  readonly seasonSlug = input.required<string>()
  readonly troupeSlug = input.required<string>()
  readonly troupeId = input.required<string>()
  readonly actorScope = input<ActorScope | undefined>(undefined)
  readonly event = input.required<EventResponse>()
  readonly managerPermission = input(false, { alias: 'canManageComposition' })
  protected readonly selectionLabel = computed(() => !this.event().eventNature || this.event().eventNature === 'SHOW' ? 'composition' : 'sélection')
  protected readonly choiceLabel = computed(() => !this.event().eventNature || this.event().eventNature === 'SHOW' ? 'rôle' : 'choix')
  protected readonly workshopSelection = computed(() => !!(this.event().rolePoll || this.event().manualSelection))
  private readonly archivedWorkshop = computed(() => this.workshopSelection() && this.event().archived)
  protected readonly canManageComposition = computed(() => this.managerPermission() && !this.archivedWorkshop())
  readonly showConfirmPending = input(false)
  readonly showStatus = input(true)
  /** When true, parent owns GET /composition (PERF-03 — single fetch). */
  readonly compositionLoadManagedByParent = input(false)
  readonly parentComposition = input<CompositionResponse | null>(null)
  readonly parentCompositionLoaded = input(false)

  readonly compositionPublished = output<CompositionResponse>()
  readonly eventUpdated = output<EventResponse>()
  readonly compositionInteractionBlockedChange = output<boolean>()
  readonly statusChanged = output<ReturnType<typeof resolveCompositionEquipeStatus>>()

  protected readonly loading = signal(true)
  protected readonly loadError = signal(false)
  protected readonly validating = signal(false)
  protected readonly unlocking = signal(false)
  protected readonly drawing = signal(false)
  protected readonly assigning = signal(false)
  protected readonly restoringDeclineId = signal<string | null>(null)
  protected readonly updatingFormat = signal(false)
  protected readonly updatingParticipation = signal(false)
  protected readonly updatingStructure = signal(false)
  protected readonly provisionalSlotVisible = signal(false)
  protected readonly composition = signal<CompositionResponse | null>(null)
  protected readonly showConfirmOpened = signal(false)
  protected readonly declinesExpanded = signal(false)
  protected readonly drawSteps = signal<CompositionDrawStep[]>([])
  protected readonly drawStepIndex = signal(0)
  protected readonly animatingDraw = signal(false)
  private readonly pendingDrawComposition = signal<CompositionResponse | null>(null)
  private drawPrepareSnapshot: CompositionResponse | null = null

  protected readonly prefersReducedMotion = signal(false)
  protected readonly poolPreviewAnchorKey = signal<string | null>(null)
  protected readonly poolPreviewRoleKey = signal<string | null>(null)
  protected readonly poolPreviewSegments = signal<
    import('../../core/composition/composition-api.service').CompositionPoolPreviewSegment[]
  >([])
  protected readonly poolPreviewLoading = signal(false)
  protected readonly poolPreviewError = signal<string | null>(null)
  private poolPreviewGeneration = 0

  /** Effective draw policy for this event (organizer only, story 19.21). */
  protected readonly effectiveDrawPolicy = signal<EffectiveDrawPolicy | null>(null)
  protected readonly drawPolicyLoading = signal(false)
  protected readonly selectedFormulaId = signal<string | null>(null)

  protected readonly drawAllowed = computed(() => this.event().drawAllowed !== false)

  protected readonly drawFormulaSelectorVisible = computed(() => {
    if (!this.drawAllowed()) return false
    const policy = this.effectiveDrawPolicy()
    return (
      policy?.selectorVisible === true && (policy.allowedFormulas?.length ?? 0) >= 2
    )
  })

  protected readonly showEquipeOverflow = computed(
    () =>
      this.equipeToolbar().overflow.length > 0 || this.drawFormulaSelectorVisible(),
  )

  protected readonly allowedDrawFormulas = computed(
    () => this.effectiveDrawPolicy()?.allowedFormulas ?? [],
  )

  /** Formula id sent to draw / explainability APIs. */
  protected readonly activeDrawFormulaId = computed(
    () =>
      this.selectedFormulaId() ?? this.effectiveDrawPolicy()?.effectiveFormulaId ?? null,
  )

  protected readonly drawFormulaReady = computed(
    () =>
      !this.canManageComposition() ||
      (!this.drawPolicyLoading() &&
        !(
          this.effectiveDrawPolicy()?.requiresFormulaIdOnDraw === true &&
          !this.activeDrawFormulaId()
        )),
  )

  /** HTTP draw in flight — show preparing panel before step animation. */
  protected readonly showDrawPreparing = computed(() => this.drawing() && !this.animatingDraw())

  /** Blocks interactions (grid inert, actions disabled). Includes draw animation. */
  protected readonly compositionInteractionBlocked = computed(
    () =>
      this.drawing() ||
      this.assigning() ||
      this.validating() ||
      this.unlocking() ||
      this.updatingParticipation() ||
      this.updatingStructure() ||
      this.updatingFormat() ||
      this.restoringDeclineId() != null ||
      this.animatingDraw(),
  )

  /**
   * Full-tab overlay — not during draw: HTTP wait uses the draw button spinner;
   * step animation uses the roulette (see animatingDraw).
   */
  protected readonly showBusyOverlay = computed(
    () =>
      this.compositionInteractionBlocked() && !this.animatingDraw() && !this.drawing(),
  )

  protected readonly isCompositionLocked = computed(
    () => this.composition()?.validatedAt != null,
  )

  protected readonly showOrganizerPlaceholders = computed(
    () =>
      this.canManageComposition() &&
      !this.isCompositionLocked() &&
      !this.loading() &&
      !this.loadError(),
  )

  protected readonly showEmptyState = computed(() => {
    if (this.loading() || this.loadError() || this.animatingDraw() || this.drawing()) {
      return false
    }
    if (this.showOrganizerPlaceholders() || (this.workshopSelection() && this.canManageComposition())) {
      return false
    }
    return this.slotRows().length === 0
  })

  protected readonly hasAssignedSlot = computed(() =>
    (this.composition()?.slots ?? []).some((slot) => slot.participantId != null),
  )

  /** Organizer draft: wrap slots in the same visual language as event draft banner (story 3.21). */
  protected readonly showCompositionDraftZone = computed(() =>
    showCompositionDraftBanner(this.composition(), this.canManageComposition()),
  )

  protected readonly canValidate = computed(() =>
    canValidateComposition({
      canManageComposition: this.canManageComposition(),
      composition: this.composition(),
      compositionInteractionBlocked: this.compositionInteractionBlocked(),
    }),
  )

  protected readonly canUnlock = computed(
    () =>
      this.canManageComposition() &&
      this.isCompositionLocked() &&
      !this.compositionInteractionBlocked(),
  )

  protected readonly hasEmptyRequiredSlot = computed(() =>
    this.slotRows().some((row) => !row.slot?.participantId),
  )

  protected readonly canFillGapsManually = computed(
    () =>
      this.canManageComposition() &&
      this.isCompositionLocked() &&
      (this.hasEmptyRequiredSlot() || this.workshopRoles().some((role) => !role.full)) &&
      !this.compositionInteractionBlocked() &&
      !this.animatingDraw() &&
      !this.loading() &&
      !this.loadError() &&
      (!this.drawAllowed() || this.drawFormulaReady()),
  )

  protected readonly canFillGaps = computed(() => this.drawAllowed() && this.canFillGapsManually())

  protected readonly equipeStatus = computed(() => {
    const ev = this.event()
    const comp = this.composition()
    if (this.loading() || this.loadError() || this.animatingDraw() || this.drawing()) {
      return null
    }
    if (this.workshopSelection() && !this.event().manualSelection && !this.hasAssignedSlot()) return null
    if (this.showEmptyState() && !this.showOrganizerPlaceholders()) {
      return null
    }
    return resolveCompositionEquipeStatus({
      composition: comp,
      canManageComposition: this.canManageComposition(),
      roleSlots: normalizeRoleSlots(ev.roleSlots),
      manualSelection: this.workshopSelection(),
      suppressPublishCtaInGuideline: this.canValidate(),
      drawAllowed: this.drawAllowed(),
    })
  })

  protected readonly eventIsDraft = computed(() => {
    const ev = this.event()
    return !!ev && isEventDraft(ev)
  })


  protected readonly equipeActionFlags = computed(() => ({
    canValidate: this.canValidate(),
    canFillGaps: this.canFillGaps(),
    canAnnounceComposition: this.canAnnounceComposition(),
    canDraw: this.canDraw(),
    canAllocateWorkshop: this.canAllocateWorkshop(),
    canUnlock: this.canUnlock(),
    canShareDraw: this.canShareDraw(),
    hasAssignedSlot: this.hasAssignedSlot(),
  }))

  protected readonly equipeToolbar = computed(() =>
    resolveEquipeToolbarLayout(this.equipeActionFlags()),
  )

  protected readonly primaryAction = computed(() => this.equipeToolbar().primary)

  protected readonly canDraw = computed(
    () =>
      this.drawAllowed() && this.canManageComposition() &&
      !this.isCompositionLocked() &&
      !this.compositionInteractionBlocked() &&
      !this.animatingDraw() &&
      this.drawFormulaReady(),
  )

  protected readonly canShareDraw = computed(
    () =>
      this.canManageComposition() &&
      !this.isCompositionLocked() &&
      this.hasAssignedSlot() &&
      !this.compositionInteractionBlocked() &&
      !this.loading() &&
      !this.loadError(),
  )

  protected readonly canAnnounceComposition = computed(
    () =>
      this.canManageComposition() &&
      this.isCompositionLocked() &&
      this.hasAssignedSlot() &&
      !this.compositionInteractionBlocked() &&
      !this.loading() &&
      !this.loadError(),
  )

  protected readonly canEditSlots = computed(
    () =>
      this.canManageComposition() &&
      !this.isCompositionLocked() &&
      !this.compositionInteractionBlocked() &&
      !this.animatingDraw(),
  )

  protected readonly canAddSlot = computed(
    () => this.canEditSlots() && !this.provisionalSlotVisible(),
  )

  protected readonly showActionsToolbar = computed(
    () =>
      this.canShareDraw() ||
      this.canAnnounceComposition() ||
      this.canFillGaps() ||
      this.canDraw() ||
      this.canAllocateWorkshop() ||
      this.canValidate() ||
      this.canUnlock() ||
      this.drawFormulaSelectorVisible(),
  )

  /** Draw helper copy — not when publish lead already guides the forward action. */
  protected readonly showDrawActionHint = computed(
    () => this.canDraw() && !this.canValidate(),
  )

  protected readonly showFillActionHint = computed(() => this.canFillGaps())

  protected readonly viewerParticipantIds = computed(
    () => new Set(this.composition()?.viewerParticipantIds ?? []),
  )

  protected readonly declines = computed(() => this.composition()?.declines ?? [])

  protected readonly declineBadgeLabel = computed(() => {
    const count = this.declines().length
    if (count === 0) {
      return null
    }
    return declineBadgeLabel(count)
  })

  protected readonly currentDrawStep = computed(() => {
    const steps = this.drawSteps()
    const index = this.drawStepIndex()
    return steps[index] ?? null
  })

  protected readonly playerGenderParity = computed(() =>
    computeCompositionPlayerGenderParity(this.composition()?.slots ?? []),
  )

  protected readonly visiblePlayerGenderParity = computed(() => {
    if (
      !this.canManageComposition() ||
      this.loading() ||
      this.loadError() ||
      this.animatingDraw() ||
      this.drawing() ||
      this.showEmptyState()
    ) {
      return null
    }
    return this.playerGenderParity()
  })

  protected readonly workshopRoles = computed(() => {
    const event = this.event()
    if (!this.workshopSelection()) return []
    const keys: RoleKey[] = event.simpleTeamCapacity != null ? ['role_simple_team'] : rolesWithSlots(normalizeRoleSlots(event.roleSlots))
    return keys.map((roleKey) => {
      const roleLabel = event.simpleTeamCapacity != null ? 'Places' : this.roleLabel(roleKey)
      const roleEmoji = this.roleEmoji(roleKey)
      const assigned = (this.composition()?.slots ?? [])
        .filter((slot) => slot.roleKey === roleKey && slot.participantId)
        .sort((a, b) => a.slotIndex - b.slotIndex)
      const indices = new Set(assigned.map((slot) => slot.slotIndex))
      let slotIndex = 0
      while (indices.has(slotIndex)) slotIndex++
      const capacity = event.simpleTeamCapacity ?? event.roleCapacities?.[roleKey]
      const base = { roleKey, roleLabel, roleEmoji, outsideModel: false }
      const rows: SlotRow[] = assigned.map((slot) => ({ ...base, slotIndex: slot.slotIndex, slot }))
      if (capacity != null && this.canManageComposition()) {
        // Keep assigned indices stable if capacity decreases. Expose only remaining places.
        let remaining = Math.max(0, capacity - assigned.length)
        for (let index = 0; index < capacity && remaining > 0; index++) {
          if (!indices.has(index)) {
            rows.push({ ...base, slotIndex: index, slot: null })
            remaining--
          }
        }
        rows.sort((a, b) => a.slotIndex - b.slotIndex)
      }
      return {
        ...base,
        count: assigned.length,
        capacity,
        full: capacity != null && assigned.length >= capacity,
        next: { ...base, slotIndex, slot: null },
        rows,
      }
    })
  })

  // Coach is an independent role in the standard catalog. Any other ambiguity is
  // resolved explicitly by the organizer; never infer alternatives from the labels.
  protected readonly workshopAllocationRoles = computed(() =>
    this.workshopRoles().filter(role => role.roleKey !== 'coach'),
  )

  protected readonly canAllocateWorkshop = computed(() =>
    !!this.event().rolePoll && this.workshopAllocationRoles().length >= 2 &&
    this.canEditSlots() && !this.loading() && !this.loadError(),
  )

  protected readonly slotGroups = computed(() => {
    if (!this.workshopSelection()) return [{ key: 'composition', role: null, rows: this.slotRows() }]
    return this.workshopRoles()
      .filter(role => this.canManageComposition() || role.rows.length > 0)
      .map(role => ({ key: role.roleKey, role, rows: role.rows }))
  })

  protected readonly slotRows = computed((): SlotRow[] => {
    const ev = this.event()
    const comp = this.composition()
    if (this.workshopSelection()) return this.workshopRoles().flatMap((role) => role.rows)
    const roleSlots = normalizeRoleSlots(ev.roleSlots)
    const reconciliationItems = this.canManageComposition() ? (comp?.reconciliationItems ?? []) : []
    const hasRequiredSlots = Object.values(roleSlots).some((n) => n > 0)
    if (!hasRequiredSlots && reconciliationItems.length === 0) {
      return []
    }

    const showPlaceholders = this.showOrganizerPlaceholders()
    if (!comp && !showPlaceholders) {
      return []
    }
    if (comp && comp.slots.length === 0 && !showPlaceholders && !this.isCompositionLocked()) {
      return []
    }

    const slotsByKey = new Map<string, CompositionSlot>()
    for (const slot of comp?.slots ?? []) {
      slotsByKey.set(`${slot.roleKey}:${slot.slotIndex}`, slot)
    }

    const reconciliationByRole = new Map<string, CompositionReconciliationItem[]>()
    for (const item of reconciliationItems) {
      const items = reconciliationByRole.get(item.roleKey) ?? []
      items.push(item)
      reconciliationByRole.set(item.roleKey, items)
    }
    const requiredRoleKeys: string[] = rolesWithSlots(roleSlots)
    const rows: SlotRow[] = []
    for (const roleKey of [
      ...requiredRoleKeys,
      ...[...reconciliationByRole.keys()].filter((roleKey) => !requiredRoleKeys.includes(roleKey)),
    ]) {
      const count = roleSlots[roleKey] ?? 0
      const label = getRoleLabel(roleKey as RoleKey, undefined, false, this.event().roleCatalog)
      const emoji = this.roleEmoji(roleKey as RoleKey)
      for (let index = 0; index < count; index++) {
        rows.push({
          roleKey,
          slotIndex: index,
          roleLabel: label,
          roleEmoji: emoji,
          slot: slotsByKey.get(`${roleKey}:${index}`) ?? null,
          outsideModel: false,
        })
      }
      for (const item of (reconciliationByRole.get(roleKey) ?? []).sort((a, b) => a.slotIndex - b.slotIndex)) {
        rows.push({
          roleKey,
          slotIndex: item.slotIndex,
          roleLabel: label,
          roleEmoji: emoji,
          slot: {
            roleKey: item.roleKey,
            slotIndex: item.slotIndex,
            participantId: item.participantId,
            participantDisplayName: item.participantDisplayName,
            participationStatus: item.participationStatus,
          },
          outsideModel: true,
        })
      }
    }
    return rows
  })

  private loadRequestId = 0
  private drawPolicyRequestId = 0
  private loadedDrawPolicyKey: string | null = null
  private activeSlotPicker: {
    dialogRef: MatDialogRef<
      CompositionSlotPickerDialog,
      CompositionSlotPickerDialogResult | undefined
    >
    row: SlotRow
    seasonId: string
    eventId: string
  } | null = null

  constructor() {
    effect(() => this.statusChanged.emit(this.equipeStatus()))
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.prefersReducedMotion.set(
        window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      )
    }

    let previousEventId: string | null = null
    effect(() => {
      if (this.compositionLoadManagedByParent()) {
        const loaded = this.parentCompositionLoaded()
        const comp = this.parentComposition()
        if (loaded) {
          this.composition.set(comp)
          this.loading.set(false)
          this.loadError.set(comp == null)
        } else {
          this.loading.set(true)
          this.loadError.set(false)
        }
        return
      }
      const eventId = this.event().id
      const seasonId = this.seasonId()
      if (eventId !== previousEventId) {
        previousEventId = eventId
        void this.load(seasonId, eventId)
      }
    })

    effect(() => {
      const canManage = this.canManageComposition()
      const eventId = this.event().id
      const seasonId = this.seasonId()
      const policyKey = `${seasonId}:${eventId}`
      if (!canManage || !this.drawAllowed()) {
        this.poolPreviewGeneration += 1
        this.poolPreviewAnchorKey.set(null)
        this.poolPreviewRoleKey.set(null)
        this.poolPreviewSegments.set([])
        this.poolPreviewError.set(null)
        this.poolPreviewLoading.set(false)
        this.drawPolicyRequestId += 1
        this.loadedDrawPolicyKey = null
        this.effectiveDrawPolicy.set(null)
        this.selectedFormulaId.set(null)
        this.drawPolicyLoading.set(false)
        return
      }
      if (this.loadedDrawPolicyKey !== policyKey) {
        this.selectedFormulaId.set(null)
        this.effectiveDrawPolicy.set(null)
      }
      void this.loadEffectiveDrawPolicy(seasonId, eventId, policyKey)
    })

    effect(() => {
      this.compositionInteractionBlockedChange.emit(this.compositionInteractionBlocked())
    })

    effect(() => {
      const step = this.currentDrawStep()
      const anim = this.drawAnimation()
      if (!step || !anim || !this.animatingDraw()) {
        return
      }
      queueMicrotask(() => anim.play())
    })

    effect(() => {
      if (
        !this.showConfirmPending() ||
        this.showConfirmOpened() ||
        this.loading() ||
        this.loadError() ||
        !this.isCompositionLocked()
      ) {
        return
      }
      const row = this.findOwnAssignedParticipationRow()
      if (!row) {
        return
      }
      this.showConfirmOpened.set(true)
      queueMicrotask(() => void this.openParticipationModal(row, { mode: 'self' }))
    })
  }

  protected openFormatDialog(): void {
    if (!this.canManageComposition() || this.compositionInteractionBlocked()) {
      return
    }
    const ev = this.event()
    const ref = this.dialog.open<
      EventTypeRolesDialog,
      EventTypeRolesDialogData,
      EventTypeRolesDialogResult
    >(EventTypeRolesDialog, {
      data: {
        seasonId: this.seasonId(),
        eventId: ev.id,
        templateType: ev.templateType,
        roleSlots: ev.roleSlots,
        roleCatalog: ev.roleCatalog,
        eventTypeCatalog: ev.eventTypeCatalog,
      },
      width: 'min(100vw - 2rem, 32rem)',
    })
    ref.afterClosed().subscribe((result) => {
      if (!result) {
        return
      }
      void this.persistFormat(result)
    })
  }

  private async persistFormat(result: Exclude<EventTypeRolesDialogResult, undefined>): Promise<void> {
    if (this.updatingFormat()) {
      return
    }
    const seasonId = this.seasonId()
    const eventId = this.event().id
    this.updatingFormat.set(true)
    try {
      const apiResult = await this.eventsApi.updateEvent(seasonId, eventId, {
        templateType: result.templateType,
        eventTypeCatalogAware: true,
        ...(result.roleSlots ? { roleSlots: normalizeRoleSlots(result.roleSlots) } : {}),
      })
      if (this.event().id !== eventId) {
        return
      }
      if (!apiResult.ok || !apiResult.data) {
        this.snack.open(apiResult.errorMessage ?? 'Enregistrement impossible.', 'OK', {
          duration: 6000,
        })
        return
      }
      this.eventUpdated.emit(apiResult.data)
      this.analytics.captureCompositionMutation(this.analyticsContext(), {
        action: 'slot',
        outcome: 'succeeded',
      })
      this.snack.open('Type et besoins enregistrés.', 'OK', { duration: 4000 })
    } finally {
      this.updatingFormat.set(false)
    }
  }

  protected readonly hasViewerParticipantIdentity = computed(
    () => this.viewerParticipantIds().size > 0,
  )

  /** Own-slot confirmation when locked — organizers use self-service copy on own slot. */
  protected canTapParticipationSlot(row: SlotRow): boolean {
    if (this.archivedWorkshop() || this.compositionInteractionBlocked()) {
      return false
    }
    if (this.loading() || this.loadError()) {
      return false
    }
    const participantId = row.slot?.participantId
    if (!participantId) {
      return false
    }
    if (!this.viewerParticipantIds().has(participantId)) {
      return false
    }
    if (this.isCompositionLocked()) {
      return true
    }
    return this.canManageComposition()
  }

  /** Organizer proxy on any filled slot (foreign slots; own slot uses self-service above). */
  protected canTapProxyParticipationSlot(row: SlotRow): boolean {
    if (this.compositionInteractionBlocked()) {
      return false
    }
    if (!this.canManageComposition() || this.loading() || this.loadError()) {
      return false
    }
    return !row.outsideModel && row.slot?.participantId != null
  }

  protected canTapGapSlot(row: SlotRow): boolean {
    return this.canFillGapsManually() && !row.slot?.participantId
  }

  protected hasEmptySlotForRole(roleKey: string): boolean {
    if (this.workshopSelection()) {
      return this.workshopRoles().some((role) => role.roleKey === roleKey && !role.full)
    }
    return this.slotRows().some(
      (row) => row.roleKey === roleKey && !row.slot?.participantId,
    )
  }

  protected isParticipationSlotTappable(row: SlotRow): boolean {
    return this.canTapParticipationSlot(row) || this.canTapProxyParticipationSlot(row)
  }

  protected isForeignParticipationSlot(row: SlotRow): boolean {
    return (
      !this.archivedWorkshop() &&
      this.isCompositionLocked() &&
      row.slot?.participantId != null &&
      this.hasViewerParticipantIdentity() &&
      !this.canTapParticipationSlot(row) &&
      !this.canTapProxyParticipationSlot(row)
    )
  }

  protected isSlotRowTappable(row: SlotRow): boolean {
    return (
      ((!this.workshopSelection() || !row.slot?.participantId) && !row.outsideModel && this.canEditSlots()) ||
      this.canTapGapSlot(row) ||
      this.isParticipationSlotTappable(row) ||
      this.isForeignParticipationSlot(row)
    )
  }

  protected isSlotRowHitDisabled(row: SlotRow): boolean {
    return this.isParticipationSlotTappable(row) && this.updatingParticipation()
  }

  protected workshopStatusLabel(row: SlotRow): string {
    if (!this.workshopSelection() || !this.isCompositionLocked() || !row.slot?.participantId) return ''
    return row.slot?.participationStatus === 'confirmed' ? 'Confirmé' : 'À confirmer'
  }

  protected slotRowAriaLabel(row: SlotRow): string {
    const label = roleActionChipDisplayText(row.roleKey, {
      gender: row.slot?.participantGender,
      hasAssignee: !!row.slot?.participantId,
      catalog: this.event().roleCatalog,
    })
    const role = [label, this.workshopStatusLabel(row)].filter(Boolean).join(', ')
    const name = row.slot?.participantDisplayName
    if (this.isParticipationSlotTappable(row)) {
      return name ? `Participation de ${name}, ${role}` : role
    }
    if (((!this.workshopSelection() || !row.slot?.participantId) && !row.outsideModel && this.canEditSlots()) || this.canTapGapSlot(row)) {
      return name ? `Modifier ${name}, ${role}` : `Assigner ${role}`
    }
    return name ? `${name}, ${role}` : role
  }

  protected readonly consecutiveShowWarningShortLabel = CONSECUTIVE_SHOW_WARNING_SHORT_LABEL

  protected consecutiveWarningTooltip(row: SlotRow): string | null {
    const warning = row.slot?.consecutiveShowWarning
    const name = row.slot?.participantDisplayName
    if (!warning || !name) {
      return null
    }
    return formatConsecutiveShowWarningTooltip(warning, name)
  }

  protected onConsecutiveWarningClick(event: MouseEvent, tooltip: MatTooltip): void {
    event.stopPropagation()
    tooltip.toggle()
  }

  protected readonly multiRoleOnEventWarningShortLabel =
    MULTI_ROLE_ON_EVENT_WARNING_SHORT_LABEL

  protected multiRoleWarningTooltip(row: SlotRow): string | null {
    const warning = row.slot?.multiRoleOnEventWarning
    const name = row.slot?.participantDisplayName
    if (!warning || !name) {
      return null
    }
    return formatMultiRoleOnEventWarningTooltip(
      warning,
      name,
      row.slot?.participantGender,
      this.event().roleCatalog,
    )
  }

  protected onSlotRowClick(row: SlotRow): void {
    if (this.isParticipationSlotTappable(row)) {
      if (this.canTapParticipationSlot(row)) {
        void this.openParticipationModal(row, { mode: 'self' })
        return
      }
      if (this.canTapProxyParticipationSlot(row)) {
        void this.openParticipationModal(row, { mode: 'proxy' })
        return
      }
    }
    if (((!this.workshopSelection() || !row.slot?.participantId) && !row.outsideModel && this.canEditSlots()) || this.canTapGapSlot(row)) {
      void this.openSlotPicker(row)
      return
    }
    if (this.isForeignParticipationSlot(row)) {
      this.onForeignParticipationSlotTap()
    }
  }

  protected onForeignParticipationSlotTap(): void {
    this.snack.open('Vous ne pouvez confirmer que votre propre participation.', 'OK', {
      duration: 4000,
    })
  }

  protected toggleDeclinesList(): void {
    this.declinesExpanded.update((open) => !open)
  }

  protected isEquipePrimary(actionId: EquipeActionId): boolean {
    return isEquipePrimaryAction(actionId, this.equipeToolbar().primary)
  }

  protected equipeActionInGrid(actionId: EquipeActionId): boolean {
    return this.equipeToolbar().grid.includes(actionId)
  }

  protected equipeActionInOverflow(actionId: EquipeActionId): boolean {
    return this.equipeToolbar().overflow.includes(actionId)
  }

  protected openShareDialog(intent: ShareAnnounceIntent): void {
    if (this.compositionInteractionBlocked()) {
      return
    }
    const ev = this.event()
    const roleLines = this.buildShareRoleLines()
    this.dialog.open<ShareAnnounceDialog, ShareAnnounceDialogData, void>(
      ShareAnnounceDialog,
      {
        data: {
          intent,
          seasonId: this.seasonId(),
          eventId: ev.id,
          troupeSlug: this.troupeSlug(),
          seasonSlug: this.seasonSlug(),
          eventSlug: ev.slug,
          eventTitle: ev.title,
          eventDateIso: ev.startsAt,
          roleLines,
          ...(this.drawAllowed() ? {} : { manualSelection: true }),
          availabilityOpenedAt: ev.availabilityOpenedAt ?? null,
          compositionValidatedAt:
            intent === 'composition' ? (this.composition()?.validatedAt ?? null) : null,
          troupeId: this.troupeId(),
          actorScope: this.actorScope(),
        },
        width: 'min(42rem, 96vw)',
        maxHeight: '92vh',
        autoFocus: 'first-titled-element',
      },
    )
  }

  private buildShareRoleLines(): RoleAssignmentLine[] {
    const byRole = new Map<string, string[]>()
    for (const row of this.slotRows()) {
      const name = row.slot?.participantDisplayName
      if (!name) continue
      const list = byRole.get(row.roleKey) ?? []
      list.push(name)
      byRole.set(row.roleKey, list)
    }
    const gendersByRole = new Map<string, (string | undefined)[]>()
    for (const row of this.slotRows()) {
      const name = row.slot?.participantDisplayName
      if (!name) continue
      const list = gendersByRole.get(row.roleKey) ?? []
      list.push(row.slot?.participantGender ?? undefined)
      gendersByRole.set(row.roleKey, list)
    }
    return [...byRole.entries()].map(([roleKey, displayNames]) => ({
      roleKey: roleKey as RoleKey,
      displayNames,
      participantGenders: gendersByRole.get(roleKey),
      roleDefinition: this.event().roleCatalog?.[roleKey],
    }))
  }

  protected readonly emptySlotPlaceholder = 'À pourvoir'

  private findOwnAssignedParticipationRow(): SlotRow | null {
    const viewerIds = this.viewerParticipantIds()
    for (const row of this.slotRows()) {
      const slot = row.slot
      if (slot?.participantId && viewerIds.has(slot.participantId)) {
        // A workshop link may cover several wishes, including one already accepted.
        if (this.workshopSelection() && slot.participationStatus !== 'pending') continue
        return row
      }
    }
    return null
  }

  private viewerGenderLoad: Promise<MemberGender | undefined> | null = null

  private loadViewerGender(): Promise<MemberGender | undefined> {
    if (!this.viewerGenderLoad) {
      this.viewerGenderLoad = this.mePreferencesApi.getPreferences().then((prefs) => {
        const gender = prefs.ok ? prefs.data?.gender : undefined
        return gender === 'male' || gender === 'female' ? gender : undefined
      })
    }
    return this.viewerGenderLoad
  }

  private async resolveParticipationRoleGender(
    mode: 'self' | 'proxy',
    slotGender: MemberGender | null | undefined,
  ): Promise<MemberGender | undefined> {
    if (mode === 'proxy') {
      return slotGender ?? undefined
    }
    const viewerGender = await this.loadViewerGender()
    if (viewerGender === 'male' || viewerGender === 'female') {
      return viewerGender
    }
    return slotGender ?? undefined
  }

  protected async openParticipationModal(
    row: SlotRow,
    options: { mode: 'self' | 'proxy' },
  ): Promise<void> {
    if (this.updatingParticipation()) {
      return
    }
    const slot = row.slot
    if (!slot?.participantId) {
      return
    }
    if (options.mode === 'self' && !this.canTapParticipationSlot(row)) {
      return
    }
    if (options.mode === 'proxy' && !this.canTapProxyParticipationSlot(row)) {
      return
    }
    const ev = this.event()
    const assigneeName = slot.participantDisplayName ?? 'ce participant'
    const roleGender = await this.resolveParticipationRoleGender(
      options.mode,
      slot.participantGender,
    )
    const dialogRef = this.dialog.open<
      CompositionParticipationDialog,
      CompositionParticipationDialogData,
      CompositionParticipationDialogResult | undefined
    >(CompositionParticipationDialog, {
      data: {
        eventTitle: ev.title,
        eventDate: ev.startsAt,
        roleKey: row.roleKey as RoleKey,
        roleCatalog: this.event().roleCatalog,
        roleGender,
        currentStatus: slot.participationStatus,
        mode: options.mode,
        assigneeDisplayName: options.mode === 'proxy' ? assigneeName : undefined,
      },
      autoFocus: 'first-heading',
    })

    const result = await firstValueFrom(dialogRef.afterClosed())
    if (!result) {
      return
    }
    if (result.status === 'declined') {
      const liveStatus: ParticipationLiveStatus =
        slot.participationStatus === 'confirmed' ? 'confirmed' : 'pending'
      const confirmed = await firstValueFrom(
        this.dialog
          .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
            data: {
              title: participationDeclineConfirmTitle(liveStatus),
              message: participationDeclineConfirmMessage(
                liveStatus,
                options.mode,
                options.mode === 'proxy' ? assigneeName : undefined,
              ),
              confirmLabel: participationDeclineConfirmLabel(liveStatus),
              destructive: true,
            },
          })
          .afterClosed(),
      )
      if (!confirmed) {
        return
      }
    }
    if (this.destroyRef.destroyed || this.event().id !== ev.id || this.archivedWorkshop()) return
    await this.submitParticipation(row, result.status, result.note, slot.participationStatus)
  }

  private async submitParticipation(
    row: SlotRow,
    status: SlotParticipationUpdateStatus,
    note?: string | null,
    statusBeforeDecline?: CompositionSlot['participationStatus'],
  ): Promise<void> {
    if (this.updatingParticipation()) {
      return
    }
    this.updatingParticipation.set(true)
    const seasonId = this.seasonId()
    const eventId = this.event().id
    const result = await this.compositionApi.updateSlotParticipation(
      seasonId,
      eventId,
      row.roleKey,
      row.slotIndex,
      status,
      note,
      ...(this.workshopSelection() && row.slot?.participantId ? [row.slot.participantId] : []),
    )
    if (result.status === 409) await this.refreshWorkshop(seasonId, eventId)
    this.updatingParticipation.set(false)
    if (this.event().id !== eventId) {
      return
    }
    if (!result.ok || !result.data) {
      this.snack.open(
        this.participationErrorMessage(result.status, result.errorMessage),
        'OK',
        { duration: 6000 },
      )
      return
    }
    this.applyCompositionUpdate(result.data)
    const message =
      status === 'confirmed'
        ? 'Participation confirmée.'
        : status === 'declined'
          ? participationDeclineSuccessToast(
              statusBeforeDecline === 'confirmed' ? 'confirmed' : 'pending',
            )
          : 'Participation remise en attente.'
    this.snack.open(message, 'OK', { duration: 4000 })
  }

  private participationErrorMessage(status: number, apiMessage?: string): string {
    if (apiMessage) {
      return apiMessage
    }
    switch (status) {
      case 403:
        return 'Vous ne pouvez pas modifier cette participation.'
      case 409:
        return 'Les confirmations ne sont pas encore ouvertes.'
      default:
        return 'Mise à jour impossible.'
    }
  }

  protected selectDrawFormula(formulaId: string): void {
    if (
      this.selectedFormulaId() === formulaId ||
      !this.allowedDrawFormulas().some((formula) => formula.id === formulaId)
    ) {
      return
    }
    this.selectedFormulaId.set(formulaId)
    const roleKey = this.poolPreviewRoleKey()
    if (roleKey && this.poolPreviewAnchorKey()) {
      void this.loadPoolPreview(roleKey)
    }
    void this.reloadActiveSlotPickerCandidates()
  }

  protected isSelectedDrawFormula(formulaId: string): boolean {
    return this.selectedFormulaId() === formulaId
  }

  protected async fillGaps(): Promise<void> {
    if (!this.canFillGaps()) {
      return
    }
    this.drawing.set(true)
    this.beginDrawPrepare({ preserveExistingSlots: true })
    const seasonId = this.seasonId()
    const eventId = this.event().id
    const result = await this.compositionApi.drawComposition(
      seasonId,
      eventId,
      'fillEmpty',
      this.activeDrawFormulaId(),
    )
    this.drawing.set(false)
    if (this.event().id !== eventId) {
      this.restoreDrawPrepareSnapshot()
      return
    }
    if (!result.ok || !result.data) {
      this.restoreDrawPrepareSnapshot()
      const message =
        result.status === 403
          ? 'Vous ne pouvez pas compléter cette composition.'
          : result.status === 409
            ? 'Aucun créneau à compléter ou composition verrouillée.'
            : 'Complétion impossible.'
      this.snack.open(message, 'OK', { duration: 6000 })
      return
    }

    this.analytics.captureCompositionMutation(this.analyticsContext(), { action: 'draw_execute', outcome: 'succeeded' })
    if (this.prefersReducedMotion() || result.data.steps.length === 0) {
      this.clearDrawPrepareSnapshot()
      this.applyCompositionUpdate(result.data.composition)
      this.snack.open('Créneaux complétés.', 'OK', { duration: 4000 })
      return
    }

    this.startDrawAnimation(result.data.composition, result.data.steps, { preserveExistingSlots: true })
  }

  protected async restoreDecline(declineId: string): Promise<void> {
    if (!this.canFillGapsManually() || this.restoringDeclineId() != null) {
      return
    }
    this.restoringDeclineId.set(declineId)
    const seasonId = this.seasonId()
    const eventId = this.event().id
    const result = await this.compositionApi.restoreDeclinedParticipant(
      seasonId,
      eventId,
      declineId,
      this.activeDrawFormulaId(),
    )
    if (result.status === 409) await this.refreshWorkshop(seasonId, eventId)
    this.restoringDeclineId.set(null)
    if (this.destroyRef.destroyed || this.event().id !== eventId) {
      return
    }
    if (!result.ok || !result.data) {
      this.snack.open(
        this.restoreErrorMessage(result.status, result.errorMessage),
        'OK',
        { duration: 6000 },
      )
      return
    }
    this.applyCompositionUpdate(result.data)
    this.analytics.captureCompositionMutation(this.analyticsContext(), { action: 'slot', outcome: 'succeeded', operation: 'restore_slot' })
    this.snack.open('Participant remis en composition.', 'OK', { duration: 4000 })
  }

  protected async draw(): Promise<void> {
    if (!this.canDraw()) {
      return
    }
    this.drawing.set(true)
    this.beginDrawPrepare({ preserveExistingSlots: false })
    const seasonId = this.seasonId()
    const eventId = this.event().id
    const result = await this.compositionApi.drawComposition(
      seasonId,
      eventId,
      'full',
      this.activeDrawFormulaId(),
    )
    this.drawing.set(false)
    if (this.event().id !== eventId) {
      this.restoreDrawPrepareSnapshot()
      return
    }
    if (!result.ok || !result.data) {
      this.restoreDrawPrepareSnapshot()
      const message =
        result.status === 403
          ? 'Vous ne pouvez pas lancer le tirage au sort.'
          : result.status === 409
            ? 'La composition est verrouillée.'
            : 'Tirage au sort impossible.'
      this.snack.open(message, 'OK', { duration: 6000 })
      return
    }

    this.analytics.captureCompositionMutation(this.analyticsContext(), { action: 'draw_execute', outcome: 'succeeded' })
    if (this.prefersReducedMotion() || result.data.steps.length === 0) {
      this.clearDrawPrepareSnapshot()
      this.applyCompositionUpdate(result.data.composition)
      return
    }

    this.startDrawAnimation(result.data.composition, result.data.steps)
  }

  protected onDrawStepFinished(): void {
    const step = this.currentDrawStep()
    if (step) {
      this.applyDrawStepToComposition(step)
    }

    const next = this.drawStepIndex() + 1
    if (next < this.drawSteps().length) {
      this.drawStepIndex.set(next)
      return
    }
    this.animatingDraw.set(false)
    this.drawSteps.set([])
    const composition = this.pendingDrawComposition()
    this.pendingDrawComposition.set(null)
    if (composition) {
      this.applyCompositionUpdate(composition)
    }
  }

  private beginDrawPrepare(options: { preserveExistingSlots?: boolean }): void {
    const current = this.composition()
    this.drawPrepareSnapshot = current ? { ...current, slots: [...current.slots] } : null
    const shell: CompositionResponse = current ?? {
      publishedAt: null,
      validatedAt: null,
      visibility: 'organizerDraft',
      slots: [],
    }
    const initialSlots = options.preserveExistingSlots ? [...shell.slots] : []
    this.composition.set({ ...shell, slots: initialSlots })
  }

  private restoreDrawPrepareSnapshot(): void {
    if (this.drawPrepareSnapshot) {
      this.composition.set(this.drawPrepareSnapshot)
    }
    this.drawPrepareSnapshot = null
  }

  private clearDrawPrepareSnapshot(): void {
    this.drawPrepareSnapshot = null
  }

  private startDrawAnimation(
    finalComposition: CompositionResponse,
    steps: CompositionDrawStep[],
    options: { preserveExistingSlots?: boolean } = {},
  ): void {
    this.clearDrawPrepareSnapshot()
    const initialSlots = options.preserveExistingSlots
      ? [...(this.composition()?.slots ?? [])]
      : []
    this.pendingDrawComposition.set(finalComposition)
    this.composition.set({ ...finalComposition, slots: initialSlots })
    this.drawSteps.set(steps)
    this.drawStepIndex.set(0)
    this.animatingDraw.set(true)
  }

  /** Reveal one slot in the grid when its draw step animation completes. */
  private applyDrawStepToComposition(step: CompositionDrawStep): void {
    const comp = this.composition()
    if (!comp) {
      return
    }
    const participantId = step.selectedParticipantId
    if (!participantId) {
      return
    }
    const selectedCandidate = step.candidates.find((c) => c.participantId === participantId)
    const pendingSlot = this.pendingDrawComposition()?.slots.find(
      (s) => s.roleKey === step.roleKey && s.slotIndex === step.slotIndex,
    )
    const displayName =
      selectedCandidate?.displayName ?? pendingSlot?.participantDisplayName ?? null
    const slots = [...comp.slots]
    const existingIndex = slots.findIndex(
      (s) => s.roleKey === step.roleKey && s.slotIndex === step.slotIndex,
    )
    const slot: CompositionSlot = {
      roleKey: step.roleKey,
      slotIndex: step.slotIndex,
      participantId,
      participantDisplayName: displayName,
      participantAvatarUrl: pendingSlot?.participantAvatarUrl ?? null,
      participantGender:
        pendingSlot?.participantGender ??
        (selectedCandidate?.gender != null
          ? effectiveMemberGender(selectedCandidate.gender)
          : null),
      participationStatus: 'pending',
      consecutiveShowWarning: pendingSlot?.consecutiveShowWarning ?? null,
      multiRoleOnEventWarning: pendingSlot?.multiRoleOnEventWarning ?? null,
    }
    if (existingIndex >= 0) {
      slots[existingIndex] = slot
    } else {
      slots.push(slot)
    }
    this.composition.set({ ...comp, slots })
  }

  protected canShowChanceBreakdown(): boolean {
    return this.drawAllowed() && canShowCompositionExplainability(this.canManageComposition(), this.composition())
  }

  protected canOpenRolePoolPreview(): boolean {
    return this.drawAllowed() && this.canManageComposition() && this.rolesWithCandidates().length > 0
  }

  protected rolesWithCandidates(): string[] {
    const slots = normalizeRoleSlots(this.event().roleSlots)
    return rolesWithSlots(slots)
  }

  protected rolePoolPreviewAnchorKey(row: SlotRow): string {
    return row.roleKey
  }

  protected isRolePoolPreviewOpen(row: SlotRow): boolean {
    return this.drawAllowed() && this.poolPreviewAnchorKey() === this.rolePoolPreviewAnchorKey(row)
  }

  protected rolePoolPreviewAriaLabel(row: SlotRow): string {
    const role = roleActionChipDisplayText(row.roleKey, {
      gender: row.slot?.participantGender,
      hasAssignee: !!row.slot?.participantId,
      catalog: this.event().roleCatalog,
    })
    return this.isRolePoolPreviewOpen(row)
      ? `Masquer le pool du tirage pour ${role}`
      : `Voir le pool du tirage pour ${role}`
  }

  protected async toggleRolePoolPreview(event: Event, row: SlotRow): Promise<void> {
    event.stopPropagation()
    if (!this.canOpenRolePoolPreview()) {
      return
    }
    const anchorKey = this.rolePoolPreviewAnchorKey(row)
    if (this.poolPreviewAnchorKey() === anchorKey) {
      this.poolPreviewAnchorKey.set(null)
      return
    }
    this.poolPreviewAnchorKey.set(anchorKey)
    this.poolPreviewRoleKey.set(row.roleKey)
    await this.loadPoolPreview(row.roleKey)
  }

  private async loadPoolPreview(roleKey: string): Promise<void> {
    const generation = ++this.poolPreviewGeneration
    this.poolPreviewLoading.set(true)
    this.poolPreviewError.set(null)
    try {
      const result = await this.compositionApi.getPoolPreview(
        this.seasonId(),
        this.event().id,
        roleKey,
        this.activeDrawFormulaId(),
      )
      if (generation !== this.poolPreviewGeneration) {
        return
      }
      if (result.ok && result.data) {
        this.poolPreviewSegments.set(result.data.segments)
        this.analytics.captureCompositionMutation(this.analyticsContext(), {
          action: 'draw_preview',
          outcome: 'succeeded',
        })
      } else {
        this.poolPreviewSegments.set([])
        this.poolPreviewError.set(
          result.errorMessage ?? 'Impossible de charger le pool pour ce rôle.',
        )
      }
    } finally {
      if (generation === this.poolPreviewGeneration) {
        this.poolPreviewLoading.set(false)
      }
    }
  }

  protected async onPoolPreviewSegmentTap(event: {
    participantId: string
    chancePercent: number
  }): Promise<void> {
    const roleKey = this.poolPreviewRoleKey()
    if (!roleKey || !this.canShowChanceBreakdown()) {
      return
    }
    await this.chanceBreakdown.open({
      seasonId: this.seasonId(),
      eventId: this.event().id,
      roleKey,
      participantId: event.participantId,
      formulaId: this.activeDrawFormulaId(),
      viewerParticipantIds: [...this.viewerParticipantIds()],
      analyticsContext: this.analyticsContext(),
      entryPoint: 'equipe_pool_preview',
    })
  }

  protected async onDrawSegmentTap(event: {
    participantId: string
    chancePercent: number
  }): Promise<void> {
    const step = this.currentDrawStep()
    if (!step || !this.canShowChanceBreakdown()) {
      return
    }
    await this.chanceBreakdown.open({
      seasonId: this.seasonId(),
      eventId: this.event().id,
      roleKey: step.roleKey,
      participantId: event.participantId,
      formulaId: this.activeDrawFormulaId(),
      viewerParticipantIds: [...this.viewerParticipantIds()],
      stepBanner: `Étape ${this.drawStepIndex() + 1}/${this.drawSteps().length} — ${getRoleLabel(step.roleKey as RoleKey, undefined, false, this.event().roleCatalog)}`,
      analyticsContext: this.analyticsContext(),
      entryPoint: 'equipe_draw_step',
    })
  }

  protected async openSlotChanceBreakdown(event: Event, row: SlotRow): Promise<void> {
    event.stopPropagation()
    const slot = row.slot
    if (!slot?.participantId || (!this.hasPublishedSelection() && slot.chancePercent == null) || !this.canShowChanceBreakdown()) {
      return
    }
    await this.chanceBreakdown.open({
      seasonId: this.seasonId(),
      eventId: this.event().id,
      roleKey: row.roleKey,
      participantId: slot.participantId,
      formulaId: this.activeDrawFormulaId(),
      viewerParticipantIds: [...this.viewerParticipantIds()],
      analyticsContext: this.analyticsContext(),
      entryPoint: 'equipe_slot_chance',
    })
  }

  protected hasPublishedSelection(): boolean {
    return !!(this.composition()?.publishedAt || this.composition()?.validatedAt)
  }

  protected showSlotTrailing(row: SlotRow): boolean {
    return (
      this.canShowChanceBreakdown() &&
      !!row.slot?.participantId &&
      (row.slot?.chancePercent != null || this.hasPublishedSelection())
    )
  }

  protected slotBreakdownAriaLabel(row: SlotRow): string | null {
    const slot = row.slot
    if (!slot?.participantDisplayName || slot.chancePercent == null) {
      return null
    }
    return `Voir le détail de la cote : ${slot.participantDisplayName}, ${slot.chancePercent} pourcent`
  }

  protected async openSlotPicker(row: SlotRow): Promise<void> {
    if (this.workshopSelection() && row.slot?.participantId) return
    if (!this.canEditSlots() && !this.canTapGapSlot(row)) {
      return
    }
    const seasonId = this.seasonId()
    const eventId = this.event().id
    const dialogRef = this.dialog.open<
      CompositionSlotPickerDialog,
      CompositionSlotPickerDialogData,
      CompositionSlotPickerDialogResult | undefined
    >(CompositionSlotPickerDialog, {
      data: {
        roleCatalog: this.event().roleCatalog,
        roleLabel: getRoleLabel(
          row.roleKey as RoleKey,
          row.slot?.participantGender,
          false,
          this.event().roleCatalog,
        ),
        roleKey: row.roleKey,
        seasonId,
        eventId,
        explainabilityEnabled: this.canShowChanceBreakdown(),
        viewerParticipantIds: [...this.viewerParticipantIds()],
        analyticsContext: this.analyticsContext(),
        candidates: [],
        loading: true,
        error: null,
      },
      autoFocus: 'first-titled-element',
    })
    this.activeSlotPicker = { dialogRef, row, seasonId, eventId }
    const closed = firstValueFrom(dialogRef.afterClosed(), { defaultValue: undefined }).finally(() => {
      if (this.activeSlotPicker?.dialogRef === dialogRef) {
        this.activeSlotPicker = null
      }
    })

    const candidatesResult = await this.compositionApi.getCompositionCandidates(
      seasonId,
      eventId,
      row.roleKey,
      row.slotIndex,
      this.activeDrawFormulaId(),
    )
    if (this.activeSlotPicker?.dialogRef !== dialogRef || !dialogRef.componentInstance) return
    if (this.destroyRef.destroyed || this.event().id !== eventId || this.archivedWorkshop()) {
      dialogRef.close()
      return
    }

    const component = dialogRef.componentInstance
    if (!candidatesResult.ok || !candidatesResult.data) {
      component.updateState(
        [],
        false,
        this.candidatesErrorMessage(candidatesResult.status, candidatesResult.errorMessage),
      )
      return
    }

    component.updateState(candidatesResult.data.candidates, false, null)

    const pick = await closed
    if (!pick?.participantId || this.destroyRef.destroyed || this.event().id !== eventId || this.archivedWorkshop()) {
      return
    }

    await this.assignSlot(row, pick.participantId)
  }

  protected async clearSlot(row: SlotRow, event: Event): Promise<void> {
    event.stopPropagation()
    if (!this.canEditSlots() || !row.slot?.participantId) {
      return
    }
    await this.assignSlot(row, null)
  }

  protected showProvisionalSlot(): void {
    if (!this.canAddSlot()) {
      return
    }
    this.provisionalSlotVisible.set(true)
  }

  protected async chooseProvisionalRole(roleKey: RoleKey): Promise<void> {
    if (!this.provisionalSlotVisible() || !this.canEditSlots()) {
      return
    }
    const seasonId = this.seasonId()
    const eventId = this.event().id
    const roleSlots = normalizeRoleSlots(this.event().roleSlots)
    const targetSlotKey = `${roleKey}:${roleSlots[roleKey] ?? 0}`
    roleSlots[roleKey] = (roleSlots[roleKey] ?? 0) + 1
    this.updatingStructure.set(true)
    try {
      const result = await this.eventsApi.updateEvent(seasonId, eventId, { roleSlots })
      if (this.event().id !== eventId) {
        return
      }
      if (!result.ok || !result.data) {
        this.snack.open(result.errorMessage ?? 'Ajout du rôle impossible.', 'OK', { duration: 6000 })
        return
      }
      this.provisionalSlotVisible.set(false)
      this.eventUpdated.emit(result.data)
      this.analytics.captureCompositionMutation(this.analyticsContext(), {
        action: 'slot',
        outcome: 'succeeded',
      })
      this.focusNewSlot(targetSlotKey)
      this.snack.open('Rôle ajouté.', 'OK', { duration: 4000 })
    } finally {
      this.updatingStructure.set(false)
    }
  }

  protected async deleteSlot(row: SlotRow, event: Event): Promise<void> {
    event.stopPropagation()
    if (!this.canEditSlots()) {
      return
    }
    const name = row.slot?.participantDisplayName
    const message = row.outsideModel
      ? `Tu vas supprimer définitivement ${name ?? 'cette affectation'} hors modèle.`
      : name
        ? `Tu vas aussi retirer ${name} du rôle ${row.roleLabel}. Ce spectacle demandera une personne de moins pour ce rôle, même si le format le prévoit.`
        : `Tu vas retirer une place de ${row.roleLabel}. Ce spectacle demandera une personne de moins pour ce rôle, même si le format le prévoit.`
    const confirmed = await firstValueFrom(
      this.dialog
        .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
          data: {
            title: 'Supprimer cette place ?',
            message,
            confirmLabel: 'Supprimer la place',
            destructive: true,
          },
        })
        .afterClosed(),
    )
    if (!confirmed) {
      return
    }
    const seasonId = this.seasonId()
    const eventId = this.event().id
    this.updatingStructure.set(true)
    try {
      if (row.outsideModel) {
        const result = await this.compositionApi.deleteOutOfModelSlot(
          seasonId,
          eventId,
          row.roleKey,
          row.slotIndex,
        )
        if (this.event().id !== eventId) return
        if (!result.ok || !result.data) {
          this.snack.open(result.errorMessage ?? 'Suppression de la place impossible.', 'OK', { duration: 6000 })
          return
        }
        this.applyCompositionUpdate(result.data)
        this.analytics.captureCompositionMutation(this.analyticsContext(), { action: 'slot', outcome: 'succeeded', operation: 'remove_slot' })
        this.snack.open('Place supprimée.', 'OK', { duration: 4000 })
        return
      }
      const result = await this.compositionApi.deleteCompositionSlot(
        seasonId,
        eventId,
        row.roleKey,
        row.slotIndex,
      )
      if (this.event().id !== eventId) {
        return
      }
      if (!result.ok || !result.data) {
        this.snack.open(result.errorMessage ?? 'Suppression de la place impossible.', 'OK', {
          duration: 6000,
        })
        return
      }
      this.eventUpdated.emit(result.data)
      this.analytics.captureCompositionMutation(this.analyticsContext(), { action: 'slot', outcome: 'succeeded', operation: 'remove_slot' })
      this.snack.open('Place supprimée.', 'OK', { duration: 4000 })
    } finally {
      this.updatingStructure.set(false)
    }
  }

  protected async allocateWorkshop(): Promise<void> {
    if (!this.canAllocateWorkshop()) return
    const eventId = this.event().id
    const seasonId = this.seasonId()
    const roles = this.workshopAllocationRoles()
    const selected = roles.length === 2 ? roles.map(role => role.roleKey) :
      await firstValueFrom(this.dialog.open(WorkshopAllocationScopeDialog, {
        data: roles.map(role => ({ roleKey: role.roleKey, roleLabel: role.roleLabel })),
      }).afterClosed())
    if (!selected || this.destroyRef.destroyed || eventId !== this.event().id || !this.canAllocateWorkshop()) return

    this.assigning.set(true)
    try {
      const result = await this.compositionApi.allocateWorkshop(seasonId, eventId, selected)
      if (this.destroyRef.destroyed || eventId !== this.event().id) return
      if (!result.ok || !result.data) {
        if (result.status === 409) await this.refreshWorkshop(seasonId, eventId)
        if (!this.destroyRef.destroyed && eventId === this.event().id) {
          this.snack.open(result.errorMessage ?? 'Répartition impossible. Actualise les places et réessaie.', 'OK', { duration: 6000 })
        }
        return
      }
      this.applyCompositionUpdate(result.data.composition)
      if (!this.event().manualSelection && result.data.composition.slots.some(slot => slot.participantId)) {
        if (!await this.refreshWorkshop(seasonId, eventId) && !this.destroyRef.destroyed && eventId === this.event().id) {
          this.eventUpdated.emit({ ...this.event(), manualSelection: true })
        }
      }
      if (!this.destroyRef.destroyed && eventId === this.event().id) {
        const unassigned = result.data.unassigned
        this.snack.open(unassigned.length
          ? `${unassigned.length} sans place (créneaux souhaités complets) : ${unassigned.join(', ')}`
          : 'Répartition effectuée.', 'OK', { duration: unassigned.length ? 12000 : 4000 })
      }
    } finally {
      this.assigning.set(false)
    }
  }

  private async assignSlot(row: SlotRow, participantId: string | null): Promise<void> {
    if (this.assigning()) {
      return
    }
    this.assigning.set(true)
    const seasonId = this.seasonId()
    const eventId = this.event().id
    const result = row.outsideModel
      ? await this.compositionApi.clearOutOfModelSlot(seasonId, eventId, row.roleKey, row.slotIndex)
      : await this.compositionApi.assignCompositionSlot(
          seasonId,
          eventId,
          row.roleKey,
          row.slotIndex,
          participantId,
          this.activeDrawFormulaId(),
          ...(this.workshopSelection() && row.slot?.participantId ? [row.slot.participantId] : []),
        )
    if (result.status === 409) await this.refreshWorkshop(seasonId, eventId)
    let refreshed = false
    if (result.ok && result.data && participantId && this.event().rolePoll && !this.event().manualSelection &&
        !this.destroyRef.destroyed && this.event().id === eventId) {
      // The server activates selection atomically with the first assignment.
      refreshed = await this.refreshWorkshop(seasonId, eventId)
      if (!refreshed && !this.destroyRef.destroyed && this.event().id === eventId) {
        this.eventUpdated.emit({ ...this.event(), manualSelection: true })
      }
    }
    this.assigning.set(false)
    if (this.destroyRef.destroyed || this.event().id !== eventId) {
      return
    }
    if (!result.ok || !result.data) {
      this.snack.open(
        this.assignErrorMessage(result.status, result.errorMessage),
        'OK',
        { duration: 6000 },
      )
      return
    }
    if (!refreshed) this.applyCompositionUpdate(result.data)
    this.analytics.captureCompositionMutation(this.analyticsContext(), {
      action: 'slot',
      outcome: 'succeeded',
      operation: row.outsideModel ? 'remove_slot' : participantId ? 'assign' : 'unassign',
    })
  }

  /** Reload role limits and occupants together while the initiating action is still blocked. */
  private async refreshWorkshop(seasonId: string, eventId: string): Promise<boolean> {
    if (this.destroyRef.destroyed || this.event().id !== eventId || !this.workshopSelection()) return false
    const page = await this.eventsApi.getEventPage(seasonId, eventId, { tab: 'equipe' })
    if (this.destroyRef.destroyed || this.event().id !== eventId || !page.ok || !page.data?.composition) return false
    this.eventUpdated.emit(page.data.event)
    this.applyCompositionUpdate(page.data.composition, false)
    return true
  }

  private focusNewSlot(slotKey: string): void {
    setTimeout(() => {
      const target = this.slotActions().find(
        (ref) => ref.nativeElement.dataset['slotKey'] === slotKey,
      )?.nativeElement
      if (!target) return
      const isMobile = window.matchMedia?.('(max-width: 480px)').matches ?? false
      const bounds = target.getBoundingClientRect()
      if (isMobile || bounds.top < 0 || bounds.bottom > window.innerHeight) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      target.focus()
    })
  }

  private candidatesErrorMessage(status: number, apiMessage?: string): string {
    if (apiMessage) {
      return apiMessage
    }
    switch (status) {
      case 403:
        return 'Accès refusé.'
      case 409:
        return 'La composition est verrouillée.'
      default:
        return 'Impossible de charger les candidats.'
    }
  }

  private restoreErrorMessage(status: number, apiMessage?: string): string {
    if (apiMessage) {
      return apiMessage
    }
    switch (status) {
      case 403:
        return 'Vous ne pouvez pas remettre ce participant en composition.'
      case 404:
        return 'Retrait introuvable.'
      case 409:
        return 'Aucun créneau vide pour ce rôle ou composition non verrouillée.'
      default:
        return 'Remise en composition impossible.'
    }
  }

  private assignErrorMessage(status: number, apiMessage?: string): string {
    if (apiMessage) {
      return apiMessage
    }
    switch (status) {
      case 403:
        return 'Vous ne pouvez pas modifier cette composition.'
      case 409:
        return 'Assignation impossible (composition verrouillée ou candidat non éligible).'
      default:
        return 'Assignation impossible.'
    }
  }

  protected async publish(): Promise<void> {
    if (!this.canValidate()) {
      return
    }
    this.validating.set(true)
    const seasonId = this.seasonId()
    const eventId = this.event().id
    const result = await this.compositionApi.validateComposition(seasonId, eventId)
    if (result.status === 409) await this.refreshWorkshop(seasonId, eventId)
    this.validating.set(false)
    if (this.event().id !== eventId) {
      return
    }
    if (!result.ok || !result.data) {
      this.snack.open(this.publishUnlockErrorMessage('publish', result.status, result.errorMessage), 'OK', {
        duration: 6000,
      })
      return
    }
    this.applyCompositionUpdate(result.data)
    this.analytics.captureCompositionValidated(
      this.analyticsContext(),
      { validated_at: result.data.validatedAt ?? new Date().toISOString() },
    )
    this.analytics.captureCompositionMutation(this.analyticsContext(), { action: 'validate', outcome: 'succeeded' })
    this.analytics.captureCompositionMutation(this.analyticsContext(), { action: 'publish', outcome: 'succeeded' })
    this.openShareDialog('composition')
    this.snack.open('Composition validée.', 'OK', { duration: 4000 })
  }

  private analyticsContext() {
    const actorScope = this.actorScope()
    return {
      ...this.analytics.eventContext(this.event().id, this.seasonId(), this.troupeId()),
      ...(actorScope ? { actor_scope: actorScope } : {}),
    }
  }

  protected async unlock(): Promise<void> {
    if (!this.canUnlock()) {
      return
    }
    this.unlocking.set(true)
    const seasonId = this.seasonId()
    const eventId = this.event().id
    try {
      const result = await this.compositionApi.unlockComposition(seasonId, eventId)
      if (this.destroyRef.destroyed || this.seasonId() !== seasonId || this.event().id !== eventId) {
        return
      }
      if (!result.ok || !result.data) {
        if (result.status === 409 && this.workshopSelection()) {
          await this.refreshWorkshop(seasonId, eventId)
        } else if (result.status === 409) {
          // Another client may already have unlocked it. Reconcile rather than
          // leaving obsolete locked actions available after every retry.
          const refreshed = await this.compositionApi.getComposition(seasonId, eventId)
          if (this.destroyRef.destroyed || this.seasonId() !== seasonId || this.event().id !== eventId) {
            return
          }
          if (refreshed.ok && refreshed.data) {
            this.applyCompositionUpdate(refreshed.data, false)
            if (refreshed.data.validatedAt == null && refreshed.data.visibility !== 'none') {
              this.snack.open('Composition déjà déverrouillée.', 'OK', { duration: 4000 })
              return
            }
          }
        }
        this.snack.open(this.publishUnlockErrorMessage('unlock', result.status, result.errorMessage), 'OK', {
          duration: 6000,
        })
        return
      }
      this.applyCompositionUpdate(result.data)
      this.snack.open('Composition déverrouillée.', 'OK', { duration: 4000 })
    } finally {
      this.unlocking.set(false)
    }
  }

  private async refreshRecordedChances(seasonId: string, eventId: string, current: CompositionResponse): Promise<void> {
    if (!current.publishedAt && !current.validatedAt) return
    try {
      const refreshed = await this.compositionApi.getComposition(seasonId, eventId)
      if (this.destroyRef.destroyed || this.seasonId() !== seasonId || this.event().id !== eventId || this.composition() !== current) return
      if (refreshed.ok && refreshed.data &&
          sameDatabaseInstant(refreshed.data.publishedAt, current.publishedAt) &&
          sameDatabaseInstant(refreshed.data.validatedAt, current.validatedAt)) {
        this.composition.set(refreshed.data)
        return
      }
    } catch {
      if (this.destroyRef.destroyed || this.seasonId() !== seasonId || this.event().id !== eventId || this.composition() !== current) return
    }
    this.snack.open('Les chances enregistrées ne sont pas disponibles. Actualise la page.', 'OK', { duration: 6000 })
  }

  private applyCompositionUpdate(next: CompositionResponse, refreshChances = true): void {
    const prev = this.composition()
    const roleSlots = normalizeRoleSlots(this.event().roleSlots)
    const prevLifecycle = computeRawCompositionLifecycle(prev, roleSlots, this.workshopSelection())
    this.composition.set(next)
    if (refreshChances && this.drawAllowed() && (next.publishedAt || next.validatedAt)) void this.refreshRecordedChances(this.seasonId(), this.event().id, next)
    this.compositionPublished.emit(next)
    const nextLifecycle = computeRawCompositionLifecycle(next, roleSlots, this.workshopSelection())
    if (nextLifecycle === 'complete' && prevLifecycle !== 'complete') {
      this.analytics.captureCompositionAllConfirmationsReceived(
        this.analyticsContext(),
        {
          validated_at: next.validatedAt ?? null,
          completed_at: new Date().toISOString(),
        },
      )
    }
  }

  private publishUnlockErrorMessage(
    action: 'publish' | 'unlock',
    status: number,
    apiMessage?: string,
  ): string {
    if (apiMessage) {
      return apiMessage
    }
    if (status === 403) {
      return action === 'publish'
        ? 'Vous ne pouvez pas publier cette composition.'
        : 'Vous ne pouvez pas déverrouiller cette composition.'
    }
    if (status === 409) {
      return action === 'publish'
        ? 'Rien à publier pour le moment.'
        : 'La composition n\'est pas verrouillée.'
    }
    return action === 'publish' ? 'Publication impossible.' : 'Déverrouillage impossible.'
  }

  private async loadEffectiveDrawPolicy(
    seasonId: string,
    eventId: string,
    policyKey: string,
  ): Promise<void> {
    const requestId = ++this.drawPolicyRequestId
    this.drawPolicyLoading.set(true)
    const result = await this.drawPolicyApi.getEffectiveDrawPolicy(seasonId, eventId)
    this.drawPolicyLoading.set(false)
    if (
      requestId !== this.drawPolicyRequestId ||
      !this.canManageComposition() ||
      this.seasonId() !== seasonId ||
      this.event().id !== eventId
    ) {
      return
    }
    if (!result.ok || !result.data) {
      this.loadedDrawPolicyKey = null
      this.effectiveDrawPolicy.set(null)
      this.selectedFormulaId.set(null)
      return
    }
    const data = result.data
    this.effectiveDrawPolicy.set(data)
    const allowedIds = new Set(data.allowedFormulaIds)
    const currentSelection = this.selectedFormulaId()
    if (currentSelection && allowedIds.has(currentSelection)) {
      this.loadedDrawPolicyKey = policyKey
      return
    }
    const effectiveId = data.effectiveFormulaId
    if (effectiveId && allowedIds.has(effectiveId)) {
      this.selectedFormulaId.set(effectiveId)
    } else if (data.allowedFormulas.length > 0) {
      this.selectedFormulaId.set(data.allowedFormulas[0]?.id ?? null)
    } else {
      this.selectedFormulaId.set(effectiveId)
    }
    this.loadedDrawPolicyKey = policyKey
  }

  private async reloadActiveSlotPickerCandidates(): Promise<void> {
    const active = this.activeSlotPicker
    if (!active || this.event().id !== active.eventId) {
      return
    }
    const component = active.dialogRef.componentInstance
    component.updateState([], true, null)
    const result = await this.compositionApi.getCompositionCandidates(
      active.seasonId,
      active.eventId,
      active.row.roleKey,
      active.row.slotIndex,
      this.activeDrawFormulaId(),
    )
    if (this.activeSlotPicker?.dialogRef !== active.dialogRef || this.event().id !== active.eventId) {
      return
    }
    if (!result.ok || !result.data) {
      component.updateState(
        [],
        false,
        this.candidatesErrorMessage(result.status, result.errorMessage),
      )
      return
    }
    component.updateState(result.data.candidates, false, null)
  }

  private async load(seasonId: string, eventId: string): Promise<void> {
    const requestId = ++this.loadRequestId
    this.loading.set(true)
    this.loadError.set(false)
    this.composition.set(null)
    const result = await this.compositionApi.getComposition(seasonId, eventId)
    if (requestId !== this.loadRequestId) {
      return
    }
    this.loading.set(false)
    if (!result.ok || !result.data) {
      this.loadError.set(true)
      return
    }
    this.composition.set(result.data)
    this.poolPreviewAnchorKey.set(null)
    this.poolPreviewRoleKey.set(null)
    this.poolPreviewSegments.set([])
    this.poolPreviewError.set(null)
  }
}
