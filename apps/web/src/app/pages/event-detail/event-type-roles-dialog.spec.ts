import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { describe, expect, it, vi } from 'vitest'

import {
  applyTemplate,
  emptyRoleSlots,
  type EventTypeId,
} from '../../core/events/event-types'
import {
  EventTypeRolesDialog,
  type EventTypeRolesDialogData,
} from './event-type-roles-dialog'

function dialogData(overrides: Partial<EventTypeRolesDialogData> = {}): EventTypeRolesDialogData {
  return {
    seasonId: 'season-1',
    eventId: 'event-1',
    templateType: 'cabaret',
    roleSlots: applyTemplate('cabaret'),
    ...overrides,
  }
}

async function setup(data: EventTypeRolesDialogData) {
  const close = vi.fn()
  await TestBed.configureTestingModule({
    imports: [EventTypeRolesDialog, NoopAnimationsModule],
    providers: [
      { provide: MatDialogRef, useValue: { close } },
      { provide: MAT_DIALOG_DATA, useValue: data },
    ],
  }).compileComponents()

  const fixture = TestBed.createComponent(EventTypeRolesDialog)
  fixture.detectChanges()
  await fixture.whenStable()
  return { fixture, close }
}

type Harness = {
  onTemplateSelected: (id: EventTypeId) => void
  submit: () => void
  hasSelectedTemplateChange: boolean
  shouldWarnAboutTemplateNeeds: boolean
  selectedTemplateType: EventTypeId
}

function harness(fixture: ComponentFixture<EventTypeRolesDialog>): Harness {
  return fixture.componentInstance as unknown as Harness
}

describe('EventTypeRolesDialog', () => {
  it('retains existing archived custom need and caps archived historical counts while editing active roles', async () => {
    const active = 'role_0000000009_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const archived = 'role_0000000010_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    const inactive = 'role_0000000011_cccccccccccccccccccccccccccccccc'
    const role = (label: string, position: number, archived = false) => ({ label, position, archived, pluralLabel: label, masculineLabel: label, feminineLabel: label, masculinePluralLabel: label, femininePluralLabel: label })
    const {fixture, close} = await setup(dialogData({ roleSlots: {player: 1, [active]: 1, [archived]: 2}, roleCatalog: {
      player: role('Jeu', 0, true), [active]: role('Photo', 9), [archived]: role('Accueil', 10, true), [inactive]: role('Inactif', 11, true),
    }}))
    const h = fixture.componentInstance as unknown as Harness & {setRoleCount: (key:string,value:string)=>void; roleSlots: Record<string,number>}
    h.onTemplateSelected('match')
    fixture.detectChanges()
    expect(h.roleSlots[archived]).toBe(2)
    expect(h.roleSlots['player']).toBe(1)
    expect(fixture.nativeElement.textContent).not.toContain('Inactif')
    h.setRoleCount(active, '3')
    h.setRoleCount(archived, '9')
    h.submit()
    expect(close.mock.calls[0][0].roleSlots).toMatchObject({player:1,[active]:3,[archived]:2})
  })
  it('shows the warning while keeping a changed template selection reversible', async () => {
    const customSlots = { ...applyTemplate('cabaret'), player: 99 }
    const { fixture } = await setup(
      dialogData({ templateType: 'cabaret', roleSlots: customSlots }),
    )
    const h = harness(fixture)

    h.onTemplateSelected('match')
    fixture.detectChanges()

    expect(h.hasSelectedTemplateChange).toBe(true)
    expect(h.shouldWarnAboutTemplateNeeds).toBe(true)
    expect(fixture.nativeElement.textContent).toContain('Changement de format')
    expect(fixture.nativeElement.textContent).toContain('Appliquer ce format remplacera')
    expect(fixture.nativeElement.textContent).not.toContain('Ignorer')
  })

  it('removes the warning when the organizer selects the initial format again', async () => {
    const customSlots = { ...applyTemplate('cabaret'), player: 99 }
    const { fixture } = await setup(
      dialogData({ templateType: 'cabaret', roleSlots: customSlots }),
    )
    const h = harness(fixture)

    h.onTemplateSelected('match')
    h.onTemplateSelected('cabaret')
    fixture.detectChanges()

    expect(h.selectedTemplateType).toBe('cabaret')
    expect(h.hasSelectedTemplateChange).toBe(false)
    expect(h.shouldWarnAboutTemplateNeeds).toBe(false)
  })

  it('closes with the selected template and its normalized needs on apply', async () => {
    const customSlots = { ...applyTemplate('cabaret'), player: 99 }
    const { fixture, close } = await setup(
      dialogData({ templateType: 'cabaret', roleSlots: customSlots }),
    )
    const h = harness(fixture)

    h.onTemplateSelected('match')
    h.submit()

    expect(close).toHaveBeenCalledWith({
      templateType: 'match',
      roleSlots: applyTemplate('match'),
    })
  })

  it('returns undefined when the footer cancel button is clicked', async () => {
    const { fixture, close } = await setup(dialogData())

    const cancel = [...fixture.nativeElement.querySelectorAll('button')].find(
      (button: HTMLButtonElement) => button.textContent?.trim() === 'Annuler',
    ) as HTMLButtonElement
    cancel.click()

    expect(close).toHaveBeenCalledWith(undefined)
  })

  it('uses one footer apply action rather than an inline apply then save flow', async () => {
    const { fixture } = await setup(dialogData())
    const buttons = [...fixture.nativeElement.querySelectorAll('button')]

    expect(buttons.map((button: HTMLButtonElement) => button.textContent?.trim())).toEqual([
      'Annuler',
      'Appliquer',
    ])
  })

  it('does not render free role-count controls from story 22.2', async () => {
    const { fixture } = await setup(dialogData())

    expect(fixture.nativeElement.querySelector('app-role-slot-chip-set')).toBeNull()
  })

  it('initializes templateType from API value', async () => {
    const { fixture } = await setup(
      dialogData({ templateType: 'match', roleSlots: emptyRoleSlots() }),
    )
    expect(harness(fixture).selectedTemplateType).toBe('match')
  })
})
