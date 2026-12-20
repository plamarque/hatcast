import { TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatSnackBar } from '@angular/material/snack-bar'
import { MatCheckboxHarness } from '@angular/material/checkbox/testing'
import { MatSelectHarness } from '@angular/material/select/testing'
import { MatMenuHarness } from '@angular/material/menu/testing'
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed'
import { describe, expect, it, vi } from 'vitest'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'
import { TroupeEventTypesTab } from './troupe-event-types-tab'
import type { GroupRoleDefinition } from '../../core/events/event-types'

const photo = 'role_0000000009_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
function role(position: number, label: string, archived = false, emoji?: string): GroupRoleDefinition {
  return { position, label, pluralLabel: label, masculineLabel: label, feminineLabel: label,
    masculinePluralLabel: label, femininePluralLabel: label, archived, emoji }
}

async function setup(withCustomShow = false) {
  const roleCatalog = { player: role(0, 'Comédien'), mc: role(1, 'MC', true), [photo]: role(9, 'Photo', false, '📸') }
  const catalog = {
    old: { position: 1, label: 'Ancien', archived: true, roleSlots: {} },
    stage: { position: 2, label: 'Atelier', archived: false, roleSlots: {}, nature: 'STAGE' },
    ...(withCustomShow ? { atelierShow: { position: 3, label: 'Atelier', archived: false, roleSlots: { player: 14 } } } : {}),
    cabaret: { position: 0, label: 'Cabaret', archived: false, roleSlots: { player: 5, mc: 1 } } }
  const archiveEventType = vi.fn().mockResolvedValue({
    ok: true, data: { ...catalog, cabaret: { ...catalog.cabaret, archived: true } },
  })
  const saveEventType = vi.fn().mockResolvedValue({ ok: true, data: catalog })
  await TestBed.configureTestingModule({
    imports: [TroupeEventTypesTab, NoopAnimationsModule],
    providers: [
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: TroupeApiService, useValue: {
        listRoles: vi.fn().mockResolvedValue({ ok: true, data: roleCatalog }),
        listEventTypes: vi.fn().mockResolvedValue({ ok: true, data: catalog }),
        saveEventType, archiveEventType,
      } },
    ],
  }).compileComponents()
  const fixture = TestBed.createComponent(TroupeEventTypesTab)
  fixture.componentRef.setInput('troupeId', 'group')
  fixture.detectChanges()
  await fixture.whenStable()
  await vi.waitFor(() => {
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Cabaret')
  })
  return { fixture, saveEventType, archiveEventType }
}

