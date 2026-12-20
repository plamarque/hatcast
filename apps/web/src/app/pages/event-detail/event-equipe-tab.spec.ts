import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { Subject } from 'rxjs'
import { describe, expect, it, vi, type Mock } from 'vitest'

import { MePreferencesApiService } from '../../core/account/me-preferences-api.service'
import { CompositionApiService, type CompositionResponse } from '../../core/composition/composition-api.service'
import {
  DrawPolicyApiService,
  type EffectiveDrawPolicy,
} from '../../core/draw/draw-policy-api.service'
import { emptyRoleSlots } from '../../core/events/event-types'
import { EventApiService, type EventResponse } from '../../core/events/event-api.service'
import { ConfirmDialog } from '../seasons-list/confirm-dialog'
import { EventEquipeTab } from './event-equipe-tab'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'
import { ChanceBreakdownService } from '../../shared/composition/chance-breakdown.service'

function ev(overrides: Partial<EventResponse> = {}): EventResponse {
  return {
    id: 'event-1',
    seasonId: 'season-1',
    slug: 'event-1',
    title: 'Spectacle',
    description: null,
    location: null,
    startsAt: '2026-05-12T19:00:00.000Z',
    archived: false,
    templateType: 'custom',
    roleSlots: { ...emptyRoleSlots(), player: 2 },
    createdAt: '',
    updatedAt: '',
    ...overrides,
  }
}

function mockChoicePolicy(
  overrides: Partial<EffectiveDrawPolicy> = {},
): { ok: true; data: EffectiveDrawPolicy } {
  return {
    ok: true,
    data: {
      policySource: 'TROUPE',
      resolvedRuleSource: 'DEFAULT',
      eventCategory: null,
      resolvedMode: 'CHOICE',
      allowedFormulaIds: ['formula-a', 'formula-b'],
      allowedFormulas: [
        { id: 'formula-a', name: 'Équité saison' },
        { id: 'formula-b', name: 'Parité match' },
      ],
      effectiveFormulaId: 'formula-a',
      effectiveFormulaName: 'Équité saison',
      selectorVisible: true,
      requiresFormulaIdOnDraw: true,
      ...overrides,
    },
  }
}

