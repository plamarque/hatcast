import { Component, computed, effect, inject, input, signal, TemplateRef, viewChild, OnDestroy } from '@angular/core'
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog'
import { HatcastDialogDismiss } from '../../shared/dialog-chrome/hatcast-dialog-dismiss'
import { FormsModule } from '@angular/forms'
import { MatButtonModule } from '@angular/material/button'
import { MatCheckboxModule } from '@angular/material/checkbox'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatSelectModule } from '@angular/material/select'
import { MatSnackBar } from '@angular/material/snack-bar'
import { GroupEventTypeCatalog, GroupEventTypeRequest, GroupRoleCatalog, groupRoleKeys, RoleKey, ROLE_COUNT_MAX, EVENT_NATURES, EVENT_NATURE_ICONS, EVENT_NATURE_LABELS, EventNature, typeNature, EVENT_TYPE_IDS } from '../../core/events/event-types'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'
import { roleEmoji } from '../../shared/event-roles/event-roles'

@Component({
  selector: 'app-troupe-event-types-tab',
  imports: [FormsModule, MatDialogModule, HatcastDialogDismiss, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatIconModule, MatMenuModule, MatSelectModule],
  templateUrl: './troupe-event-types-tab.html',
  styles: `
    .types { display: grid; grid-template-columns: minmax(0, 1fr); gap: .75rem; padding: 1rem 0; }
    .toolbar, .type { display: flex; align-items: center; }
    .toolbar { justify-content: space-between; flex-wrap: wrap; gap: .25rem; }
    h2, h3, p { margin: 0; }
    .types h2 { font: var(--mat-sys-title-medium); }
    section > h3 { font: var(--mat-sys-title-small); color: var(--mat-sys-primary); padding-block: .5rem; }
    .intro, .name p { color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-medium); }
    .type { gap: .25rem; padding-block: .375rem; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .name { flex: 1; min-width: 0; overflow-wrap: anywhere; font: var(--mat-sys-body-large); }
    .name p { font: var(--mat-sys-body-small); margin-top: .125rem; }
    .type button { color: var(--mat-sys-on-surface-variant); flex: 0 0 48px; }
    mat-dialog-content .name { margin-bottom: .75rem; }
    form.types { gap: 1.25rem; }
    .role-list { display: grid; gap: .75rem; min-width: 0; }
    .role-list > h3 { font: var(--mat-sys-title-medium); margin: 0; }
    .role-list > button { justify-self: start; }
    .role-row { display: grid; grid-template-columns: minmax(0, 1fr) 5rem 48px; gap: .25rem; align-items: center; }
    .role-name { overflow-wrap: anywhere; min-width: 0; }
    .role-count { min-width: 0; width: 100%; }
    .role-row button { width: 48px; height: 48px; }
    .form-hint { color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); margin: 0; }
    .notice { color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-medium); }
    .role-removal { display: grid; gap: .5rem; }
    .role-removal mat-checkbox { min-height: 48px; }
    button { min-height: 48px; }
  `,
})
export class TroupeEventTypesTab implements OnDestroy {
  readonly troupeId = input.required<string>()
  private readonly api = inject(TroupeApiService)
  private readonly snack = inject(MatSnackBar)
  protected readonly catalog = signal<GroupEventTypeCatalog>({})
  protected readonly roles = signal<GroupRoleCatalog>({})
  protected readonly loading = signal(true)
  protected readonly error = signal(false)
  protected readonly saving = signal(false)
  protected readonly editing = signal<string | null>(null)
  private readonly dialog = inject(MatDialog)
  private readonly editor = viewChild.required<TemplateRef<unknown>>('editor')
  private readonly confirmation = viewChild.required<TemplateRef<unknown>>('confirmation')
  private activeDialog?: MatDialogRef<unknown>
  protected readonly archives = signal(false)
  protected readonly archivedCount = computed(() => Object.values(this.catalog()).filter(type => type.archived).length)
  protected readonly groups = computed(() => {
    const catalog = this.catalog()
    const keys = Object.keys(catalog).filter(key => catalog[key].archived === this.archives())
      .sort((a, b) => catalog[a].position - catalog[b].position)
    return [
      ...EVENT_NATURES.map(id => ({
        id, label: EVENT_NATURE_LABELS[id], icon: EVENT_NATURE_ICONS[id],
        keys: keys.filter(key => key !== 'survey' && typeNature(catalog, key) === id),
      })),
      { id: 'survey', label: 'Sondage de disponibilités', icon: '📊', keys: keys.filter(key => key === 'survey') },
    ].filter(group => group.keys.length)
  })
  protected draft: GroupEventTypeRequest = { label: '', roleSlots: {}, nature: 'SHOW' }
  protected roleRemovalConfirmed = false

  protected changeNature(nature: EventNature): void {
    this.draft.nature = nature
    this.roleRemovalConfirmed = false
  }

  protected removesRoleDefaults(): boolean {
    const original = this.catalog()[this.editing() ?? '']
    return this.draft.nature === 'ANNOUNCEMENT' && (
      Object.values(original?.roleSlots ?? {}).some(count => count > 0) ||
      Object.values(this.draft.roleSlots).some(count => count > 0)
    )
  }

