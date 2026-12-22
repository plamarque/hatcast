import { Component, computed, effect, inject, input, signal, TemplateRef, viewChild, OnDestroy } from '@angular/core'
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog'
import { HatcastDialogDismiss } from '../../shared/dialog-chrome/hatcast-dialog-dismiss'
import { FormsModule } from '@angular/forms'
import { MatButtonModule } from '@angular/material/button'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatSnackBar } from '@angular/material/snack-bar'
import { GroupEventTypeCatalog, GroupEventTypeRequest, GroupRoleCatalog, groupRoleKeys, RoleKey, ROLE_COUNT_MAX, typeNature } from '../../core/events/event-types'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'
import { roleEmoji } from '../../shared/event-roles/event-roles'

@Component({
  selector: 'app-troupe-event-types-tab',
  imports: [FormsModule, MatDialogModule, HatcastDialogDismiss, MatButtonModule, MatFormFieldModule, MatInputModule, MatIconModule, MatMenuModule],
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
    .role-row mat-form-field, .role-count { min-width: 0; width: 100%; }
    .role-row button { width: 48px; height: 48px; }
    .form-hint { color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); margin: 0; }
    .notice { color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-medium); }
    button { min-height: 48px; }
  `,
})
export class TroupeEventTypesTab implements OnDestroy {
  readonly troupeId = input.required<string>()
  readonly mode = input<'show' | 'ordinary'>('ordinary')
  protected newChoices: { label: string; capacity: number | null }[] = []
  protected choiceCapacities: Record<string, number | null> = {}
  protected get ordinary(): boolean { return this.mode() === 'ordinary' }
  protected get showOnly(): boolean { return this.mode() === 'show' }
  protected get itemName(): string { return this.showOnly ? 'format' : 'type' }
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
  private readonly choiceEditor = viewChild.required<TemplateRef<unknown>>('choiceEditor')
  protected choiceLabelDraft = ''
  private activeDialog?: MatDialogRef<unknown>
  protected readonly archives = signal(false)
  protected readonly archivedCount = computed(() => Object.values(this.catalog()).filter(type => type.archived && ((type.nature ?? 'SHOW') === 'SHOW') === this.showOnly).length)
  protected readonly groups = computed(() => {
    const catalog = this.catalog()
    const keys = Object.keys(catalog).filter(key => catalog[key].archived === this.archives() && (typeNature(catalog, key) === 'SHOW') === this.showOnly)
      .sort((a, b) => catalog[a].position - catalog[b].position)
    if (this.ordinary) return keys.length ? [{ id: 'EVENT', label: 'Types personnalisés', icon: '', keys }] : []
    return [
      { id: 'SHOW', label: 'Formats de spectacle', icon: '🎭', keys: keys.filter(key => key !== 'survey') },
      { id: 'survey', label: 'Sondage de disponibilités', icon: '📊', keys: keys.filter(key => key === 'survey') },
    ].filter(group => group.keys.length)
  })
  protected draft: GroupEventTypeRequest = { label: '', roleSlots: {}, nature: 'EVENT' }

  protected duplicateName(): boolean {
    const label = this.draft.label.trim().toLocaleLowerCase('fr')
    return !!label && Object.entries(this.catalog()).some(([key, type]) =>
      key !== this.editing() && !type.archived && (typeNature(this.catalog(), key) === 'SHOW') === this.showOnly &&
      type.label.trim().toLocaleLowerCase('fr') === label
    )
  }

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
    return groupRoleKeys(this.roles()).filter(key => {
      const role = this.roles()[key]
      return !role.archived && !Object.hasOwn(this.draft.roleSlots, key) && (this.showOnly ? role.scope !== 'CHOICE' : role.scope === 'CHOICE' || (role.scope === 'LEGACY_SHARED' && this.choiceSources(key).length > 0))
    })
  }
  protected addRole(key: RoleKey): void {
    if (this.availableRoles().includes(key)) { this.draft.roleSlots[key] = 1; this.choiceCapacities[key] = null }
  }
  protected removeRole(key: RoleKey): void {
    delete this.draft.roleSlots[key]
    delete this.choiceCapacities[key]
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
    this.newChoices = []
    this.choiceCapacities = { ...(existing?.choiceCapacities ?? existing?.roleSlots ?? {}) }
    this.draft = { label: existing?.label ?? '', nature: this.showOnly ? 'SHOW' : 'EVENT', roleSlots: Object.fromEntries(Object.entries(existing?.roleSlots ?? {}).filter(([, count]) => count > 0)) }
    this.editing.set(key)
    this.activeDialog = this.dialog.open(this.editor(), { width: '28rem', maxWidth: 'calc(100vw - 2rem)', autoFocus: 'first-heading' })
  }
  protected async save(): Promise<void> {
    const key = this.editing()
    if (key === null || this.saving()) return
    const roleSlots = Object.fromEntries(Object.entries(this.draft.roleSlots).map(([role, count]) => [role, count ?? 0]))
    if (Object.entries(roleSlots).some(([role, count]) => !Number.isInteger(count) || count < 1 || count > this.maxNeeds(role))) {
      this.snack.open('Vérifie les nombres de places.', 'OK', { duration: 5000 })
      return
    }
    const choices = this.ordinary ? this.newChoices.map(choice => ({ label: choice.label.trim(), capacity: choice.capacity })) : []
    const capacities = Object.fromEntries(Object.keys(roleSlots).flatMap(role => this.choiceCapacities[role] == null ? [] : [[role, this.choiceCapacities[role]!]]))
    if (this.ordinary && (choices.some(choice => !choice.label || (choice.capacity != null && (!Number.isInteger(choice.capacity) || choice.capacity < 1 || choice.capacity > ROLE_COUNT_MAX))) || Object.values(capacities).some(cap => !Number.isInteger(cap) || cap < 1 || cap > ROLE_COUNT_MAX))) {
      this.snack.open('Vérifie les libellés et les capacités.', 'OK', { duration: 5000 })
      return
    }
    const id = this.troupeId()
    if (this.activeDialog) this.activeDialog.disableClose = true
    this.saving.set(true)
    const result = await this.api.saveEventType(id, key, { label: this.draft.label.trim(), roleSlots, nature: this.draft.nature, ...(this.ordinary ? { choiceCapacities: capacities, newChoices: choices } : {}) })
    this.saving.set(false)
    if (id !== this.troupeId()) return
    if (this.activeDialog) this.activeDialog.disableClose = false
    if (result.data) {
      this.catalog.set(result.data); this.activeDialog?.close()
      if (choices.length) { const result = await this.api.listRoles(id); if (id === this.troupeId() && result.data) this.roles.set(result.data) }
    }
    this.snack.open(result.ok ? 'Type enregistré.' : result.errorMessage ?? 'Enregistrement impossible.', 'OK', { duration: 5000 })
  }
  protected choiceSources(key: string): string[] {
    return Object.entries(this.catalog()).filter(([_, type]) => (type.nature ?? 'SHOW') !== 'SHOW' && (type.roleSlots[key] ?? 0) > 0).map(([_, type]) => type.label)
  }
  protected manageChoice(key: string, archive = false): void {
    const id = this.troupeId()
    this.choiceLabelDraft = this.roles()[key].label
    const ref = this.dialog.open(this.choiceEditor(), { width: '26rem', data: { archive, key } })
    ref.afterClosed().subscribe(async confirmed => {
      if (confirmed !== true || id !== this.troupeId()) return
      const result = await this.api.updateChoice(id, key, archive ? undefined : this.choiceLabelDraft.trim())
      if (id !== this.troupeId()) return
      if (result.data) this.roles.set(result.data)
      this.snack.open(result.ok ? (archive ? 'Choix archivé.' : 'Choix renommé.') : result.errorMessage ?? 'Modification impossible.', 'OK', { duration: 5000 })
    })
  }
  protected addChoice(): void { this.newChoices.push({ label: '', capacity: null }) }
  protected removeNewChoice(index: number): void { this.newChoices.splice(index, 1) }
  protected selectionSummary(key: string): string {
    const type = this.catalog()[key]
    const capacities = type.choiceCapacities ?? type.roleSlots
    return Object.keys(type.roleSlots).filter(role => type.roleSlots[role] > 0).map(role => `${this.roles()[role]?.label ?? role} · ${capacities[role] ?? 'sans limite'}`).join(' · ')
  }
  protected confirmArchive(key: string): void {
    const id = this.troupeId()
    const activity = key === 'survey' ? 'Sondage de disponibilités' : this.showOnly ? 'Spectacle' : 'Événement'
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
