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
  eventTypeChoices,
  type GroupEventTypeCatalog,
  isCustomRoleKey,
  groupRoleKeys,
  ROLE_COUNT_MAX,
  type RoleKey,
  type GroupRoleCatalog,

  getEventTypeIcon,
  getEventTypeLabel,
  normalizeRoleSlots,
  roleSlotsEqual,
  type RoleSlots,

} from '../../core/events/event-types'

import { MatInputModule } from '@angular/material/input'
import { getRoleLabel, roleEmoji } from '../../shared/event-roles/event-roles'

export const FORMAT_AND_ROLES_HELP =
  'Le changement de type conserve les besoins de cet événement. Tu peux modifier les besoins ci-dessous.'

export interface EventTypeRolesDialogData {
  seasonId: string
  eventId?: string
  creation?: boolean
  templateType: string
  roleSlots: Record<string, number>
  roleCatalog?: GroupRoleCatalog
  eventTypeCatalog?: GroupEventTypeCatalog
}

export type EventTypeRolesDialogResult =
  | { templateType: string; roleSlots?: Record<string, number> }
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

  protected get templateOrder(): string[] { return eventTypeChoices(this.data.eventTypeCatalog, this.initialTemplateType) }
  protected readonly getEventTypeIcon = getEventTypeIcon
  protected getEventTypeLabel(type: string): string { return getEventTypeLabel(type, this.data.eventTypeCatalog) }

  protected selectedTemplateType!: string
  protected roleSlots!: RoleSlots
  private initialTemplateType!: string

  ngOnInit(): void {
    const normalized = normalizeRoleSlots(this.data.roleSlots)
    this.selectedTemplateType = this.data.templateType
    this.initialTemplateType = this.selectedTemplateType
    this.roleSlots = normalized
  }

  protected onTemplateSelected(typeId: string): void {
    this.selectedTemplateType = typeId
  }

  protected get editableRoles(): RoleKey[] {
    if (!this.data.roleCatalog) return []
    return groupRoleKeys(this.data.roleCatalog).filter(key => (!this.data.roleCatalog![key].archived && this.data.roleCatalog![key].scope !== 'CHOICE') || (this.data.roleSlots[key] ?? 0) > 0)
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

  protected submit(): void {
    if (!this.hasSelectedTemplateChange) return
    this.ref.close({
      templateType: this.selectedTemplateType,
      ...(!roleSlotsEqual(this.roleSlots, this.data.roleSlots) ? { roleSlots: normalizeRoleSlots(this.roleSlots) } : {}),
    })
  }
}
