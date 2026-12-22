import { TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatSnackBar } from '@angular/material/snack-bar'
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

async function setup(mode: 'show' | 'ordinary' = 'show') {
  const roleCatalog = { player: role(0, 'Comédien'), mc: role(1, 'MC', true), [photo]: role(9, 'Photo', false, '📸') }
  const catalog = {
    old: { position: 1, label: 'Ancien', archived: true, roleSlots: {} },
    stage: { position: 2, label: 'Atelier', archived: false, roleSlots: { player: 14 }, nature: 'STAGE' },
    announcement: { position: 3, label: 'Réunion', archived: false, roleSlots: {}, nature: 'ANNOUNCEMENT' },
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
  fixture.componentRef.setInput('mode', mode)
  fixture.detectChanges()
  await fixture.whenStable()
  await vi.waitFor(() => {
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain(mode === 'show' ? 'Cabaret' : 'Atelier')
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
    expect([...root.querySelectorAll('section')].map(section => section.getAttribute('aria-label'))).toEqual(['Formats de spectacle'])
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
    button(root, 'Formats actifs').click()
    fixture.detectChanges()
    expect(root.textContent).not.toContain('Atelier')
    expect(root.textContent).not.toContain('Cabaret')
  })

  it('edits an ordinary type without a nature selector and preserves the existing offer', async () => {
    const { fixture, saveEventType } = await setup('ordinary')
    const root: HTMLElement = fixture.nativeElement
    expect(root.textContent).toContain('Réunion')
    expect(root.textContent).not.toContain('Cabaret')
    expect([...root.querySelectorAll('section')].map(section => section.getAttribute('aria-label'))).toEqual(['Types personnalisés'])
    root.querySelector<HTMLButtonElement>('button[aria-label="Modifier Atelier"]')!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog.querySelector('mat-select')).toBeNull()
    expect(dialog.querySelector<HTMLInputElement>('input[type=number]')?.value).toBe('14')
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click()
    await fixture.whenStable()
    expect(saveEventType).toHaveBeenCalledWith('group', 'stage', { label: 'Atelier', roleSlots: { player: 14 }, nature: 'EVENT', choiceCapacities: { player: 14 }, newChoices: [] })
  })

  it('adds choices to a former announcement without asking for an activity', async () => {
    const { fixture, saveEventType } = await setup('ordinary')
    fixture.nativeElement.querySelector('button[aria-label="Modifier Réunion"]').click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog.querySelector('mat-select')).toBeNull()
    ;[...dialog.querySelectorAll('button')].find(button => button.textContent?.includes('Créer un choix'))!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const label = dialog.querySelector<HTMLInputElement>('input[name=choice-0]')!
    label.value = 'Équipe accueil'; label.dispatchEvent(new Event('input'))
    const capacity = dialog.querySelector<HTMLInputElement>('input[name=capacity-0]')!
    capacity.value = '8'; capacity.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    await fixture.whenStable()
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click()
    await fixture.whenStable()
    expect(saveEventType).toHaveBeenCalledWith('group', 'announcement', { label: 'Réunion', roleSlots: {}, nature: 'EVENT', choiceCapacities: {}, newChoices: [{ label: 'Équipe accueil', capacity: 8 }] })
  })

  it('starts empty and adds only the chosen active role with its emoji and quantity', async () => {
    const { fixture, saveEventType } = await setup()
    const root = document.body
    ;[...root.querySelectorAll('button')].find(button => button.textContent?.includes('Ajouter un format'))!.click()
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
