import { MatDialog } from '@angular/material/dialog'

import { AvailabilityApiService } from '../../core/availability/availability-api.service'
import type { AvailabilityStatus } from '../../core/availability/availability-status'
import type { RoleSlots } from '../../core/events/event-types'
import { totalSlots } from '../../core/events/event-types'
import {
  AvailabilityDialog,
  type AvailabilityDialogData,
  type AvailabilityDialogResult,
} from './availability-dialog'

export interface OpenAgendaAvailabilityDialogParams {
  seasonId: string
  eventId: string
  eventTitle: string
  eventStartsAt: string
  startTimeKnown?: boolean
  troupeId: string
  roleSlots: RoleSlots
  roleCatalog?: import('../../core/events/event-types').GroupRoleCatalog
  templateType?: string
  participationMode?: string
  eventNature?: string
  rolePoll?: boolean
  subjectDisplayName: string
  fallbackStatus: AvailabilityStatus
  availabilityOpenedAt?: string | null
}

export async function openAgendaAvailabilityDialog(
  dialog: MatDialog,
  availabilityApi: AvailabilityApiService,
  params: OpenAgendaAvailabilityDialogParams,
): Promise<AvailabilityDialogResult | undefined> {
  if (params.participationMode !== 'AVAILABILITY' && params.templateType && params.templateType !== 'survey' && totalSlots(params.roleSlots) === 0) {
    const ref = dialog.open(AvailabilityDialog, {
      data: { ...params, initialStatus: params.fallbackStatus, noRequiredRoles: true },
      width: 'min(100vw - 2rem, 26rem)',
    })
    return new Promise((resolve) => ref.afterClosed().subscribe(() => resolve(undefined)))
  }
  const availability = await availabilityApi.getMyAvailability(params.seasonId, params.eventId)
  if (!availability.ok || !availability.data) throw new Error('availability-load')
  const initialStatus = availability.data.status
  const initialRoleKeys = availability.data.roleKeys
  const initialComment = availability.data.comment ?? null

  const ref = dialog.open<AvailabilityDialog, AvailabilityDialogData, AvailabilityDialogResult>(
    AvailabilityDialog,
    {
      data: {
        seasonId: params.seasonId,
        eventId: params.eventId,
        eventTitle: params.eventTitle,
        eventStartsAt: params.eventStartsAt,
        startTimeKnown: params.startTimeKnown,
        subjectDisplayName: params.subjectDisplayName,
        initialStatus,
        troupeId: params.troupeId,
        roleSlots: params.roleSlots,
        rolePoll: params.rolePoll ?? false,
        roleCatalog: params.roleCatalog,
        initialRoleKeys,
        initialComment,
        availabilityOpenedAt: params.availabilityOpenedAt ?? null,
      },
      width: 'min(100vw - 2rem, 26rem)',
      autoFocus: 'first-tabbable',
    },
  )

  return new Promise((resolve) => {
    ref.afterClosed().subscribe((result) => resolve(result ?? undefined))
  })
}
