import { auditRoleDisplay } from '../../../core/audit/audit-display-labels'
import type { MemberGender } from '../../../core/account/member-gender'
import type { RoleKey } from '../../../core/events/event-types'
import { getRoleLabel, roleEmoji, roleLabelSingular } from '../event-roles'

export type RoleActionChipLabelOptions = {
  gender?: MemberGender | null | undefined
  hasAssignee?: boolean
  catalog?: import('../../../core/events/event-types').GroupRoleCatalog
}

export function resolveRoleActionChipLabel(
  roleKey: string,
  options: RoleActionChipLabelOptions = {},
): { emoji: string; label: string } {
  const key = roleKey as RoleKey
  if (options.hasAssignee) {
    return {
      emoji: roleEmoji(key, options.catalog),
      label: getRoleLabel(key, options.gender, false, options.catalog),
    }
  }
  return {
    emoji: roleEmoji(key, options.catalog),
    label: getRoleLabel(key, undefined, false, options.catalog),
  }
}

/** Full pill text — gender-aware when assigned, inclusive baseline when empty slot. */
export function roleActionChipDisplayText(
  roleKey: string,
  options: RoleActionChipLabelOptions = {},
): string {
  if (options.hasAssignee || options.catalog) {
    const { emoji, label } = resolveRoleActionChipLabel(roleKey, options)
    return `${emoji} ${label}`
  }
  return auditRoleDisplay(roleKey)
}
