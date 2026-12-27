import type { AvailabilityStatus } from '../../core/availability/availability-status'
import type { RoleSlots } from '../../core/events/event-types'

export interface AvailabilityDialogData {
  seasonId: string
  eventId: string
  eventTitle: string
  eventStartsAt: string
  startTimeKnown?: boolean
  subjectDisplayName: string
  initialStatus: AvailabilityStatus
  troupeId: string
  roleSlots: RoleSlots
  rolePoll?: boolean
  roleCatalog?: import('../../core/events/event-types').GroupRoleCatalog
  noRequiredRoles?: boolean
  initialRoleKeys?: string[] | null
  initialComment?: string | null
  /** ISO when availability window is open (FR47 — required for first-submission capture). */
  availabilityOpenedAt?: string | null
}

export interface AvailabilityDialogResult {
  status: AvailabilityStatus
  roleKeys: string[]
  comment?: string | null
  availabilityCounts?: import('../../core/events/event-api.service').AvailabilityCounts | null
}
