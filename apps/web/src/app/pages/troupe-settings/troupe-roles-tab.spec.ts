import { TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatSnackBar } from '@angular/material/snack-bar'
import { describe, expect, it, vi } from 'vitest'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'
import { TroupeRolesTab } from './troupe-roles-tab'
import type { GroupRoleLabels } from '../../core/events/event-types'

describe('TroupeRolesTab', () => {
  it('retains explicit variants while filling empty variants from neutral singular or plural', async () => {
    const role = { position: 0, archived: false, label: 'Photo', pluralLabel: 'Photo', masculineLabel: 'Photo', feminineLabel: 'Photo', masculinePluralLabel: 'Photo', femininePluralLabel: 'Photo' }
    const renameRole = vi.fn().mockResolvedValue({ ok: true, data: { player: role } })
    await TestBed.configureTestingModule({
      imports: [TroupeRolesTab, NoopAnimationsModule],
      providers: [
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        { provide: TroupeApiService, useValue: { listRoles: vi.fn().mockResolvedValue({ ok: true, data: { player: role } }), renameRole } },
      ],
    }).compileComponents()
    const fixture = TestBed.createComponent(TroupeRolesTab)
    fixture.componentRef.setInput('troupeId', 'group')
    fixture.detectChanges()
    await fixture.whenStable()
    const tab = fixture.componentInstance as unknown as { edit: (key:string)=>void; save:()=>Promise<void>; draft:GroupRoleLabels }
    tab.edit('player')
    tab.draft.label = 'Photographe'
    tab.draft.pluralLabel = 'Photographes'
    tab.draft.masculineLabel = 'Photo'
    tab.draft.feminineLabel = ''
    tab.draft.masculinePluralLabel = ''
    await tab.save()
    expect(renameRole).toHaveBeenCalledWith('group', 'player', {
      label:'Photographe', pluralLabel:'Photographes', masculineLabel:'Photo', feminineLabel:'Photographe', masculinePluralLabel:'Photographes', femininePluralLabel:'Photo',
    })
  })
  it('creates a custom role with its chosen emoji and renders it', async () => {
    const key = 'role_0000000009_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const role = { position: 9, archived: false, label: 'Photo', pluralLabel: 'Photo', masculineLabel: 'Photo', feminineLabel: 'Photo', masculinePluralLabel: 'Photo', femininePluralLabel: 'Photo', emoji: '📸' }
    const createRole = vi.fn().mockResolvedValue({ ok: true, data: { [key]: role } })
    await TestBed.configureTestingModule({
      imports: [TroupeRolesTab, NoopAnimationsModule],
      providers: [
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        { provide: TroupeApiService, useValue: { listRoles: vi.fn().mockResolvedValue({ ok: true, data: {} }), createRole } },
      ],
    }).compileComponents()
    const fixture = TestBed.createComponent(TroupeRolesTab)
    fixture.componentRef.setInput('troupeId', 'group')
    fixture.detectChanges()
    await fixture.whenStable()
    const tab = fixture.componentInstance as unknown as { edit: (key:string)=>void; save:()=>Promise<void>; draft:GroupRoleLabels }
    tab.edit('')
    tab.draft.label = 'Photo'
    tab.draft.emoji = '📸'
    await tab.save()
    fixture.detectChanges()
    expect(createRole).toHaveBeenCalledWith('group', expect.objectContaining({ label: 'Photo', emoji: '📸' }))
    expect(fixture.nativeElement.textContent).toContain('📸 Photo')
  })

})