  protected duplicateName(): boolean {
    const label = this.draft.label.trim().toLocaleLowerCase('fr')
    return !!label && Object.entries(this.catalog()).some(([key, type]) =>
      key !== this.editing() && !type.archived && typeNature(this.catalog(), key) === this.draft.nature &&
      type.label.trim().toLocaleLowerCase('fr') === label
    )
  }

  protected readonly natures = EVENT_NATURES
  protected readonly natureIcons = EVENT_NATURE_ICONS
  protected readonly natureLabels = EVENT_NATURE_LABELS
  protected historicalType(): boolean { return (EVENT_TYPE_IDS as string[]).includes(this.editing() ?? '') }

  constructor() { effect(() => { this.troupeId(); void this.load() }) }

  ngOnDestroy(): void { this.activeDialog?.close() }

  protected needsSummary(key: string): string {
    return Object.entries(this.catalog()[key].roleSlots).filter(([, count]) => count > 0)
      .map(([role, count]) => `${this.emojiFor(role as RoleKey)} ${this.roles()[role]?.label ?? role} × ${count}`).join(' · ')
  }
  protected emojiFor(key: RoleKey): string { return roleEmoji(key, this.roles()) }
  protected selectedRoles(): RoleKey[] {
    return groupRoleKeys(this.roles()).filter(key => Object.hasOwn(this.draft.roleSlots, key))
  }
  protected availableRoles(): RoleKey[] {
    return groupRoleKeys(this.roles()).filter(key => !this.roles()[key].archived && !Object.hasOwn(this.draft.roleSlots, key))
  }
  protected addRole(key: RoleKey): void {
    if (this.availableRoles().includes(key)) this.draft.roleSlots[key] = 1
  }
  protected removeRole(key: RoleKey): void {
    delete this.draft.roleSlots[key]
  }
  protected maxNeeds(key: string): number {
    return this.roles()[key].archived ? this.catalog()[this.editing() ?? '']?.roleSlots[key] ?? 0 : ROLE_COUNT_MAX
  }
  protected async load(): Promise<void> {
    const id = this.troupeId()
    this.loading.set(true)
    this.editing.set(null)
    this.activeDialog?.close()
    this.archives.set(false)
    const [types, roles] = await Promise.all([this.api.listEventTypes(id), this.api.listRoles(id)])
    if (id !== this.troupeId()) return
    this.loading.set(false)
    this.error.set(!types.ok || !roles.ok)
    if (types.data && roles.data) {
      this.catalog.set(types.data)
      this.roles.set(roles.data)
    }
  }
  protected edit(key: string): void {
    const existing = this.catalog()[key]
    this.draft = { label: existing?.label ?? '', nature: typeNature(this.catalog(), key), roleSlots: Object.fromEntries(Object.entries(existing?.roleSlots ?? {}).filter(([, count]) => count > 0)) }
    this.roleRemovalConfirmed = false
    this.editing.set(key)
    this.activeDialog = this.dialog.open(this.editor(), { width: '28rem', maxWidth: 'calc(100vw - 2rem)', autoFocus: 'first-heading' })
  }
  protected async save(): Promise<void> {
    const key = this.editing()
    if (key === null || this.saving() || (this.removesRoleDefaults() && !this.roleRemovalConfirmed)) return
    const roleSlots = this.draft.nature !== 'ANNOUNCEMENT' ? Object.fromEntries(Object.entries(this.draft.roleSlots).map(([role, count]) => [role, count ?? 0])) : {}
    if (Object.entries(roleSlots).some(([role, count]) => !Number.isInteger(count) || count < 1 || count > this.maxNeeds(role))) {
      this.snack.open('Vérifie les nombres de places.', 'OK', { duration: 5000 })
      return
    }
    const id = this.troupeId()
    if (this.activeDialog) this.activeDialog.disableClose = true
    this.saving.set(true)
    const result = await this.api.saveEventType(id, key, { label: this.draft.label.trim(), roleSlots, nature: this.draft.nature })
    this.saving.set(false)
    if (id !== this.troupeId()) return
    if (this.activeDialog) this.activeDialog.disableClose = false
    if (result.data) { this.catalog.set(result.data); this.activeDialog?.close() }
    this.snack.open(result.ok ? 'Type enregistré.' : result.errorMessage ?? 'Enregistrement impossible.', 'OK', { duration: 5000 })
  }
  protected confirmArchive(key: string): void {
    const id = this.troupeId()
    const activity = key === 'survey' ? 'Sondage de disponibilités' : this.natureLabels[typeNature(this.catalog(), key)]
    this.activeDialog = this.dialog.open(this.confirmation(), {
      width: '24rem', maxWidth: 'calc(100vw - 2rem)', data: { label: this.catalog()[key].label, activity },
    })
    this.activeDialog.afterClosed().subscribe(confirmed => {
      if (confirmed === true && id === this.troupeId()) void this.archive(key)
    })
  }
  private async archive(key: string): Promise<void> {
    const id = this.troupeId()
    this.saving.set(true)
    const result = await this.api.archiveEventType(id, key)
    this.saving.set(false)
    if (id !== this.troupeId()) return
    if (result.data) this.catalog.set(result.data)
    this.snack.open(result.ok ? 'Type archivé.' : result.errorMessage ?? 'Archivage impossible.', 'OK', { duration: 5000 })
  }
}