describe('EventEquipeTab', () => {
  let fixture: ComponentFixture<EventEquipeTab>
  let getComposition: ReturnType<typeof vi.fn>
  let publishComposition: ReturnType<typeof vi.fn>
  let drawComposition: ReturnType<typeof vi.fn>
  let allocateWorkshop: ReturnType<typeof vi.fn>
  let getCompositionCandidates: ReturnType<typeof vi.fn>
  let getPoolPreview: ReturnType<typeof vi.fn>
  let assignCompositionSlot: ReturnType<typeof vi.fn>
  let deleteCompositionSlot: ReturnType<typeof vi.fn>
  let validateComposition: ReturnType<typeof vi.fn>
  let unlockComposition: ReturnType<typeof vi.fn>
  let updateSlotParticipation: ReturnType<typeof vi.fn>
  let restoreDeclinedParticipant: ReturnType<typeof vi.fn>
  let updateEvent: ReturnType<typeof vi.fn>
  let getEventPage: ReturnType<typeof vi.fn>
  let getEffectiveDrawPolicy: ReturnType<typeof vi.fn>
  let dialogOpen: ReturnType<typeof vi.fn>
  let snackOpen: ReturnType<typeof vi.fn>
  let getPreferences: ReturnType<typeof vi.fn>
  let dialogAfterClosed: Subject<unknown>

  beforeEach(async () => {
    getComposition = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'none',
        slots: [],
      },
    })
    publishComposition = vi.fn()
    drawComposition = vi.fn()
    allocateWorkshop = vi.fn()
    getCompositionCandidates = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        roleKey: 'player',
        requiredCount: 2,
        candidates: [
          {
            participantId: 'p-2',
            displayName: 'Bob',
            chancePercent: 50,
            pastSelectionCount: 0,
          },
        ],
      },
    })
    getPoolPreview = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        roleKey: 'player',
        requiredCount: 2,
        segments: [],
      },
    })
    assignCompositionSlot = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participationStatus: 'pending',
          },
        ],
      },
    })
    deleteCompositionSlot = vi.fn().mockResolvedValue({ ok: true, data: ev() })
    validateComposition = vi.fn()
    unlockComposition = vi.fn()
    updateSlotParticipation = vi.fn()
    restoreDeclinedParticipant = vi.fn()
    updateEvent = vi.fn()
    getEventPage = vi.fn()
    getEffectiveDrawPolicy = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        policySource: 'IMPLICIT',
        resolvedRuleSource: 'DEFAULT',
        eventCategory: null,
        resolvedMode: 'MANDATORY',
        allowedFormulaIds: [],
        allowedFormulas: [],
        effectiveFormulaId: null,
        effectiveFormulaName: null,
        selectorVisible: false,
        requiresFormulaIdOnDraw: false,
      },
    })
    dialogAfterClosed = new Subject<unknown>()
    dialogOpen = vi.fn().mockReturnValue({
      componentInstance: {
        updateState: vi.fn(),
      },
      afterClosed: () => dialogAfterClosed.asObservable(),
      close: vi.fn(),
    })
    snackOpen = vi.fn()
    getPreferences = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        memberDisplayName: 'Moi',
        preferredRoleKeys: [],
        gender: 'non_specified',
      },
    })

    await TestBed.configureTestingModule({
      imports: [EventEquipeTab, NoopAnimationsModule],
      providers: [
        {
          provide: CompositionApiService,
          useValue: {
            getComposition,
            publishComposition,
            drawComposition,
            allocateWorkshop,
            getCompositionCandidates,
            getPoolPreview,
            assignCompositionSlot,
            deleteCompositionSlot,
            validateComposition,
            unlockComposition,
            updateSlotParticipation,
            restoreDeclinedParticipant,
          },
        },
        { provide: EventApiService, useValue: { updateEvent, getEventPage } },
        { provide: MatDialog, useValue: { open: dialogOpen } },
        { provide: MatSnackBar, useValue: { open: snackOpen } },
        {
          provide: MePreferencesApiService,
          useValue: { getPreferences },
        },
        {
          provide: DrawPolicyApiService,
          useValue: { getEffectiveDrawPolicy },
        },
      ],
    }).compileComponents()

    TestBed.overrideProvider(MatDialog, { useValue: { open: dialogOpen } })
    TestBed.overrideProvider(MatSnackBar, { useValue: { open: snackOpen } })

    fixture = TestBed.createComponent(EventEquipeTab)
    fixture.componentRef.setInput('seasonId', 'season-1')
    fixture.componentRef.setInput('seasonSlug', 'saison-test')
    fixture.componentRef.setInput('troupeSlug', 'troupe-test')
    fixture.componentRef.setInput('troupeId', 'troupe-1')
    fixture.componentRef.setInput('event', ev())
    fixture.componentRef.setInput('canManageComposition', false)
  })

  const workshop = ev({
    eventNature: 'STAGE', participationMode: 'SELECTION', rolePoll: true, manualSelection: true,
    drawAllowed: false, roleSlots: { player: 1 }, roleCapacities: { player: 2 },
  })
  const workshopSlot = {
    participantId: 'p-1', participantDisplayName: 'Alex', roleKey: 'player', slotIndex: 0, participationStatus: 'pending',
  }

  it('fills both workshop groups in one click and keeps Coach independent', async () => {
    const event = { ...workshop, manualSelection: false,
      roleSlots: { coach: 1, player: 1, volunteer: 1 }, roleCapacities: { coach: 1, player: 2, volunteer: 2 } }
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.componentRef.setInput('event', event)
    fixture.componentInstance.eventUpdated.subscribe(updated => fixture.componentRef.setInput('event', updated))
    const result = {
      visibility: 'organizerDraft', validatedAt: null, publishedAt: null,
      slots: [workshopSlot, { ...workshopSlot, roleKey: 'volunteer', participantId: 'p-2', participantDisplayName: 'Jo' }],
    }
    allocateWorkshop.mockResolvedValue({ ok: true, data: { composition: result, unassigned: [] } })
    getEventPage.mockResolvedValue({ ok: true, data: { event: { ...event, manualSelection: true }, composition: result } })
    fixture.detectChanges()
    const root: HTMLElement = fixture.nativeElement
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(root.querySelector('[data-action="allocate"]')).toBeTruthy()
    })
    root.querySelector<HTMLButtonElement>('[data-action="allocate"]')!.click()
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(root.querySelectorAll('.event-equipe-tab__row--filled')).toHaveLength(2)
      expect(root.textContent).toContain('Jo')
      expect(root.textContent).toContain('Alex')
    })
    expect(allocateWorkshop).toHaveBeenCalledTimes(1)
    expect(allocateWorkshop).toHaveBeenCalledWith('season-1', 'event-1', ['player', 'volunteer'])
    expect(dialogOpen).not.toHaveBeenCalled()
    expect(root.textContent).toContain('Publier')
    expect(root.textContent).not.toContain('Tirer au sort')
  })

  it('asks only for the scope when more than two alternative groups are offered', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.componentRef.setInput('event', { ...workshop,
      roleSlots: { coach: 1, player: 1, volunteer: 1, dj: 1 }, roleCapacities: { player: 2, volunteer: 2, dj: 2 } })
    fixture.detectChanges()
    const root: HTMLElement = fixture.nativeElement
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(root.querySelector('[data-action="allocate"]')).toBeTruthy()
    })
    root.querySelector<HTMLButtonElement>('[data-action="allocate"]')!.click()
    expect(dialogOpen).toHaveBeenCalledTimes(1)
    expect(dialogOpen.mock.calls[0][1].data.map((r: { roleKey: string }) => r.roleKey).sort())
      .toEqual(['dj', 'player', 'volunteer'])
    dialogAfterClosed.next(undefined)
    dialogAfterClosed.complete()
    await fixture.whenStable()
    expect(allocateWorkshop).not.toHaveBeenCalled()
  })

  it('keeps workshop actions blocked until a conflict refreshes both occupants and limits', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.componentRef.setInput('event', workshop)
    getComposition.mockResolvedValue({ ok: true, data: { visibility: 'organizerDraft', slots: [workshopSlot] } })
    assignCompositionSlot.mockResolvedValue({ ok: false, status: 409 })
    let resolvePage!: (response: unknown) => void
    getEventPage.mockReturnValue(new Promise(resolve => { resolvePage = resolve }))
    fixture.componentInstance.eventUpdated.subscribe(event => fixture.componentRef.setInput('event', event))
    fixture.detectChanges()
    const root: HTMLElement = fixture.nativeElement
    await vi.waitFor(() => expect(root.querySelector('.event-equipe-tab__clear')).toBeTruthy())
    root.querySelector<HTMLButtonElement>('.event-equipe-tab__clear')!.click()
    await vi.waitFor(() => expect(getEventPage).toHaveBeenCalledWith('season-1', 'event-1', { tab: 'equipe' }))
    expect(assignCompositionSlot).toHaveBeenCalledWith('season-1', 'event-1', 'player', 0, null, null, 'p-1')
    fixture.detectChanges()
    expect(root.querySelector('.event-equipe-tab--busy')).toBeTruthy()
    resolvePage({ ok: true, data: {
      event: { ...workshop, roleCapacities: { player: 1 } },
      composition: { visibility: 'organizerDraft', slots: [{ ...workshopSlot, participantId: 'p-2', participantDisplayName: 'Jo' }] },
    } })
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(root.textContent).toContain('Jo')
      expect(root.textContent).toContain('Complet')
      expect(root.querySelector('.event-equipe-tab--busy')).toBeNull()
      expect(root.querySelector('.event-equipe-tab__workshop-role button')).toBeNull()
    })
  })

  it('ignores a candidate response after closing the workshop picker', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.componentRef.setInput('event', workshop)
    let resolveCandidates!: (response: unknown) => void
    getCompositionCandidates.mockReturnValue(new Promise(resolve => { resolveCandidates = resolve }))
    fixture.detectChanges()
    const root: HTMLElement = fixture.nativeElement
    await vi.waitFor(() => expect(root.querySelector('.event-equipe-tab__row--empty .event-equipe-tab__row-hit')).toBeTruthy())
    root.querySelector<HTMLButtonElement>('.event-equipe-tab__row--empty .event-equipe-tab__row-hit')!.click()
    const ref = dialogOpen.mock.results[0].value
    dialogAfterClosed.next(undefined)
    dialogAfterClosed.complete()
    await fixture.whenStable()
    resolveCandidates({ ok: true, data: { candidates: [] } })
    await fixture.whenStable()
    expect(ref.componentInstance.updateState).not.toHaveBeenCalled()
    expect(assignCompositionSlot).not.toHaveBeenCalled()
  })

  it('keeps an archived workshop readable with no assignment or participation controls', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.componentRef.setInput('event', { ...workshop, archived: true })
    getComposition.mockResolvedValue({ ok: true, data: {
      visibility: 'validated', slots: [workshopSlot], viewerParticipantIds: ['p-1'], validatedAt: '2026-01-01T00:00:00Z',
    } })
    fixture.detectChanges()
    const root: HTMLElement = fixture.nativeElement
    await vi.waitFor(() => expect(root.textContent).toContain('Alex'))
    expect(root.querySelector('.event-equipe-tab__row-hit, .event-equipe-tab__clear, .event-equipe-tab__workshop-role button, .event-equipe-tab__actions-toolbar')).toBeNull()
  })

  it('shows bounded workshop places and an add action only for unlimited roles', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.componentRef.setInput('event', ev({
      eventNature: 'TRAINING', participationMode: 'SELECTION', rolePoll: true, manualSelection: true,
      drawAllowed: false, roleSlots: { coach: 1, player: 12, volunteer: 1 }, roleCapacities: { player: 12, coach: 1 },
    }))
    getComposition.mockResolvedValue({ ok: true, data: {
      visibility: 'validated', validatedAt: '2026-01-01T00:00:00Z',
      slots: [
        { participantId: 'p-1', participantDisplayName: 'Alex', roleKey: 'coach', slotIndex: 0, participationStatus: 'confirmed' },
        { participantId: 'p-2', participantDisplayName: 'Jo', roleKey: 'player', slotIndex: 5, participationStatus: 'confirmed' },
        { participantId: 'p-3', participantDisplayName: 'Sam', roleKey: 'volunteer', slotIndex: 1, participationStatus: 'confirmed' },
      ],
    } })
    fixture.detectChanges()
    const root: HTMLElement = fixture.nativeElement
    await vi.waitFor(() => expect(root.querySelectorAll('.event-equipe-tab__row').length).toBe(14))
    const headers = Array.from(root.querySelectorAll('.event-equipe-tab__workshop-role'))
    expect(headers).toHaveLength(3)
    const playerHeader = headers.find(header => header.textContent?.includes('1 / 12'))!
    expect(playerHeader).toBeTruthy()
    expect(playerHeader.nextElementSibling?.classList.contains('event-equipe-tab__row')).toBe(true)
    const groupRows: Element[] = []
    let next = playerHeader.nextElementSibling
    while (next?.classList.contains('event-equipe-tab__row')) {
      groupRows.push(next)
      next = next.nextElementSibling
    }
    expect(groupRows).toHaveLength(12)
    expect(groupRows.some(row => row.textContent?.includes('Jo'))).toBe(true)
    const labels = root.querySelectorAll('.event-equipe-tab__assignment-status')
    expect(Array.from(labels, (label) => label.textContent?.trim())).toEqual(['Confirmé', 'Confirmé', 'Confirmé'])
    expect(root.querySelector('.event-equipe-tab__row--filled .event-equipe-tab__row-hit')?.getAttribute('aria-label')).toContain('Confirmé')
    expect(root.textContent).toContain('1 / 12')
    expect(root.textContent).toContain('sans plafond')
    expect(root.textContent).toContain('Équipe complète')
    expect(root.textContent).not.toContain('À compléter')
    expect(root.textContent).not.toContain('Tirer au sort')
    const actions = root.querySelectorAll<HTMLButtonElement>('.event-equipe-tab__workshop-role button')
    expect(actions.length).toBe(1)
    expect(actions[0].getAttribute('aria-label')).toContain('Bénévole')
    expect(root.querySelector('.event-equipe-tab__add-slot')).toBeNull()
    const empty = root.querySelector<HTMLButtonElement>('[data-slot-key="player:4"]')!
    empty.click()
    expect(getCompositionCandidates).toHaveBeenCalledWith('season-1', 'event-1', 'player', 4, null)
  })

  it('shows empty state when member has no visible slots', async () => {
    fixture.detectChanges()
    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Aucun tirage pour le moment')
    })
  })

  it('does not duplicate the format editor for an organizer', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    await vi.waitFor(() => expect(fixture.nativeElement.querySelector('.event-equipe-tab__format')).toBeNull())
  })

  it('does not show a format action to a member', async () => {
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__format')).toBeNull()
    })
  })

  it('lets an organizer add one role through the provisional slot control', async () => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    const updatedEvent = ev({ roleSlots: { ...emptyRoleSlots(), player: 3 } })
    updateEvent.mockResolvedValue({ ok: true, data: updatedEvent })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('button.event-equipe-tab__add-slot'),
      ).toBeTruthy()
    })
    const addButton = fixture.nativeElement.querySelector(
      'button.event-equipe-tab__add-slot',
    ) as HTMLButtonElement
    addButton.click()
    fixture.detectChanges()
    expect(
      fixture.nativeElement.querySelector(
        'button[aria-label="Choisir le rôle de cette place"]',
      ),
    ).toBeTruthy()
    expect(
      fixture.nativeElement.querySelector(
        '.event-equipe-tab__row--provisional button.event-equipe-tab__delete-provisional[aria-label="Supprimer cette place"]',
      ),
    ).toBeTruthy()

    await (
      fixture.componentInstance as unknown as {
        chooseProvisionalRole: (roleKey: 'player') => Promise<void>
      }
    ).chooseProvisionalRole('player')
    expect(captureMutation).toHaveBeenCalledWith(expect.anything(), { action: 'slot', outcome: 'succeeded' })

    expect(updateEvent).toHaveBeenCalledWith(
      'season-1',
      'event-1',
      expect.objectContaining({ roleSlots: expect.objectContaining({ player: 3 }) }),
    )
  })

  it('shows distinct release and structural-delete actions to an organizer', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('button[aria-label="Libérer la place"]'),
      ).toBeTruthy()
      expect(
        fixture.nativeElement.querySelector('button[aria-label="Supprimer cette place"]'),
      ).toBeTruthy()
    })
  })

  it('renders an organizer-only out-of-model assignment with explicit actions', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [],
        reconciliationItems: [
          {
            roleKey: 'player',
            slotIndex: 2,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Hors modèle')
      expect(
        fixture.nativeElement.querySelector('button[aria-label="Libérer la place hors modèle"]'),
      ).toBeTruthy()
      expect(
        fixture.nativeElement.querySelector('button[aria-label="Supprimer cette place hors modèle"]'),
      ).toBeTruthy()
    })
  })

  it('confirms every structural deletion and explains the reduced need', async () => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    const event = new Event('click')
    const deletion = (
      fixture.componentInstance as unknown as {
        deleteSlot: (
          row: {
            roleKey: string
            slotIndex: number
            roleLabel: string
            roleEmoji: string
            slot: null
          },
          event: Event,
        ) => Promise<void>
      }
    ).deleteSlot(
      {
        roleKey: 'player',
        slotIndex: 1,
        roleLabel: 'Comédien·ne',
        roleEmoji: '🎭',
        slot: null,
      },
      event,
    )

    expect(dialogOpen).toHaveBeenCalledWith(
      ConfirmDialog,
      expect.objectContaining({
        data: expect.objectContaining({
          confirmLabel: 'Supprimer la place',
          message: expect.stringContaining('demandera une personne de moins'),
        }),
      }),
    )
    expect(deleteCompositionSlot).not.toHaveBeenCalled()

    dialogAfterClosed.next(true)
    await deletion
    expect(captureMutation).toHaveBeenCalledWith(expect.anything(), { action: 'slot', outcome: 'succeeded', operation: 'remove_slot' })

    expect(deleteCompositionSlot).toHaveBeenCalledWith('season-1', 'event-1', 'player', 1)
  })

  it.each(['clear', 'delete'] as const)('captures removal of an out-of-model slot via %s', async (operation) => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    const api = TestBed.inject(CompositionApiService)
    const response = { ok: true, data: { publishedAt: null, validatedAt: null, visibility: 'organizerDraft', slots: [] } }
    api.clearOutOfModelSlot = vi.fn().mockResolvedValue(response)
    api.deleteOutOfModelSlot = vi.fn().mockResolvedValue(response)
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    await vi.waitFor(() => expect(getComposition).toHaveBeenCalled())
    const row = { roleKey: 'player', slotIndex: 2, roleLabel: 'Player', roleEmoji: '', slot: null, outsideModel: true }
    if (operation === 'clear') {
      await fixture.componentInstance['assignSlot'](row, null)
    } else {
      const deletion = fixture.componentInstance['deleteSlot'](row, new Event('click'))
      dialogAfterClosed.next(true)
      await deletion
    }
    expect(captureMutation).toHaveBeenCalledWith(expect.anything(), { action: 'slot', outcome: 'succeeded', operation: 'remove_slot' })
  })

  it('genres role pill from assignee gender on filled slots', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Léa',
            participantGender: 'female',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: null,
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput(
      'event',
      ev({ roleSlots: { ...emptyRoleSlots(), player: 2 } }),
    )
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      const pills = [
        ...fixture.nativeElement.querySelectorAll('app-role-action-chip'),
      ].map((el: Element) => el.textContent?.trim())
      expect(pills[0]).toBe('🎭 Comédienne')
      expect(pills[1]).toBe('🎭 Comédien·ne')
    })
  })

  it('lists composition slots in V1 draw order (priority, not display order)', async () => {
    fixture.componentRef.setInput(
      'event',
      ev({
        templateType: 'cabaret',
        roleSlots: { ...emptyRoleSlots(), player: 2, mc: 1, dj: 1 },
      }),
    )
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelectorAll('.event-equipe-tab__row').length).toBe(4)
    })

    const rolePills = [
      ...fixture.nativeElement.querySelectorAll('app-role-action-chip'),
    ].map((el: Element) => el.textContent?.trim())
    expect(rolePills).toEqual(['🎧 DJ', '🎤 MC', '🎭 Comédien·ne', '🎭 Comédien·ne'])
  })

  it('wraps slots in draft zone banner on équipe tab for organizer draft', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Alice')
    })
    const draftZone = fixture.nativeElement.querySelector(
      '.event-equipe-tab__composition-body--draft',
    )
    expect(draftZone).not.toBeNull()
    expect(draftZone.textContent).toContain('visible uniquement par les organisateur')
    expect(draftZone.querySelector('.event-equipe-tab__grid')).not.toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Publier')
    expect(fixture.nativeElement.querySelector('.event-equipe-tab__publish')).not.toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('Annoncer la compo')
  })

  it('shows draft zone for organizer published draft until validated', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: '2026-01-01T00:00:00.000Z',
        validatedAt: null,
        visibility: 'publishedDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Bob',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Bob')
    })
    expect(
      fixture.nativeElement.querySelector('.event-equipe-tab__composition-body--draft'),
    ).not.toBeNull()
    expect(fixture.nativeElement.querySelector('.event-equipe-tab__publish')).not.toBeNull()
  })

  it('opens the selection sheet from the recorded chance after publication', async () => {
    getComposition.mockResolvedValue({ ok: true, data: {
      publishedAt: null, validatedAt: '2026-01-02T12:00:00Z', visibility: 'validated',
      slots: [{ roleKey: 'player', slotIndex: 0, participantId: 'p-1', participantDisplayName: 'Alice', participationStatus: 'pending', chancePercent: 37, selectionChanceAt: '2026-01-02T12:00:00Z' }],
    } })
    const open = vi.spyOn(TestBed.inject(ChanceBreakdownService), 'open').mockResolvedValue()
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('[data-testid="recorded-selection-chance"]')?.textContent).toContain('37')
    })
    expect(fixture.nativeElement.textContent).not.toContain('02/01/2026')
    expect(fixture.nativeElement.querySelector('[data-testid="recorded-selection-chance"]').classList.contains('event-equipe-tab__chance-trigger')).toBe(true)
    expect(fixture.nativeElement.querySelector('[data-testid="chance-breakdown-trigger"]')).toBeNull()
    fixture.nativeElement.querySelector('[data-testid="recorded-selection-chance"]').click()
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ participantId: 'p-1', roleKey: 'player' }))
  })

  it('shows Tirer au sort and dashed placeholders for organizer with empty composition', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Tirer au sort')
    })
    expect(fixture.nativeElement.querySelector('.event-equipe-tab__placeholder')).not.toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('Aucun tirage pour le moment')
  })

  it('populates slots after draw when reduced motion is preferred', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      }),
    )
    drawComposition.mockResolvedValue({
      ok: true,
      data: {
        composition: {
          publishedAt: null,
          validatedAt: null,
          visibility: 'organizerDraft',
          slots: [
            {
              roleKey: 'player',
              slotIndex: 0,
              participantId: 'p-1',
              participantDisplayName: 'Alice',
              participationStatus: 'pending',
              chancePercent: 50,
            },
          ],
        },
        steps: [],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.componentRef.setInput('actorScope', 'event_organizer')
    fixture.detectChanges()
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Tirer au sort')
    })

    const drawBtn = fixture.nativeElement.querySelector('.event-equipe-tab__draw') as HTMLButtonElement
    drawBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(drawComposition).toHaveBeenCalledWith('season-1', 'event-1', 'full', null)
      expect(fixture.nativeElement.textContent).toContain('Alice')
      expect(captureMutation).toHaveBeenCalledWith(
        expect.objectContaining({ actor_scope: 'event_organizer' }),
        { action: 'draw_execute', outcome: 'succeeded' },
      )
    })
    vi.unstubAllGlobals()
  })

  it('opens picker and assigns on organizer slot click', async () => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__row-hit')).not.toBeNull()
    })

    const slotBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    slotBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(getCompositionCandidates).toHaveBeenCalledWith(
        'season-1',
        'event-1',
        'player',
        0,
        null,
      )
    })

    dialogAfterClosed.next({ participantId: 'p-2' })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(assignCompositionSlot).toHaveBeenCalledWith(
        'season-1',
        'event-1',
        'player',
        0,
        'p-2',
        null,
      )
      expect(fixture.nativeElement.textContent).toContain('Bob')
      expect(captureMutation).toHaveBeenCalledWith(expect.anything(), {
        action: 'slot', outcome: 'succeeded', operation: 'assign',
      })
    })
  })

  it('clears slot when organizer clicks clear button', async () => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participationStatus: 'pending',
          },
        ],
      },
    })
    assignCompositionSlot.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: null,
            participantDisplayName: null,
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelectorAll('.event-equipe-tab__clear').length).toBe(2)
    })

    const rowsBefore = Array.from(
      fixture.nativeElement.querySelectorAll('.event-equipe-tab__row'),
    ) as HTMLElement[]
    expect(rowsBefore[0].classList.contains('event-equipe-tab__row--pending')).toBe(true)
    expect(rowsBefore[1].classList.contains('event-equipe-tab__row--pending')).toBe(true)

    const clearBtn = rowsBefore[0].querySelector('.event-equipe-tab__clear') as HTMLButtonElement
    clearBtn.click()

    await vi.waitFor(() => expect(captureMutation).toHaveBeenCalledWith(expect.anything(), {
      action: 'slot', outcome: 'succeeded', operation: 'unassign',
    }))

    await vi.waitFor(() => {
      expect(assignCompositionSlot).toHaveBeenCalledWith(
        'season-1',
        'event-1',
        'player',
        0,
        null,
        null,
      )
    })
    fixture.detectChanges()

    const rowsAfter = Array.from(
      fixture.nativeElement.querySelectorAll('.event-equipe-tab__row'),
    ) as HTMLElement[]
    expect(rowsAfter[0].classList.contains('event-equipe-tab__row--pending')).toBe(false)
    expect(rowsAfter[0].classList.contains('event-equipe-tab__row--empty')).toBe(true)
    expect(rowsAfter[0].classList.contains('event-equipe-tab__row--filled')).toBe(false)
    expect(rowsAfter[1].classList.contains('event-equipe-tab__row--pending')).toBe(true)
  })

  it('hides edit controls when composition is locked', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Locked Player',
            participationStatus: 'confirmed',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Locked Player')
    })
    expect(fixture.nativeElement.querySelector('.event-equipe-tab__clear')).toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Déverrouiller')
    expect(fixture.nativeElement.querySelector('.event-equipe-tab__publish')).toBeNull()
    expect(fixture.nativeElement.querySelector('.event-equipe-tab__row-hit')).not.toBeNull()
  })

  it('lets organizer open participation modal on own slot when locked', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-organizer'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-organizer',
            participantDisplayName: 'Organisateur',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-other',
            participantDisplayName: 'Autre',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Organisateur')
    })

    const rows = fixture.nativeElement.querySelectorAll('.event-equipe-tab__row') as NodeListOf<HTMLElement>
    const ownRow = [...rows].find((row) => row.textContent?.includes('Organisateur'))
    expect(ownRow).toBeDefined()
    const ownBtn = ownRow!.querySelector('.event-equipe-tab__row-hit') as HTMLButtonElement
    ownBtn.click()
    fixture.detectChanges()
    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            mode: 'self',
          }),
        }),
      )
    })
  })

  it('passes gender-aware roleKey into participation dialog when slot has participantGender', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-female'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-female',
            participantDisplayName: 'Camille',
            participantGender: 'female',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Camille')
    })

    const btn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    btn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            roleKey: 'player',
            roleGender: 'female',
          }),
        }),
      )
    })
  })

  it('uses viewer preferences gender for self participation when slot omits participantGender', async () => {
    getPreferences.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        memberDisplayName: 'Camille',
        preferredRoleKeys: [],
        gender: 'female',
      },
    })
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-viewer'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-viewer',
            participantDisplayName: 'Camille',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', false)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Camille')
    })

    const btn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    btn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            mode: 'self',
            roleKey: 'player',
            roleGender: 'female',
          }),
        }),
      )
    })
  })

  it('shows Publier for organizer draft with assigned slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Ready',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Publier')
    })
    expect(fixture.nativeElement.querySelector('.event-equipe-tab__unlock')).toBeNull()
    expect(
      fixture.nativeElement.textContent,
    ).not.toContain('Proposition automatique selon les dispos')
  })

  it('shows Partager in toolbar grid for organizer draft with publish', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'ShareMe',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-action-share"]'),
      ).not.toBeNull()
    })
    expect(
      fixture.nativeElement.querySelector('[data-testid="composition-actions-overflow"]'),
    ).toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Partager')
    expect(fixture.nativeElement.textContent).not.toContain('Annoncer la compo')

    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'ShareMe',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentInstance['composition'].set({
      publishedAt: null,
      validatedAt: '2026-01-01T00:00:00.000Z',
      visibility: 'validated',
      slots: [
        {
          roleKey: 'player',
          slotIndex: 0,
          participantId: 'p-1',
          participantDisplayName: 'ShareMe',
          participationStatus: 'pending',
        },
      ],
    })
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).not.toContain('Partager')
    expect(fixture.nativeElement.textContent).toContain('Annoncer la compo')
  })

  it('hides Partager and Annoncer for member', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Hidden',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.detectChanges()
    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).not.toContain('Partager')
      expect(fixture.nativeElement.textContent).not.toContain('Annoncer la compo')
    })
  })

  it('opens share dialog when Partager is clicked from overflow menu', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-action-share"]'),
      ).not.toBeNull()
    })

    const shareBtn = fixture.nativeElement.querySelector(
      '[data-testid="composition-action-share"]',
    ) as HTMLButtonElement
    shareBtn.click()

    expect(dialogOpen).toHaveBeenCalled()
    const [, config] = dialogOpen.mock.calls.at(-1) ?? []
    expect((config as { data?: { intent?: string } }).data?.intent).toBe('draw')
  })

  it('never requests recorded chances after validating a workshop', async () => {
    fixture.componentRef.setInput('event', ev({
      eventNature: 'STAGE', participationMode: 'SELECTION', rolePoll: true, manualSelection: true,
      drawAllowed: false,
    }))
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    await fixture.whenStable()
    getComposition.mockClear()
    const component = fixture.componentInstance as unknown as {
      applyCompositionUpdate(next: CompositionResponse): void
    }
    component.applyCompositionUpdate({
      visibility: 'validated', validatedAt: '2026-01-01T00:00:00Z',
      slots: [{ roleKey: 'player', slotIndex: 0, participantId: 'p-1', participationStatus: 'pending' }],
    })
    expect(getComposition).not.toHaveBeenCalled()
  })

  it('reports failure to reload recorded chances after a composition mutation', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    await fixture.whenStable()
    getComposition.mockResolvedValueOnce({ ok: false, status: 503 })
    const updated = { publishedAt: '2026-01-01T00:00:00Z', validatedAt: null, visibility: 'organizerDraft', slots: [] }
    ;(fixture.componentInstance as any).applyCompositionUpdate(updated)
    await vi.waitFor(() => expect(snackOpen).toHaveBeenCalledWith(
      'Les chances enregistrées ne sont pas disponibles. Actualise la page.', 'OK', { duration: 6000 },
    ))
  })

  it('reloads recorded chances after a lightweight validation response', async () => {
    const slot = { roleKey: 'player', slotIndex: 0, participantId: 'p-1', participantDisplayName: 'Alice', participationStatus: 'pending' }
    const draft = { publishedAt: null, validatedAt: null, visibility: 'organizerDraft', slots: [slot] }
    const validated = { ...draft, validatedAt: '2026-11-22T11:03:37.324855478Z', visibility: 'validated' }
    getComposition.mockResolvedValueOnce({ ok: true, data: draft }).mockResolvedValueOnce({
      ok: true, data: { ...validated, validatedAt: '2026-11-22T11:03:37.324855Z', slots: [{ ...slot, chancePercent: 37, selectionChanceAt: '2026-01-02T12:00:00Z' }] },
    })
    validateComposition.mockResolvedValue({ ok: true, data: validated })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    await vi.waitFor(() => expect(fixture.nativeElement.querySelector('.event-equipe-tab__publish')).toBeTruthy())
    fixture.nativeElement.querySelector('.event-equipe-tab__publish').click()
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(fixture.nativeElement.querySelector('[data-testid="recorded-selection-chance"]')?.textContent).toContain('37')
    })
    expect(getComposition).toHaveBeenCalledTimes(2)
    expect(snackOpen).not.toHaveBeenCalledWith('Les chances enregistrées ne sont pas disponibles. Actualise la page.', 'OK', { duration: 6000 })
  })

  it('does not replace the composition when a subsequent validation is genuinely different', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    await fixture.whenStable()
    const current = { publishedAt: null, validatedAt: '2026-11-22T11:03:37.324855478Z', visibility: 'validated', slots: [] }
    getComposition.mockResolvedValueOnce({ ok: true, data: { ...current, validatedAt: '2026-11-22T11:03:37.324857Z' } })
    ;(fixture.componentInstance as any).applyCompositionUpdate(current)
    await vi.waitFor(() => expect(snackOpen).toHaveBeenCalledWith(
      'Les chances enregistrées ne sont pas disponibles. Actualise la page.', 'OK', { duration: 6000 },
    ))
    expect((fixture.componentInstance as any).composition()).toBe(current)
  })

  it.each([
    ['2026-11-22T11:03:37.324855999Z', '2026-11-22T11:03:37.324856Z'],
    ['2026-11-22T11:03:59.999999999Z', '2026-11-22T11:04:00Z'],
  ])('accepts the database precision for %s', async (before, after) => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    await fixture.whenStable()
    const current = { publishedAt: null, validatedAt: before, visibility: 'validated', slots: [] }
    const refreshed = { ...current, publishedAt: undefined, validatedAt: after }
    getComposition.mockResolvedValueOnce({ ok: true, data: refreshed })
    ;(fixture.componentInstance as any).applyCompositionUpdate(current)
    await vi.waitFor(() => expect((fixture.componentInstance as any).composition()).toBe(refreshed))
    expect(snackOpen).not.toHaveBeenCalledWith('Les chances enregistrées ne sont pas disponibles. Actualise la page.', 'OK', { duration: 6000 })
  })

  it('publishes then opens the announcement dialog after successful validation', async () => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'ToValidate',
            participationStatus: 'pending',
          },
        ],
      },
    })
    validateComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'ToValidate',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Publier')
    })

    const emitted = vi.fn()
    fixture.componentInstance.compositionPublished.subscribe(emitted)

    const btn = fixture.nativeElement.querySelector('.event-equipe-tab__publish') as HTMLButtonElement
    btn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(validateComposition).toHaveBeenCalledWith('season-1', 'event-1')
      expect(captureMutation).toHaveBeenCalledWith(expect.anything(), { action: 'publish', outcome: 'succeeded' })
      expect(emitted).toHaveBeenCalled()
      expect(dialogOpen).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            intent: 'composition',
            compositionValidatedAt: '2026-01-01T00:00:00.000Z',
          }),
        }),
      )
      expect(fixture.nativeElement.textContent).toContain('Annoncer la compo')
    })

    dialogAfterClosed.next(undefined)
    fixture.detectChanges()

    const announce = fixture.nativeElement.querySelector(
      '[data-testid="composition-action-announce"]',
    ) as HTMLButtonElement
    expect(announce).not.toBeNull()
    announce.click()
    expect(dialogOpen).toHaveBeenCalledTimes(2)
  })

  it('keeps the draft and does not open the announcement dialog when publish fails', async () => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'StillDraft',
            participationStatus: 'pending',
          },
        ],
      },
    })
    validateComposition.mockResolvedValue({
      ok: false,
      status: 409,
      errorMessage: 'Composition déjà verrouillée.',
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Publier')
    })

    const publish = fixture.nativeElement.querySelector(
      '.event-equipe-tab__publish',
    ) as HTMLButtonElement
    publish.click()

    await vi.waitFor(() => {
      expect(validateComposition).toHaveBeenCalledWith('season-1', 'event-1')
      expect(dialogOpen).not.toHaveBeenCalled()
      expect(captureMutation).not.toHaveBeenCalled()
      expect(snackOpen).toHaveBeenCalledWith(
        'Composition déjà verrouillée.',
        'OK',
        expect.objectContaining({ duration: 6000 }),
      )
      expect(fixture.nativeElement.textContent).toContain('Publier')
    })
  })

  it('emits compositionPublished after successful unlock', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'ToUnlock',
            participationStatus: 'pending',
          },
        ],
      },
    })
    unlockComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'ToUnlock',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Déverrouiller')
    })

    const emitted = vi.fn()
    fixture.componentInstance.compositionPublished.subscribe(emitted)

    const btn = fixture.nativeElement.querySelector('.event-equipe-tab__unlock') as HTMLButtonElement
    btn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(unlockComposition).toHaveBeenCalledWith('season-1', 'event-1')
      expect(emitted).toHaveBeenCalled()
    })
  })

  describe('unlock conflict recovery', () => {
    const apiError = "La composition n'est pas validée"
    let locked: CompositionResponse
    let draft: CompositionResponse
    let emitted: Mock<(composition: CompositionResponse) => void>

    beforeEach(() => {
      locked = {
        publishedAt: '2026-01-01T00:00:00.000Z',
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: (['confirmed', 'pending', 'declined'] as const).map((status, index) => ({
          roleKey: 'player',
          slotIndex: index,
          participantId: `p-${index}`,
          participantDisplayName: `Participant ${index}`,
          participationStatus: status,
        })),
      }
      draft = { ...locked, validatedAt: null, visibility: 'publishedDraft' }
      // Real event pages provide composition through the parent, without an initial child GET.
      fixture.componentRef.setInput('event', ev({ roleSlots: { ...emptyRoleSlots(), player: 3 } }))
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.componentRef.setInput('compositionLoadManagedByParent', true)
      fixture.componentRef.setInput('parentCompositionLoaded', true)
      fixture.componentRef.setInput('parentComposition', locked)
      emitted = vi.fn((composition: CompositionResponse) => {
        fixture.componentRef.setInput('parentComposition', composition)
      })
      fixture.componentInstance.compositionPublished.subscribe(emitted)
      unlockComposition.mockResolvedValue({ ok: false, status: 409, errorMessage: apiError })
      fixture.detectChanges()
    })

    function clickUnlock(): void {
      const button = fixture.nativeElement.querySelector('.event-equipe-tab__unlock') as HTMLButtonElement
      expect(button).not.toBeNull()
      button.click()
    }

    it('reconciles the parent and restores draft actions while preserving assignments and statuses', async () => {
      getComposition.mockResolvedValue({ ok: true, status: 200, data: draft })
      clickUnlock()

      await vi.waitFor(() => {
        expect(getComposition).toHaveBeenCalledWith('season-1', 'event-1')
        expect(emitted).toHaveBeenCalledExactlyOnceWith(draft)
        expect(snackOpen).toHaveBeenCalledWith('Composition déjà déverrouillée.', 'OK', { duration: 4000 })
        fixture.detectChanges()
        expect(fixture.nativeElement.querySelector('.event-equipe-tab__unlock')).toBeNull()
        expect(fixture.nativeElement.textContent).toContain('Publier')
        expect(fixture.nativeElement.textContent).not.toContain('Annoncer la compo')
      })
      expect(unlockComposition).toHaveBeenCalledTimes(1)
      expect(dialogOpen).not.toHaveBeenCalled()
    })

    it('restores an organizer-only draft without publishing it', async () => {
      const organizerDraft = { ...draft, publishedAt: null, visibility: 'organizerDraft' }
      getComposition.mockResolvedValue({ ok: true, status: 200, data: organizerDraft })
      clickUnlock()
      await vi.waitFor(() => {
        expect(emitted).toHaveBeenCalledExactlyOnceWith(organizerDraft)
        expect(snackOpen).toHaveBeenCalledWith('Composition déjà déverrouillée.', 'OK', { duration: 4000 })
        fixture.detectChanges()
        expect(fixture.nativeElement.textContent).toContain('Publier')
        expect(fixture.nativeElement.textContent).not.toContain('Annoncer la compo')
      })
      expect(publishComposition).not.toHaveBeenCalled()
      expect(validateComposition).not.toHaveBeenCalled()
    })

    it('synchronizes an absent composition without claiming it was already unlocked', async () => {
      const absent = { validatedAt: null, visibility: 'none', slots: [] }
      unlockComposition.mockResolvedValue({ ok: false, status: 409, errorMessage: 'Aucune composition à déverrouiller' })
      getComposition.mockResolvedValue({ ok: true, status: 200, data: absent })
      clickUnlock()
      await vi.waitFor(() => {
        expect(emitted).toHaveBeenCalledExactlyOnceWith(absent)
        expect(snackOpen).toHaveBeenCalledWith('Aucune composition à déverrouiller', 'OK', { duration: 6000 })
        fixture.detectChanges()
        expect(fixture.nativeElement.querySelector('.event-equipe-tab__unlock')).toBeNull()
      })
      expect(snackOpen).toHaveBeenCalledTimes(1)
    })

    it.each(['unlock', 'refresh'])('ignores the pending %s response after destruction', async (pending) => {
      let finish!: (value: unknown) => void
      const response = new Promise((resolve) => { finish = resolve })
      if (pending === 'unlock') {
        unlockComposition.mockReturnValue(response)
      } else {
        getComposition.mockReturnValue(response)
      }
      clickUnlock()
      if (pending === 'refresh') {
        await vi.waitFor(() => expect(getComposition).toHaveBeenCalledTimes(1))
      }
      fixture.destroy()
      finish(pending === 'unlock'
        ? { ok: false, status: 409, errorMessage: apiError }
        : { ok: true, status: 200, data: draft })
      await response
      // Flush the operation continuation before checking there are no late side effects.
      await Promise.resolve()
      expect(emitted).not.toHaveBeenCalled()
      expect(snackOpen).not.toHaveBeenCalled()
      expect(getComposition).toHaveBeenCalledTimes(pending === 'unlock' ? 0 : 1)
    })

    it('synchronizes a still-locked response and keeps the original conflict visible', async () => {
      const latest = { ...locked, validatedAt: '2026-02-01T00:00:00.000Z' }
      getComposition.mockResolvedValue({ ok: true, status: 200, data: latest })
      clickUnlock()

      await vi.waitFor(() => {
        expect(emitted).toHaveBeenCalledExactlyOnceWith(latest)
        expect(snackOpen).toHaveBeenCalledWith(apiError, 'OK', { duration: 6000 })
        fixture.detectChanges()
        expect(fixture.nativeElement.querySelector('.event-equipe-tab__unlock')).not.toBeNull()
      })
      expect(snackOpen).toHaveBeenCalledTimes(1)
    })

    it.each([0, 403, 500])('keeps the conflict and local state when refresh fails with %s', async (status) => {
      getComposition.mockResolvedValue({ ok: false, status })
      clickUnlock()

      await vi.waitFor(() => {
        expect(getComposition).toHaveBeenCalledTimes(1)
        expect(snackOpen).toHaveBeenCalledWith(apiError, 'OK', { duration: 6000 })
        fixture.detectChanges()
        expect((fixture.nativeElement.querySelector('.event-equipe-tab__unlock') as HTMLButtonElement).disabled).toBe(false)
      })
      expect(emitted).not.toHaveBeenCalled()
      expect(snackOpen).toHaveBeenCalledTimes(1)
    })

    it.each([0, 403, 500])('does not refresh or claim success for an unlock error %s', async (status) => {
      unlockComposition.mockResolvedValue({ ok: false, status, errorMessage: 'Refus' })
      clickUnlock()

      await vi.waitFor(() => {
        expect(snackOpen).toHaveBeenCalledWith('Refus', 'OK', { duration: 6000 })
      })
      expect(getComposition).not.toHaveBeenCalled()
      expect(emitted).not.toHaveBeenCalled()
    })

    it('keeps interactions blocked until reconciliation finishes', async () => {
      let finishRefresh!: (value: unknown) => void
      getComposition.mockReturnValue(new Promise((resolve) => { finishRefresh = resolve }))
      const button = fixture.nativeElement.querySelector('.event-equipe-tab__unlock') as HTMLButtonElement
      button.click()
      // A second click before rendering must also be refused by the handler.
      button.click()
      await vi.waitFor(() => expect(getComposition).toHaveBeenCalledTimes(1))
      fixture.detectChanges()
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__unlock')).toBeNull()
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__busy-overlay')).not.toBeNull()
      expect(unlockComposition).toHaveBeenCalledTimes(1)
      expect(snackOpen).not.toHaveBeenCalled()
      finishRefresh({ ok: true, status: 200, data: draft })
      await vi.waitFor(() => expect(emitted).toHaveBeenCalledWith(draft))
    })

    it.each(['event', 'season'])('ignores a recovery response after navigating to another %s', async (changed) => {
      let finishRefresh!: (value: unknown) => void
      getComposition.mockReturnValue(new Promise((resolve) => { finishRefresh = resolve }))
      clickUnlock()
      await vi.waitFor(() => expect(getComposition).toHaveBeenCalledTimes(1))
      fixture.componentRef.setInput(changed === 'event' ? 'event' : 'seasonId', changed === 'event' ? ev({ id: 'event-2' }) : 'season-2')
      fixture.detectChanges()
      finishRefresh({ ok: true, status: 200, data: draft })
      await vi.waitFor(() => {
        fixture.detectChanges()
        expect((fixture.nativeElement.querySelector('.event-equipe-tab__unlock') as HTMLButtonElement).disabled).toBe(false)
      })
      expect(emitted).not.toHaveBeenCalled()
      expect(snackOpen).not.toHaveBeenCalled()
    })

    it.each(['event', 'season'])('does not start recovery if the %s changes before the unlock response', async (changed) => {
      let finishUnlock!: (value: unknown) => void
      unlockComposition.mockReturnValue(new Promise((resolve) => { finishUnlock = resolve }))
      clickUnlock()
      fixture.componentRef.setInput(changed === 'event' ? 'event' : 'seasonId', changed === 'event' ? ev({ id: 'event-2' }) : 'season-2')
      fixture.detectChanges()
      finishUnlock({ ok: false, status: 409, errorMessage: apiError })
      await vi.waitFor(() => {
        fixture.detectChanges()
        expect((fixture.nativeElement.querySelector('.event-equipe-tab__unlock') as HTMLButtonElement).disabled).toBe(false)
      })
      expect(getComposition).not.toHaveBeenCalled()
      expect(emitted).not.toHaveBeenCalled()
      expect(snackOpen).not.toHaveBeenCalled()
    })
  })

  it('opens participation modal on own slot when locked for member', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-me',
            participantDisplayName: 'Moi',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-other',
            participantDisplayName: 'Autre',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Moi')
    })

    const slotBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row--participation .event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    expect(slotBtn).not.toBeNull()
    slotBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalled()
    })
  })

  it('opens the outstanding workshop wish from a confirmation link', async () => {
    fixture.componentRef.setInput('event', {
      ...workshop, roleSlots: { coach: 1, player: 1 }, roleCapacities: { coach: 1, player: 5 },
    })
    getComposition.mockResolvedValue({ ok: true, data: {
      visibility: 'validated', validatedAt: '2026-01-01T00:00:00Z', viewerParticipantIds: ['p-1'],
      slots: [
        { ...workshopSlot, roleKey: 'coach', participationStatus: 'confirmed' },
        { ...workshopSlot, slotIndex: 3 },
      ],
    } })
    fixture.componentRef.setInput('showConfirmPending', true)
    fixture.detectChanges()
    await vi.waitFor(() => expect(dialogOpen).toHaveBeenCalledTimes(1))
    expect(dialogOpen.mock.calls[0][1].data).toMatchObject({ roleKey: 'player', currentStatus: 'pending' })
  })

  it('auto-opens participation modal when showConfirmPending and own assigned slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-me',
            participantDisplayName: 'Moi',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('showConfirmPending', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalled()
    })
  })

  it('auto-opens participation modal when showConfirmPending and own confirmed slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-me',
            participantDisplayName: 'Moi',
            participationStatus: 'confirmed',
          },
        ],
      },
    })
    fixture.componentRef.setInput('showConfirmPending', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalled()
    })
  })

  it('opens proxy participation modal when organizer taps foreign unlocked draft slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        viewerParticipantIds: ['p-organizer'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-organizer',
            participantDisplayName: 'Organisateur',
            participationStatus: 'confirmed',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-other',
            participantDisplayName: 'Autre membre',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Autre membre')
    })

    const rows = fixture.nativeElement.querySelectorAll('.event-equipe-tab__row') as NodeListOf<HTMLElement>
    const foreignRow = [...rows].find((row) => row.textContent?.includes('Autre membre'))
    expect(foreignRow).toBeDefined()
    const foreignBtn = foreignRow!.querySelector('.event-equipe-tab__row-hit') as HTMLButtonElement
    foreignBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            mode: 'proxy',
            assigneeDisplayName: 'Autre membre',
          }),
        }),
      )
    })
  })

  it('opens self participation modal when organizer taps own linked unlocked draft slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        viewerParticipantIds: ['p-organizer'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-organizer',
            participantDisplayName: 'Organisateur',
            participationStatus: 'confirmed',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-other',
            participantDisplayName: 'Autre membre',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Organisateur')
    })

    const rows = fixture.nativeElement.querySelectorAll('.event-equipe-tab__row') as NodeListOf<HTMLElement>
    const ownRow = [...rows].find((row) => row.textContent?.includes('Organisateur'))
    expect(ownRow).toBeDefined()
    const ownBtn = ownRow!.querySelector('.event-equipe-tab__row-hit') as HTMLButtonElement
    ownBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            mode: 'self',
          }),
        }),
      )
    })
  })

  it('opens proxy participation modal when organizer taps foreign locked slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-organizer'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-organizer',
            participantDisplayName: 'Organisateur',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-other',
            participantDisplayName: 'Autre membre',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Autre membre')
    })

    const rows = fixture.nativeElement.querySelectorAll('.event-equipe-tab__row') as NodeListOf<HTMLElement>
    const foreignRow = [...rows].find((row) => row.textContent?.includes('Autre membre'))
    expect(foreignRow).toBeDefined()
    const foreignBtn = foreignRow!.querySelector('.event-equipe-tab__row-hit') as HTMLButtonElement
    foreignBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            mode: 'proxy',
            assigneeDisplayName: 'Autre membre',
          }),
        }),
      )
    })
  })

  it('shows proxy decline confirm copy referencing assignee name', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-organizer'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-organizer',
            participantDisplayName: 'Organisateur',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-other',
            participantDisplayName: 'Autre membre',
            participationStatus: 'pending',
          },
        ],
      },
    })
    updateSlotParticipation.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-organizer'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-organizer',
            participantDisplayName: 'Organisateur',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Autre membre')
    })

    const rows = fixture.nativeElement.querySelectorAll('.event-equipe-tab__row') as NodeListOf<HTMLElement>
    const foreignRow = [...rows].find((row) => row.textContent?.includes('Autre membre'))
    const foreignBtn = foreignRow!.querySelector('.event-equipe-tab__row-hit') as HTMLButtonElement
    foreignBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledTimes(1)
    })

    dialogAfterClosed.next({ status: 'declined' })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledTimes(2)
    })
    const confirmCall = dialogOpen.mock.calls[1]
    expect(confirmCall[1]).toEqual(
      expect.objectContaining({
        data: expect.objectContaining({
          message: 'Confirmer la déclinaison de Autre membre pour ce rôle ?',
        }),
      }),
    )

    dialogAfterClosed.next(true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(updateSlotParticipation).toHaveBeenCalledWith(
        'season-1',
        'event-1',
        'player',
        1,
        'declined',
        undefined,
      )
      expect(snackOpen).toHaveBeenCalledWith('Déclinaison enregistrée.', 'OK', { duration: 4000 })
    })
  })

  it('shows proxy désistement confirm copy and toast for confirmed slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-organizer'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-organizer',
            participantDisplayName: 'Organisateur',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-other',
            participantDisplayName: 'Autre membre',
            participationStatus: 'confirmed',
          },
        ],
      },
    })
    updateSlotParticipation.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-organizer'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-organizer',
            participantDisplayName: 'Organisateur',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Autre membre')
    })

    const rows = fixture.nativeElement.querySelectorAll('.event-equipe-tab__row') as NodeListOf<HTMLElement>
    const foreignRow = [...rows].find((row) => row.textContent?.includes('Autre membre'))
    const foreignBtn = foreignRow!.querySelector('.event-equipe-tab__row-hit') as HTMLButtonElement
    foreignBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledTimes(1)
    })

    dialogAfterClosed.next({ status: 'declined' })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledTimes(2)
    })
    const confirmCall = dialogOpen.mock.calls[1]
    expect(confirmCall[1]).toEqual(
      expect.objectContaining({
        data: expect.objectContaining({
          message: 'Confirmer le désistement de Autre membre pour ce rôle ?',
        }),
      }),
    )

    dialogAfterClosed.next(true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(updateSlotParticipation).toHaveBeenCalledWith(
        'season-1',
        'event-1',
        'player',
        1,
        'declined',
        undefined,
      )
      expect(snackOpen).toHaveBeenCalledWith('Désistement enregistré.', 'OK', { duration: 4000 })
    })
  })

  it('shows déclinaison success toast after self decline from pending', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-me',
            participantDisplayName: 'Moi',
            participationStatus: 'pending',
          },
        ],
      },
    })
    updateSlotParticipation.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [],
      },
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Moi')
    })

    const slotBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row--participation .event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    slotBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledTimes(1)
    })

    dialogAfterClosed.next({ status: 'declined' })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledTimes(2)
    })

    dialogAfterClosed.next(true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(snackOpen).toHaveBeenCalledWith('Déclinaison enregistrée.', 'OK', { duration: 4000 })
    })
  })

  it('shows désistement success toast after self decline from confirmed', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-me',
            participantDisplayName: 'Moi',
            participationStatus: 'confirmed',
          },
        ],
      },
    })
    updateSlotParticipation.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [],
      },
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Moi')
    })

    const slotBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row--participation .event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    slotBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledTimes(1)
    })

    dialogAfterClosed.next({ status: 'declined' })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalledTimes(2)
    })

    dialogAfterClosed.next(true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(snackOpen).toHaveBeenCalledWith('Désistement enregistré.', 'OK', { duration: 4000 })
    })
  })

  it('shows feedback when tapping another participant slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-me',
            participantDisplayName: 'Moi',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-other',
            participantDisplayName: 'Autre',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Autre')
    })

    const readonlyBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row-hit--readonly',
    ) as HTMLButtonElement
    readonlyBtn.click()
    fixture.detectChanges()

    expect(snackOpen).toHaveBeenCalledWith(
      'Vous ne pouvez confirmer que votre propre participation.',
      'OK',
      { duration: 4000 },
    )
  })

  it('shows declined badge and toggles list', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [],
        declines: [
          {
            id: 'decline-1',
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            roleKey: 'player',
            slotIndex: 0,
            declinedAt: '2026-01-02T00:00:00.000Z',
          },
        ],
      },
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('1 retrait')
    })

    const badge = fixture.nativeElement.querySelector(
      '.event-equipe-tab__declines-badge',
    ) as HTMLButtonElement
    badge.click()
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toContain('Retraits de la compo')
    expect(fixture.nativeElement.textContent).toContain('Alice')
    expect(
      fixture.nativeElement.querySelector('.event-equipe-tab__row--declined'),
    ).not.toBeNull()
  })

  it('applies confirmed row styling class', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Confirmé',
            participationStatus: 'confirmed',
          },
        ],
      },
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('.event-equipe-tab__row--confirmed'),
      ).not.toBeNull()
    })
  })

  it('submits participation and emits compositionPublished', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-me',
            participantDisplayName: 'Moi',
            participationStatus: 'pending',
          },
        ],
      },
    })
    updateSlotParticipation.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        viewerParticipantIds: ['p-me'],
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-me',
            participantDisplayName: 'Moi',
            participationStatus: 'confirmed',
          },
        ],
      },
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__row-hit')).not.toBeNull()
    })

    const emitted = vi.fn()
    fixture.componentInstance.compositionPublished.subscribe(emitted)

    const slotBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    slotBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalled()
    })

    dialogAfterClosed.next({ status: 'confirmed' })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(updateSlotParticipation).toHaveBeenCalledWith(
        'season-1',
        'event-1',
        'player',
        0,
        'confirmed',
        undefined,
      )
      expect(emitted).toHaveBeenCalled()
    })
  })

  it('shows status badge in équipe tab on validated pending composition', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Pending Player',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Other',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__status')).not.toBeNull()
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-status-badge"]')?.textContent,
      ).toContain('Confirmations en cours')
      expect(fixture.nativeElement.textContent).toContain('Annoncer la compo')
    })
  })

  it('shows Compléter and calls fillEmpty draw when locked with empty slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Occupé',
            participationStatus: 'pending',
          },
        ],
      },
    })
    drawComposition.mockResolvedValue({
      ok: true,
      data: {
        composition: {
          publishedAt: null,
          validatedAt: '2026-01-01T00:00:00.000Z',
          visibility: 'validated',
          slots: [
            {
              roleKey: 'player',
              slotIndex: 0,
              participantId: 'p-1',
              participantDisplayName: 'Occupé',
              participationStatus: 'pending',
            },
            {
              roleKey: 'player',
              slotIndex: 1,
              participantId: 'p-2',
              participantDisplayName: 'Nouveau',
              participationStatus: 'pending',
            },
          ],
        },
        steps: [],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Compléter')
    })

    const fillBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__fill',
    ) as HTMLButtonElement
    fillBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(drawComposition).toHaveBeenCalledWith('season-1', 'event-1', 'fillEmpty', null)
    })
  })

  it('opens picker on empty locked slot and keeps participation modal on filled slot', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-filled',
            participantDisplayName: 'Rempli',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__row--gap-empty')).not.toBeNull()
    })

    const gapBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row--gap-empty .event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    gapBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(getCompositionCandidates).toHaveBeenCalled()
      expect(dialogOpen).toHaveBeenCalled()
    })

    dialogOpen.mockClear()
    getCompositionCandidates.mockClear()

    const filledBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row--filled .event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    filledBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalled()
      expect(getCompositionCandidates).not.toHaveBeenCalled()
      const lastCall = dialogOpen.mock.calls.at(-1)?.[1] as { data?: { mode?: string } } | undefined
      expect(lastCall?.data?.mode).toBe('proxy')
    })
  })

  it('shows restore control only for organizer when empty role slot exists', async () => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Occupé',
            participationStatus: 'pending',
          },
        ],
        declines: [
          {
            id: 'decline-restore',
            participantId: 'p-declined',
            participantDisplayName: 'Décliné',
            roleKey: 'player',
            slotIndex: 1,
            declinedAt: '2026-01-02T00:00:00.000Z',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('1 retrait')
    })

    const badge = fixture.nativeElement.querySelector(
      '.event-equipe-tab__declines-badge',
    ) as HTMLButtonElement
    badge.click()
    fixture.detectChanges()

    expect(
      fixture.nativeElement.querySelector('.event-equipe-tab__declines-restore'),
    ).not.toBeNull()
    expect(fixture.nativeElement.textContent).toContain('(ne comptent pas dans la composition)')

    restoreDeclinedParticipant.mockResolvedValue({ ok: true, data: {
      publishedAt: null, validatedAt: '2026-01-01T00:00:00Z', visibility: 'validated', slots: [],
    } })
    await fixture.componentInstance['restoreDecline']('decline-restore')
    expect(captureMutation).toHaveBeenCalledWith(expect.anything(), {
      action: 'slot', outcome: 'succeeded', operation: 'restore_slot',
    })

    fixture.componentRef.setInput('canManageComposition', false)
    fixture.detectChanges()

    expect(
      fixture.nativeElement.querySelector('.event-equipe-tab__declines-restore'),
    ).toBeNull()
  })

  it('shows tab busy overlay while validating', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Busy',
            participationStatus: 'pending',
          },
        ],
      },
    })
    let resolveValidate!: (value: unknown) => void
    validateComposition.mockReturnValue(
      new Promise((resolve) => {
        resolveValidate = resolve
      }),
    )
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Publier')
    })

    const btn = fixture.nativeElement.querySelector('.event-equipe-tab__publish') as HTMLButtonElement
    btn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__busy-overlay')).not.toBeNull()
      expect(fixture.nativeElement.querySelector('.event-equipe-tab')?.getAttribute('aria-busy')).toBe(
        'true',
      )
    })

    resolveValidate({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Busy',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__busy-overlay')).toBeNull()
    })
  })

  it('styles unlock as Material outlined button while announce is primary', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Locked',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Autre',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Déverrouiller')
    })

    const unlockBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__unlock',
    ) as HTMLButtonElement
    expect(unlockBtn.classList.contains('mat-mdc-outlined-button')).toBe(true)

    const announcePrimary = fixture.nativeElement.querySelector(
      '[data-testid="composition-action-primary"][data-action="announce"]',
    ) as HTMLButtonElement
    expect(announcePrimary).not.toBeNull()
    expect(announcePrimary.classList.contains('mat-mdc-unelevated-button')).toBe(true)
  })

  it('uses Material filled button for primary publish on draft', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Ready',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Publier')
    })

    const publishBtn = fixture.nativeElement.querySelector(
      '[data-testid="composition-action-primary"][data-action="publish"]',
    ) as HTMLButtonElement
    expect(publishBtn.classList.contains('mat-mdc-unelevated-button')).toBe(true)

    const drawBtn = fixture.nativeElement.querySelector(
      '[data-testid="composition-action-draw"]',
    ) as HTMLButtonElement
    expect(drawBtn.classList.contains('mat-mdc-outlined-button')).toBe(true)

    expect(
      fixture.nativeElement.querySelector('[data-testid="composition-actions-toolbar"]'),
    ).not.toBeNull()
  })

  it('keeps manual selection available without draw or probability controls', async () => {
    fixture.componentRef.setInput('event', ev({ drawAllowed: false, eventNature: 'STAGE' }))
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelector('[data-action="draw"]')).toBeNull()
    expect(el.querySelector('[data-testid="composition-action-draw"]')).toBeNull()
    expect(el.querySelector('[data-testid="composition-role-pool-trigger"]')).toBeNull()
    expect(el.querySelector('[data-testid="composition-draw-formula-menu"]')).toBeNull()
    expect(getEffectiveDrawPolicy).not.toHaveBeenCalled()
    const slot = el.querySelector<HTMLButtonElement>('[data-slot-key="player:0"]')
    expect(slot).not.toBeNull()
    expect(slot?.disabled).toBe(false)
    slot?.click()
    await vi.waitFor(() => expect(getCompositionCandidates).toHaveBeenCalled())
    expect(drawComposition).not.toHaveBeenCalled()
  })

  it('uses Material filled button for empty composition draw primary', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Tirer au sort')
    })

    const drawBtn = fixture.nativeElement.querySelector(
      '[data-testid="composition-action-primary"][data-action="draw"]',
    ) as HTMLButtonElement
    expect(drawBtn.classList.contains('mat-mdc-unelevated-button')).toBe(true)
  })

  it('does not render inline manager guideline in équipe tab body', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Ready',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain(
        'Prêt ? Publiez pour valider la composition et l’annoncer.',
      )
    })

    expect(fixture.nativeElement.querySelector('.event-equipe-tab__slots-guideline')).toBeNull()
    expect(fixture.nativeElement.querySelector('.event-equipe-tab__manual-hint')).toBeNull()
  })

  it('shows draw preparing panel while HTTP request is in flight', async () => {
    let resolveDraw!: (value: unknown) => void
    drawComposition.mockReturnValue(
      new Promise((resolve) => {
        resolveDraw = resolve
      }),
    )
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Tirer au sort')
    })

    const drawBtn = fixture.nativeElement.querySelector('.event-equipe-tab__draw') as HTMLButtonElement
    drawBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(drawComposition).toHaveBeenCalled()
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__busy-overlay')).toBeNull()
      expect(fixture.nativeElement.textContent).toContain('Nous préparons le tirage au sort')
    })

    resolveDraw({
      ok: true,
      data: {
        composition: { publishedAt: null, validatedAt: null, visibility: 'organizerDraft', slots: [] },
        steps: [],
      },
    })
    fixture.detectChanges()
  })

  it('does not show busy overlay during draw animation', async () => {
    drawComposition.mockResolvedValue({
      ok: true,
      data: {
        composition: {
          publishedAt: null,
          validatedAt: null,
          visibility: 'organizerDraft',
          slots: [
            {
              roleKey: 'player',
              slotIndex: 0,
              participantId: 'p-drawn',
              participantDisplayName: 'Drawn',
              participationStatus: 'pending',
            },
          ],
        },
        steps: [
          {
            roleKey: 'player',
            slotIndex: 0,
            candidates: [{ participantId: 'p-drawn', displayName: 'Drawn', chancePercent: 100, weight: 1 }],
            selectedParticipantId: 'p-drawn',
            randomValue: 0.5,
            totalWeight: 1,
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Tirer au sort')
    })

    const drawBtn = fixture.nativeElement.querySelector('.event-equipe-tab__draw') as HTMLButtonElement
    drawBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(drawComposition).toHaveBeenCalled()
      expect(fixture.nativeElement.querySelector('app-composition-draw-animation')).not.toBeNull()
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__busy-overlay')).toBeNull()
      expect(fixture.nativeElement.querySelector('.event-equipe-tab')?.getAttribute('aria-busy')).not.toBe(
        'true',
      )
    })
  })

  it('reveals slot in grid when a draw step animation finishes', async () => {
    drawComposition.mockResolvedValue({
      ok: true,
      data: {
        composition: {
          publishedAt: null,
          validatedAt: null,
          visibility: 'organizerDraft',
          slots: [
            {
              roleKey: 'player',
              slotIndex: 0,
              participantId: 'p-drawn',
              participantDisplayName: 'Drawn',
              participantGender: 'female',
              participantAvatarUrl: '/v1/users/u-1/avatar?v=1',
              participationStatus: 'pending',
            },
          ],
        },
        steps: [
          {
            roleKey: 'player',
            slotIndex: 0,
            candidates: [
              {
                participantId: 'p-drawn',
                displayName: 'Drawn',
                chancePercent: 100,
                weight: 1,
                gender: 'female',
              },
            ],
            selectedParticipantId: 'p-drawn',
            randomValue: 0.5,
            totalWeight: 1,
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Tirer au sort')
    })

    const drawBtn = fixture.nativeElement.querySelector('.event-equipe-tab__draw') as HTMLButtonElement
    drawBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(drawComposition).toHaveBeenCalled()
    })

    expect(fixture.nativeElement.textContent).not.toContain('Drawn')

    ;(fixture.componentInstance as unknown as { onDrawStepFinished(): void }).onDrawStepFinished()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Drawn')
    })

    const avatar = fixture.nativeElement.querySelector(
      'app-user-avatar.event-equipe-tab__avatar',
    ) as HTMLElement
    expect(avatar.classList.contains('user-avatar--tone-female')).toBe(true)
  })

  it('does not refetch composition after draw animation completes', async () => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    drawComposition.mockResolvedValue({
      ok: true,
      data: {
        composition: {
          publishedAt: null,
          validatedAt: null,
          visibility: 'organizerDraft',
          slots: [
            {
              roleKey: 'player',
              slotIndex: 0,
              participantId: 'p-drawn',
              participantDisplayName: 'Drawn',
              participationStatus: 'pending',
            },
          ],
        },
        steps: [
          {
            roleKey: 'player',
            slotIndex: 0,
            candidates: [],
            selectedParticipantId: 'p-drawn',
            randomValue: 0.5,
            totalWeight: 1,
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Tirer au sort')
    })

    const drawBtn = fixture.nativeElement.querySelector('.event-equipe-tab__draw') as HTMLButtonElement
    drawBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(drawComposition).toHaveBeenCalled()
    })

    expect(getComposition).toHaveBeenCalledTimes(1)
    expect(captureMutation).toHaveBeenCalledWith(expect.anything(), { action: 'draw_execute', outcome: 'succeeded' })
    expect(captureMutation).toHaveBeenCalledTimes(1)
    getComposition.mockClear()

    ;(fixture.componentInstance as unknown as { onDrawStepFinished(): void }).onDrawStepFinished()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Drawn')
      expect(getComposition).not.toHaveBeenCalled()
      expect(captureMutation).toHaveBeenCalledTimes(1)
    })
  })

  const consecutiveWarning = {
    previousEventId: 'evt-prev',
    previousEventTitle: 'Cabaret du 12',
    previousEventStartsAt: '2026-06-05T17:00:00.000Z',
  }

  it('shows consecutive-show warning trigger with short label and tooltip copy for organizer', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participationStatus: 'pending',
            consecutiveShowWarning: consecutiveWarning,
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      const trigger = fixture.nativeElement.querySelector(
        '.event-equipe-tab__consecutive-warning-trigger',
      ) as HTMLButtonElement
      expect(trigger).toBeTruthy()
      expect(trigger.textContent).toContain('Joue deux fois de suite')
      expect(trigger.querySelector('mat-icon')?.textContent?.trim()).toBe('warning_amber')
      const ariaLabel = trigger.getAttribute('aria-label') ?? ''
      expect(ariaLabel).toContain('Joue deux fois de suite')
      expect(ariaLabel).toContain('Cabaret du 12')
      expect(ariaLabel).toContain('05/06')
      expect(trigger.getAttribute('mattooltiptouchgestures')).toBe('on')
    })
  })

  it('toggles consecutive warning tooltip on tap without bubbling', () => {
    const stopPropagation = vi.fn()
    const toggle = vi.fn()
    const event = { stopPropagation } as unknown as MouseEvent
    const tooltip = { toggle }

    ;(
      fixture.componentInstance as unknown as {
        onConsecutiveWarningClick(event: MouseEvent, tooltip: { toggle(): void }): void
      }
    ).onConsecutiveWarningClick(event, tooltip)

    expect(stopPropagation).toHaveBeenCalled()
    expect(toggle).toHaveBeenCalled()
  })

  it('shows multi-role warning trigger with short label and tooltip copy for organizer', async () => {
    fixture.componentRef.setInput(
      'event',
      ev({ roleSlots: { ...emptyRoleSlots(), player: 1, dj: 1 } }),
    )
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Patrice',
            participantGender: 'male',
            participationStatus: 'pending',
            multiRoleOnEventWarning: { otherRoleKeys: ['dj'] },
          },
          {
            roleKey: 'dj',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Patrice',
            participantGender: 'male',
            participationStatus: 'pending',
            multiRoleOnEventWarning: { otherRoleKeys: ['player'] },
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      const triggers = fixture.nativeElement.querySelectorAll(
        '.event-equipe-tab__multi-role-warning-trigger',
      )
      expect(triggers.length).toBe(2)
      const texts = [...triggers].map((el: Element) => el.textContent ?? '')
      expect(texts.every((t) => t.includes('Deux rôles le même soir'))).toBe(true)
      const djRowTrigger = triggers[0] as HTMLButtonElement
      expect(djRowTrigger.getAttribute('aria-label')).toBe(
        'Patrice est également Comédien dans cette compo.',
      )
    })
  })

  it('hides consecutive-show hint when API omits warning', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('.event-equipe-tab__consecutive-warning-trigger'),
      ).toBeNull()
    })
  })

  it('removes consecutive-show hint after slot clear', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participationStatus: 'pending',
            consecutiveShowWarning: consecutiveWarning,
          },
        ],
      },
    })
    assignCompositionSlot.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: null,
            participantDisplayName: null,
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('.event-equipe-tab__consecutive-warning-trigger'),
      ).toBeTruthy()
    })

    const clearBtn = fixture.nativeElement.querySelector(
      '.event-equipe-tab__clear',
    ) as HTMLButtonElement
    clearBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('.event-equipe-tab__consecutive-warning-trigger'),
      ).toBeNull()
    })
  })

  it('places consecutive warning below slot name and outside slot button at 375px width', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participationStatus: 'pending',
            consecutiveShowWarning: {
              ...consecutiveWarning,
              previousEventTitle:
                'Spectacle au titre très long pour vérifier la troncature sur mobile',
            },
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    Object.defineProperty(fixture.nativeElement, 'clientWidth', {
      configurable: true,
      value: 375,
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      const slotButton = fixture.nativeElement.querySelector(
        '.event-equipe-tab__row-hit',
      ) as HTMLElement
      const trigger = fixture.nativeElement.querySelector(
        '.event-equipe-tab__consecutive-warning-trigger',
      ) as HTMLElement
      expect(slotButton).toBeTruthy()
      expect(trigger).toBeTruthy()
      expect(slotButton.contains(trigger)).toBe(false)
      const slotRect = slotButton.getBoundingClientRect()
      const triggerRect = trigger.getBoundingClientRect()
      expect(triggerRect.top).toBeGreaterThanOrEqual(slotRect.bottom - 2)
    })
  })

  it('shows gender parity indicator for organizer when all player slots have known genders', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participantGender: 'female',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participantGender: 'male',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 2,
            participantId: 'p-3',
            participantDisplayName: 'Claire',
            participantGender: 'female',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 3,
            participantId: 'p-4',
            participantDisplayName: 'David',
            participantGender: 'male',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 4,
            participantId: 'p-5',
            participantDisplayName: 'Eric',
            participantGender: 'male',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput(
      'event',
      ev({ roleSlots: { ...emptyRoleSlots(), player: 5 } }),
    )
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      const indicator = fixture.nativeElement.querySelector(
        '[data-testid="composition-gender-parity-indicator"]',
      ) as HTMLElement
      expect(indicator).toBeTruthy()
      expect(indicator.closest('.event-equipe-tab__parity-row')).toBeTruthy()
      expect(indicator.closest('.event-equipe-tab__grid')).toBeNull()
      expect(indicator.textContent).toContain('Mixité acceptable')
      expect(indicator.classList.contains('event-equipe-tab__parity--acceptable')).toBe(true)
      expect(indicator.getAttribute('aria-label')).toBe('Mixité acceptable — 2 F · 3 H')
    })
  })

  it('shows bon gender parity score for balanced 2F2H composition', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participantGender: 'female',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participantGender: 'male',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 2,
            participantId: 'p-3',
            participantDisplayName: 'Claire',
            participantGender: 'female',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 3,
            participantId: 'p-4',
            participantDisplayName: 'David',
            participantGender: 'male',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput(
      'event',
      ev({ roleSlots: { ...emptyRoleSlots(), player: 4 } }),
    )
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      const indicator = fixture.nativeElement.querySelector(
        '[data-testid="composition-gender-parity-indicator"]',
      ) as HTMLElement
      expect(indicator).toBeTruthy()
      expect(indicator.textContent).toContain('Mixité équilibrée')
      expect(indicator.classList.contains('event-equipe-tab__parity--bon')).toBe(true)
      expect(indicator.getAttribute('aria-label')).toBe('Mixité équilibrée — 2 F · 2 H')
    })
  })

  it('shows faible gender parity score for skewed 1F4H composition', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participantGender: 'female',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participantGender: 'male',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 2,
            participantId: 'p-3',
            participantDisplayName: 'Claire',
            participantGender: 'male',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 3,
            participantId: 'p-4',
            participantDisplayName: 'David',
            participantGender: 'male',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 4,
            participantId: 'p-5',
            participantDisplayName: 'Eric',
            participantGender: 'male',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput(
      'event',
      ev({ roleSlots: { ...emptyRoleSlots(), player: 5 } }),
    )
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      const indicator = fixture.nativeElement.querySelector(
        '[data-testid="composition-gender-parity-indicator"]',
      ) as HTMLElement
      expect(indicator).toBeTruthy()
      expect(indicator.textContent).toContain('Mixité faible')
      expect(indicator.classList.contains('event-equipe-tab__parity--faible')).toBe(true)
      expect(indicator.getAttribute('aria-label')).toBe('Mixité faible — 1 F · 4 H')
    })
  })

  it('hides gender parity indicator when fewer than two known-gender players are filled', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participantGender: 'female',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput(
      'event',
      ev({ roleSlots: { ...emptyRoleSlots(), player: 2 } }),
    )
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Alice')
    })
    expect(
      fixture.nativeElement.querySelector('[data-testid="composition-gender-parity-indicator"]'),
    ).toBeNull()
  })

  it('hides gender parity indicator while draw is in progress', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participantGender: 'female',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participantGender: 'male',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput(
      'event',
      ev({ roleSlots: { ...emptyRoleSlots(), player: 2 } }),
    )
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-gender-parity-indicator"]'),
      ).toBeTruthy()
    })

    ;(fixture.componentInstance as unknown as { drawing: { set: (v: boolean) => void } }).drawing.set(
      true,
    )
    fixture.detectChanges()

    expect(
      fixture.nativeElement.querySelector('[data-testid="composition-gender-parity-indicator"]'),
    ).toBeNull()
  })

  it('hides gender parity indicator when a filled player has unknown gender', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: null,
        visibility: 'organizerDraft',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participantGender: 'female',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participantGender: 'non_specified',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Alice')
    })
    expect(
      fixture.nativeElement.querySelector('[data-testid="composition-gender-parity-indicator"]'),
    ).toBeNull()
  })

  it('hides gender parity indicator for member without canManageComposition', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Alice',
            participantGender: 'female',
            participationStatus: 'pending',
          },
          {
            roleKey: 'player',
            slotIndex: 1,
            participantId: 'p-2',
            participantDisplayName: 'Bob',
            participantGender: 'male',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', false)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Alice')
    })
    expect(
      fixture.nativeElement.querySelector('[data-testid="composition-gender-parity-indicator"]'),
    ).toBeNull()
  })

  it('opens pool preview on role pill click without opening slot picker', async () => {
    const captureMutation = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureCompositionMutation')
    getPoolPreview.mockResolvedValue({
      ok: true,
      data: {
        roleKey: 'player',
        requiredCount: 2,
        segments: [
          {
            participantId: 'p-2',
            displayName: 'Bob',
            chancePercent: 50,
            weight: 1,
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-role-pool-trigger"]'),
      ).toBeTruthy()
    })

    const roleBtn = fixture.nativeElement.querySelector(
      '[data-testid="composition-role-pool-trigger"]',
    ) as HTMLButtonElement
    roleBtn.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(getPoolPreview).toHaveBeenCalledWith('season-1', 'event-1', 'player', null)
      expect(captureMutation).toHaveBeenCalledWith(expect.anything(), { action: 'draw_preview', outcome: 'succeeded' })
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-pool-preview"]'),
      ).toBeTruthy()
    })
    expect(dialogOpen).not.toHaveBeenCalled()
    fixture.componentRef.setInput('event', ev({ drawAllowed: false }))
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[data-testid="composition-pool-preview"]')).toBeNull()
    fixture.componentRef.setInput('event', ev())
    fixture.detectChanges()


    const rowHit = fixture.nativeElement.querySelector(
      '.event-equipe-tab__row-hit',
    ) as HTMLButtonElement
    rowHit.click()
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(dialogOpen).toHaveBeenCalled()
    })
  })

  it('maps every Équipe chance trigger to its literal bounded entry point', async () => {
    fixture.componentRef.setInput('canManageComposition', true)
    fixture.componentRef.setInput('actorScope', 'event_organizer')
    const open = vi.spyOn(TestBed.inject(ChanceBreakdownService), 'open').mockResolvedValue()
    const component = fixture.componentInstance as any
    component.composition.set({
      publishedAt: null,
      validatedAt: null,
      visibility: 'organizerDraft',
      slots: [{ roleKey: 'player', slotIndex: 0, participantId: 'p-existing' }],
      viewerParticipantIds: [],
    })
    component.poolPreviewRoleKey.set('player')
    component.drawSteps.set([{
      roleKey: 'player', slotIndex: 0, candidates: [], selectedParticipantId: null,
      randomValue: null, totalWeight: 0,
    }])

    await component.onPoolPreviewSegmentTap({ participantId: 'p-preview', chancePercent: 50 })
    await component.onDrawSegmentTap({ participantId: 'p-draw', chancePercent: 50 })
    await component.openSlotChanceBreakdown(new Event('click'), {
      roleKey: 'player', slotIndex: 0,
      slot: { participantId: 'p-slot', chancePercent: 50 },
    })

    expect(open).toHaveBeenNthCalledWith(1, expect.objectContaining({
      entryPoint: 'equipe_pool_preview',
      analyticsContext: expect.objectContaining({ actor_scope: 'event_organizer' }),
    }))
    expect(open).toHaveBeenNthCalledWith(2, expect.objectContaining({
      entryPoint: 'equipe_draw_step',
      analyticsContext: expect.objectContaining({ actor_scope: 'event_organizer' }),
    }))
    expect(open).toHaveBeenNthCalledWith(3, expect.objectContaining({
      entryPoint: 'equipe_slot_chance',
      analyticsContext: expect.objectContaining({ actor_scope: 'event_organizer' }),
    }))
    for (const [request] of open.mock.calls) {
      expect(request.analyticsContext).not.toHaveProperty('participantId')
      expect(request.analyticsContext).not.toHaveProperty('formulaId')
    }
  })

  it('hides Compléter and gap slot picker for member without canManageComposition', async () => {
    getComposition.mockResolvedValue({
      ok: true,
      data: {
        publishedAt: null,
        validatedAt: '2026-01-01T00:00:00.000Z',
        visibility: 'validated',
        slots: [
          {
            roleKey: 'player',
            slotIndex: 0,
            participantId: 'p-1',
            participantDisplayName: 'Occupé',
            participationStatus: 'pending',
          },
        ],
      },
    })
    fixture.componentRef.setInput('canManageComposition', false)
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__fill')).toBeNull()
      expect(fixture.nativeElement.querySelector('.event-equipe-tab__row--gap-empty')).toBeNull()
    })
  })

  describe('19.21 draw formula choice (E2E-WD unit)', () => {
    it('E2E-WD-02 unit — hides draw formula UI when selectorVisible is false', async () => {
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(getEffectiveDrawPolicy).toHaveBeenCalledWith('season-1', 'event-1')
      })
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-draw-formula-menu"]'),
      ).toBeNull()
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-draw-formula-chip"]'),
      ).toBeNull()
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-actions-overflow"]'),
      ).toBeNull()
    })

    it('E2E-WD-03 unit — hides formula UI when CHOICE allows only one formula', async () => {
      getEffectiveDrawPolicy.mockResolvedValue(
        mockChoicePolicy({
          allowedFormulaIds: ['formula-only'],
          allowedFormulas: [{ id: 'formula-only', name: 'Seule formule' }],
          effectiveFormulaId: 'formula-only',
          effectiveFormulaName: 'Seule formule',
          selectorVisible: false,
        }),
      )
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(fixture.componentInstance['drawPolicyLoading']()).toBe(false)
      })

      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-actions-overflow"]'),
      ).toBeNull()
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-draw-formula-menu"]'),
      ).toBeNull()
    })

    it('E2E-WD-01 unit — shows overflow button for draw formula choice when selectorVisible is true', async () => {
      getEffectiveDrawPolicy.mockResolvedValue(mockChoicePolicy())
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(
          fixture.nativeElement.querySelector('[data-testid="composition-actions-overflow"]'),
        ).not.toBeNull()
      })

      expect(fixture.componentInstance['drawFormulaSelectorVisible']()).toBe(true)
      expect(fixture.componentInstance['allowedDrawFormulas']()).toHaveLength(2)
      expect(fixture.componentInstance['selectedFormulaId']()).toBe('formula-a')
      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-draw-formula-chip"]'),
      ).toBeNull()
    })

    it('E2E-WD-04 unit — draws immediately with selected formulaId when CHOICE policy is active', async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn().mockReturnValue({
          matches: true,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
        }),
      )
      getEffectiveDrawPolicy.mockResolvedValue(mockChoicePolicy())
      drawComposition.mockResolvedValue({
        ok: true,
        data: {
          composition: {
            publishedAt: null,
            validatedAt: null,
            visibility: 'organizerDraft',
            slots: [
              {
                roleKey: 'player',
                slotIndex: 0,
                participantId: 'p-1',
                participantDisplayName: 'Alice',
                participationStatus: 'pending',
              },
            ],
          },
          steps: [],
        },
      })
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(fixture.componentInstance['drawPolicyLoading']()).toBe(false)
        expect(fixture.nativeElement.textContent).toContain('Tirer au sort')
      })

      const drawBtn = fixture.nativeElement.querySelector('.event-equipe-tab__draw') as HTMLButtonElement
      drawBtn.click()
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(drawComposition).toHaveBeenCalledWith(
          'season-1',
          'event-1',
          'full',
          'formula-a',
        )
      })
      expect(dialogOpen).not.toHaveBeenCalled()
      vi.unstubAllGlobals()
    })

    it('E2E-WD-05 unit — reloads pool preview with new formulaId after menu selection', async () => {
      getEffectiveDrawPolicy.mockResolvedValue(mockChoicePolicy())
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(fixture.nativeElement.querySelector('.event-equipe-tab__row-hit')).not.toBeNull()
      })

      const roleBtn = fixture.nativeElement.querySelector(
        '[data-testid="composition-role-pool-trigger"]',
      ) as HTMLButtonElement
      roleBtn.click()
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(getPoolPreview).toHaveBeenCalledWith('season-1', 'event-1', 'player', 'formula-a')
      })

      fixture.componentInstance['selectDrawFormula']('formula-b')
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(getPoolPreview).toHaveBeenCalledWith('season-1', 'event-1', 'player', 'formula-b')
      })
    })

    it('AC1.4 — hides draw formula UI when effective policy GET fails', async () => {
      getEffectiveDrawPolicy.mockResolvedValue({
        ok: false,
        status: 403,
        errorMessage: 'Accès refusé',
      })
      drawComposition.mockResolvedValue({
        ok: true,
        data: {
          composition: {
            publishedAt: null,
            validatedAt: null,
            visibility: 'organizerDraft',
            slots: [],
          },
          steps: [],
        },
      })
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(getEffectiveDrawPolicy).toHaveBeenCalledWith('season-1', 'event-1')
        expect(fixture.componentInstance['drawPolicyLoading']()).toBe(false)
      })

      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-draw-formula-menu"]'),
      ).toBeNull()
      expect(fixture.componentInstance['selectedFormulaId']()).toBeNull()

      const drawBtn = fixture.nativeElement.querySelector('.event-equipe-tab__draw') as HTMLButtonElement
      drawBtn.click()
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(drawComposition).toHaveBeenCalledWith('season-1', 'event-1', 'full', null)
      })
    })

    it('AC4 — sends effectiveFormulaId silently when selectorVisible is false', async () => {
      getEffectiveDrawPolicy.mockResolvedValue(
        mockChoicePolicy({
          resolvedMode: 'MANDATORY',
          allowedFormulaIds: ['formula-mandatory'],
          allowedFormulas: [{ id: 'formula-mandatory', name: 'Équité saison' }],
          effectiveFormulaId: 'formula-mandatory',
          effectiveFormulaName: 'Équité saison',
          selectorVisible: false,
        }),
      )
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(fixture.componentInstance['drawPolicyLoading']()).toBe(false)
      })

      expect(
        fixture.nativeElement.querySelector('[data-testid="composition-actions-overflow"]'),
      ).toBeNull()

      const roleBtn = fixture.nativeElement.querySelector(
        '[data-testid="composition-role-pool-trigger"]',
      ) as HTMLButtonElement
      roleBtn.click()
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(getPoolPreview).toHaveBeenCalledWith(
          'season-1',
          'event-1',
          'player',
          'formula-mandatory',
        )
      })
    })

    it('AC3.7 — renders overflow formula menu structure with section label and check icon', async () => {
      getEffectiveDrawPolicy.mockResolvedValue(mockChoicePolicy())
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(
          fixture.nativeElement.querySelector('[data-testid="composition-actions-overflow"]'),
        ).not.toBeNull()
        expect(fixture.componentInstance['drawPolicyLoading']()).toBe(false)
      })

      const overflowBtn = fixture.nativeElement.querySelector(
        '[data-testid="composition-actions-overflow"]',
      ) as HTMLButtonElement
      overflowBtn.click()
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="composition-draw-formula-menu"]'),
        ).not.toBeNull()
      })

      expect(document.body.textContent).toContain('Formule de tirage')
      expect(
        document.body.querySelector(
          '[data-testid="composition-draw-formula-option-formula-a"]',
        ),
      ).not.toBeNull()
      expect(
        document.body.querySelector(
          '[data-testid="composition-draw-formula-option-formula-b"]',
        ),
      ).not.toBeNull()
      expect(
        document.body
          .querySelector('[data-testid="composition-draw-formula-option-formula-a"]')
          ?.textContent,
      ).toContain('Équité saison')
    })

    it('AC4 — passes activeDrawFormulaId to fillEmpty draw when policy requires formulaId', async () => {
      getEffectiveDrawPolicy.mockResolvedValue(
        mockChoicePolicy({
          resolvedMode: 'MANDATORY',
          allowedFormulaIds: ['formula-mandatory'],
          allowedFormulas: [{ id: 'formula-mandatory', name: 'Équité saison' }],
          effectiveFormulaId: 'formula-mandatory',
          effectiveFormulaName: 'Équité saison',
          selectorVisible: false,
        }),
      )
      getComposition.mockResolvedValue({
        ok: true,
        data: {
          publishedAt: null,
          validatedAt: '2026-01-01T00:00:00.000Z',
          visibility: 'validated',
          slots: [
            {
              roleKey: 'player',
              slotIndex: 0,
              participantId: 'p-1',
              participantDisplayName: 'Occupé',
              participationStatus: 'pending',
            },
          ],
        },
      })
      drawComposition.mockResolvedValue({
        ok: true,
        data: {
          composition: {
            publishedAt: null,
            validatedAt: '2026-01-01T00:00:00.000Z',
            visibility: 'validated',
            slots: [],
          },
          steps: [],
        },
      })
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(fixture.componentInstance['drawPolicyLoading']()).toBe(false)
        expect(fixture.nativeElement.textContent).toContain('Compléter')
      })

      const fillBtn = fixture.nativeElement.querySelector(
        '.event-equipe-tab__fill',
      ) as HTMLButtonElement
      fillBtn.click()
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(drawComposition).toHaveBeenCalledWith(
          'season-1',
          'event-1',
          'fillEmpty',
          'formula-mandatory',
        )
      })
    })

    it('AC3.9 — does not open snackbar when draw formula changes from overflow menu', async () => {
      getEffectiveDrawPolicy.mockResolvedValue(mockChoicePolicy())
      fixture.componentRef.setInput('canManageComposition', true)
      fixture.detectChanges()

      await vi.waitFor(() => {
        expect(fixture.componentInstance['drawPolicyLoading']()).toBe(false)
      })

      fixture.componentInstance['selectDrawFormula']('formula-b')
      fixture.detectChanges()

      expect(snackOpen).not.toHaveBeenCalled()
      expect(fixture.componentInstance['selectedFormulaId']()).toBe('formula-b')
    })
  })
})