describe('TroupeEventTypesTab', () => {
  it('keeps archives separate and asks for confirmation inside a dialog before archiving', async () => {
    const { fixture, archiveEventType } = await setup()
    const root: HTMLElement = fixture.nativeElement
    const action = () => root.querySelector<HTMLButtonElement>('[aria-label="Archiver Cabaret"]')!
    const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!
    const button = (parent: HTMLElement, text: string) =>
      [...parent.querySelectorAll('button')].find(item => item.textContent?.includes(text))!
    expect(root.textContent).not.toContain('Ancien')
    expect([...root.querySelectorAll('section')].map(section => section.getAttribute('aria-label'))).toEqual(['Spectacle', 'Stage'])
    action().click()
    fixture.detectChanges()
    expect(dialog().textContent).toContain('Cabaret')
    expect(dialog().textContent).toContain('Spectacle')
    button(dialog(), 'Annuler').click()
    await fixture.whenStable()
    expect(archiveEventType).not.toHaveBeenCalled()
    action().click()
    fixture.detectChanges()
    button(dialog(), 'Archiver').click()
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(archiveEventType).toHaveBeenCalledWith('group', 'cabaret')
      expect(root.textContent).not.toContain('Cabaret')
    })
    button(root, 'Archives (2)').click()
    fixture.detectChanges()
    expect(root.textContent).toContain('Ancien')
    expect(root.textContent).toContain('Cabaret')
    expect(root.textContent).not.toContain('Atelier')
    expect(action()).toBeNull()
    button(root, 'Types actifs').click()
    fixture.detectChanges()
    expect(root.textContent).toContain('Atelier')
    expect(root.textContent).not.toContain('Cabaret')
  })

  it('preserves role defaults for workshops and training and confirms removal for announcements', async () => {
    const { fixture, saveEventType } = await setup(true)
    const show = fixture.nativeElement.querySelector('section[aria-label="Spectacle"]')
    show.querySelector('button[aria-label="Modifier Atelier"]').click()
    fixture.detectChanges()
    const loader = TestbedHarnessEnvironment.documentRootLoader(fixture)
    const nature = await loader.getHarness(MatSelectHarness)
    await nature.open()
    await nature.clickOptions({ text: /Stage/ })
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog.textContent).toContain('Un type du même nom existe déjà')
    expect(dialog.querySelector<HTMLInputElement>('input[type=number]')?.value).toBe('14')
    const save = dialog.querySelector<HTMLButtonElement>('button[type=submit]')!
    expect(save.disabled).toBe(false)
    await nature.open()
    await nature.clickOptions({ text: /Annonce/ })
    expect(dialog.textContent).toContain('Les rôles par défaut de ce type seront retirés')
    expect(save.disabled).toBe(true)
    await (await loader.getHarness(MatCheckboxHarness)).check()
    expect(save.disabled).toBe(false)
    await nature.open()
    await nature.clickOptions({ text: /Stage/ })
    await nature.open()
    await nature.clickOptions({ text: /Entraînement/ })
    expect(dialog.querySelector<HTMLInputElement>('input[type=number]')?.value).toBe('14')
    save.click()
    await fixture.whenStable()
    expect(saveEventType).toHaveBeenCalledWith('group', 'atelierShow', { label: 'Atelier', roleSlots: { player: 14 }, nature: 'TRAINING' })
  })

  it('starts empty and adds only the chosen active role with its emoji and quantity', async () => {
    const { fixture, saveEventType } = await setup()
    const root = document.body
    ;[...root.querySelectorAll('button')].find(button => button.textContent?.includes('Ajouter un type'))!.click()
    fixture.detectChanges()
    expect(root.querySelectorAll('input[type=number]')).toHaveLength(0)
    const menu = await TestbedHarnessEnvironment.documentRootLoader(fixture).getHarness(MatMenuHarness)
    await menu.open()
    expect(await menu.getItems({ text: /MC/ })).toHaveLength(0)
    await menu.clickItem({ text: /Photo/ })
    expect(root.querySelectorAll('input[type=number]')).toHaveLength(1)
    expect(root.textContent).toContain('📸')
    const name = root.querySelector<HTMLInputElement>('input[name=label]')!
    name.value = 'Photo de groupe'; name.dispatchEvent(new Event('input'))
    const count = root.querySelector<HTMLInputElement>('input[type=number]')!
    count.value = '3'; count.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    root.querySelector<HTMLButtonElement>('button[type=submit]')!.click()
    await fixture.whenStable()
    expect(saveEventType).toHaveBeenCalledWith('group', '', { label: 'Photo de groupe', roleSlots: { [photo]: 3 }, nature: 'SHOW' })
  })

  it('edits only existing needs, preserving archived roles until explicitly removed', async () => {
    const { fixture, saveEventType } = await setup()
    const root = document.body
    root.querySelector<HTMLButtonElement>('button[aria-label="Modifier Cabaret"]')!.click()
    fixture.detectChanges()
    expect(root.querySelectorAll('input[type=number]')).toHaveLength(2)
    expect(root.textContent).toContain('(archivé)')
    root.querySelector<HTMLButtonElement>('button[aria-label="Retirer MC"]')!.click()
    fixture.detectChanges()
    expect(root.querySelectorAll('input[type=number]')).toHaveLength(1)
    root.querySelector<HTMLButtonElement>('button[type=submit]')!.click()
    await fixture.whenStable()
    expect(saveEventType).toHaveBeenCalledWith('group', 'cabaret', { label: 'Cabaret', roleSlots: { player: 5 }, nature: 'SHOW' })
  })
})
