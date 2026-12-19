import { BreakpointObserver } from '@angular/cdk/layout'
import { inject, Injectable } from '@angular/core'
import { MatBottomSheet } from '@angular/material/bottom-sheet'
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { firstValueFrom } from 'rxjs'

import { CompositionApiService } from '../../core/composition/composition-api.service'
import type {
  ChanceBreakdownEntryPoint,
  Fr47EventContext,
} from '../../core/analytics/fr47-event-names'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'
import { ROLE_LABELS, type RoleKey } from '../../core/events/event-types'
import { roleEmoji } from '../event-roles/event-roles'
import { CHANCE_BREAKDOWN_DESKTOP_MEDIA_QUERY } from './chance-breakdown.constants'
import {
  ChanceBreakdownSheet,
  type ChanceBreakdownSheetData,
} from './chance-breakdown-sheet/chance-breakdown-sheet'
import { CompositionOverlayGateService } from './composition-overlay-gate.service'

export interface ChanceBreakdownOpenContext {
  seasonId: string
  eventId: string
  roleKey: string
  participantId: string
  /** Optional draw formula for operational % (story 19.21). */
  formulaId?: string | null
  /** Participant ids linked to the viewer account (for ta/sa copy). */
  viewerParticipantIds?: readonly string[]
  /** Optional banner above waterfall (e.g. draw animation step). */
  stepBanner?: string | null
  /** Rebuilt by ProductAnalyticsService before capture; never a candidate context. */
  analyticsContext?: Fr47EventContext
  entryPoint?: ChanceBreakdownEntryPoint
}

@Injectable({ providedIn: 'root' })
export class ChanceBreakdownService {
  private readonly bottomSheet = inject(MatBottomSheet)
  private readonly dialog = inject(MatDialog)
  private readonly breakpointObserver = inject(BreakpointObserver)
  private readonly compositionApi = inject(CompositionApiService)
  private readonly snack = inject(MatSnackBar)
  private readonly overlayGate = inject(CompositionOverlayGateService)
  private readonly analytics = inject(ProductAnalyticsService)

  isDesktopViewport(): boolean {
    return this.breakpointObserver.isMatched(CHANCE_BREAKDOWN_DESKTOP_MEDIA_QUERY)
  }

  roleHeaderLabel(roleKey: string): string {
    const key = roleKey as RoleKey
    const emoji = roleEmoji(key)
    const label = ROLE_LABELS[key] ?? roleKey
    return `${emoji} ${label}`
  }

  async open(context: ChanceBreakdownOpenContext): Promise<void> {
    if (!this.overlayGate.tryAcquireBreakdown()) {
      this.snack.open('Une fiche est déjà ouverte.', 'OK', { duration: 3000 })
      return
    }
    const isDesktop = this.isDesktopViewport()
    try {
      const result = await this.compositionApi.getChanceBreakdown(
        context.seasonId,
        context.eventId,
        context.roleKey,
        context.participantId,
        context.formulaId,
      )
      if (!result.ok || !result.data) {
        this.snack.open(
          result.errorMessage ?? 'Impossible d’afficher le détail de la cote.',
          'OK',
          { duration: 6000 },
        )
        return
      }
      const sheetData: ChanceBreakdownSheetData = {
        seasonId: context.seasonId,
        eventId: context.eventId,
        roleKey: context.roleKey,
        roleHeaderLabel: result.data.roleDefinition ? `${roleEmoji(context.roleKey as RoleKey, { [context.roleKey]: result.data.roleDefinition })} ${result.data.roleDefinition.label}` : this.roleHeaderLabel(context.roleKey),
        stepBanner: context.stepBanner ?? null,
        breakdown: result.data,
        isDesktop,
        viewerParticipantIds: [...(context.viewerParticipantIds ?? [])],
        analyticsContext: context.analyticsContext,
        entryPoint: context.entryPoint,
      }
      if (isDesktop) {
        const dialogRef = this.dialog.open(ChanceBreakdownSheet, {
          data: sheetData,
          width: 'min(100vw - 2rem, 28rem)',
          maxHeight: '90vh',
          panelClass: 'chance-breakdown-dialog',
          autoFocus: 'first-tabbable',
        })
        this.captureOpened(context, 'dialog')
        await firstValueFrom(dialogRef.afterClosed())
      } else {
        const sheetRef = this.bottomSheet.open(ChanceBreakdownSheet, {
          data: sheetData,
          panelClass: 'chance-breakdown-sheet-panel',
        })
        this.captureOpened(context, 'bottom_sheet')
        await firstValueFrom(sheetRef.afterDismissed())
      }
    } finally {
      this.overlayGate.release()
    }
  }

  private captureOpened(
    context: ChanceBreakdownOpenContext,
    presentation: 'bottom_sheet' | 'dialog',
  ): void {
    if (!context.analyticsContext || !context.entryPoint) {
      return
    }
    try {
      this.analytics.captureChanceBreakdownOpened(context.analyticsContext, {
        entry_point: context.entryPoint,
        presentation,
      })
    } catch {
      /* Observability must never interrupt an already-opened Material overlay. */
    }
  }
}
