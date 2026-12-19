import { Component, inject, OnInit } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatSelectModule } from '@angular/material/select'

import {
  applyGroupRoleTemplate,
  isCustomRoleKey,
  groupRoleKeys,
  ROLE_COUNT_MAX,
  type RoleKey,
  type GroupRoleCatalog,
  detectTemplateFromRoles,
  type EventTypeId,
  EVENT_TYPE_IDS,
  getEventTypeIcon,
  getEventTypeLabel,
  normalizeRoleSlots,
  roleSlotsEqual,
  type RoleSlots,
  TEMPLATE_DISPLAY_ORDER,
} from '../../core/events/event-types'

import { MatInputModule } from '@angular/material/input'
import { getRoleLabel, roleEmoji } from '../../shared/event-roles/event-roles'

export const FORMAT_AND_ROLES_HELP =
  'Le format applique son modèle de besoins à la composition.'

export interface EventTypeRolesDialogData {
  seasonId: string
  eventId: string
  templateType: string
  roleSlots: Record<string, number>
  roleCatalog?: GroupRoleCatalog
}

export type EventTypeRolesDialogResult =
  | { templateType: EventTypeId; roleSlots: Record<string, number> }
  | undefined

@Component({
  selector: 'app-event-type-roles-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
  ],
  templateUrl: './event-type-roles-dialog.html',
  styleUrl: './event-type-roles-dialog.scss',
})
export class EventTypeRolesDialog implements OnInit {
  protected readonly helpText = FORMAT_AND_ROLES_HELP
  private readonly ref = inject(MatDialogRef<EventTypeRolesDialog, EventTypeRolesDialogResult>)
  protected readonly data = inject<EventTypeRolesDialogData>(MAT_DIALOG_DATA)

  protected readonly templateOrder = TEMPLATE_DISPLAY_ORDER
  protected readonly getEventTypeIcon = getEventTypeIcon
  protected readonly getEventTypeLabel = getEventTypeLabel

  protected selectedTemplateType!: EventTypeId
  protected roleSlots!: RoleSlots
  private initialTemplateType!: EventTypeId

  ngOnInit(): void {
    const normalized = normalizeRoleSlots(this.data.roleSlots)
    const fromApi = this.data.templateType as EventTypeId
    this.selectedTemplateType = EVENT_TYPE_IDS.includes(fromApi)
      ? fromApi
      : detectTemplateFromRoles(normalized)
    this.initialTemplateType = this.selectedTemplateType
    this.roleSlots = normalized
  }

  protected onTemplateSelected(typeId: EventTypeId): void {
    this.selectedTemplateType = typeId
    if (typeId === this.initialTemplateType) {
      const custom = Object.fromEntries(Object.entries(this.roleSlots).filter(([key]) => isCustomRoleKey(key)))
      this.roleSlots = normalizeRoleSlots({ ...this.data.roleSlots, ...custom })
      return
    }
    const existing = { ...this.data.roleSlots, ...Object.fromEntries(Object.entries(this.roleSlots).filter(([key]) => isCustomRoleKey(key))) }
    this.roleSlots = applyGroupRoleTemplate(typeId, existing, this.data.roleCatalog)
  }

  protected get editableRoles(): RoleKey[] {
    if (!this.data.roleCatalog) return []
    return groupRoleKeys(this.data.roleCatalog).filter(key => !this.data.roleCatalog![key].archived || (this.data.roleSlots[key] ?? 0) > 0)
  }

  protected customRoleEmoji(key: RoleKey): string | null { return isCustomRoleKey(key) ? roleEmoji(key, this.data.roleCatalog) : null }
  protected roleLabel(key: RoleKey): string { return getRoleLabel(key, undefined, false, this.data.roleCatalog) }
  protected roleMax(key: RoleKey): number { return this.data.roleCatalog?.[key]?.archived ? this.data.roleSlots[key] ?? 0 : ROLE_COUNT_MAX }
  protected setRoleCount(key: RoleKey, value: string): void {
    this.roleSlots[key] = Math.min(this.roleMax(key), Math.max(0, Math.round(Number(value) || 0)))
  }

  protected get hasSelectedTemplateChange(): boolean {
    return this.selectedTemplateType !== this.initialTemplateType || !roleSlotsEqual(this.roleSlots, this.data.roleSlots)
  }

  protected get shouldWarnAboutTemplateNeeds(): boolean {
    return (
      this.selectedTemplateType !== this.initialTemplateType &&
      !roleSlotsEqual(this.data.roleSlots, applyGroupRoleTemplate(this.selectedTemplateType, this.data.roleSlots, this.data.roleCatalog))
    )
  }

  protected submit(): void {
    if (!this.hasSelectedTemplateChange) return
    this.ref.close({
      templateType: this.selectedTemplateType,
      roleSlots: normalizeRoleSlots(this.roleSlots),
    })
  }
}
