import { describe, expect, it } from 'vitest'
import { available, draw, Ingredient, types } from './impro-game'
import data from '../../../../../../services/api/src/main/resources/impro-catalogue.json'

const catalogue = data as Ingredient[]

describe('Départs d’impro', () => {
  it('couvre les neuf types avec des identités uniques', () => {
    const counts = types.map(kind => catalogue.filter(item => item.kind === kind).length)
    expect(counts).toEqual([51, 29, 75, 69, 24, 58, 20, 15, 17])
    expect(catalogue).toHaveLength(358)
    expect(new Set(catalogue.map(item => item.id)).size).toBe(catalogue.length)
  })

  it('choisit le type avant la bribe même avec des stocks inégaux', () => {
    const sample: Ingredient[] = [
      { id: 'a', label: 'Un cuisinier', kind: 'Personnage' },
      { id: 'b', label: 'Une gare', kind: 'Lieu' },
      { id: 'c', label: 'Un phare', kind: 'Lieu' },
      { id: 'd', label: 'Un cockpit', kind: 'Lieu' },
    ]
    expect(draw(sample, [], null, 1, () => 0.49)).toEqual([sample[0]])
    expect(draw(sample, [], null, 1, () => 0.5)).toEqual([sample[2]])
    expect(draw(sample, [], null, 3, () => 0)).toEqual(sample.slice(0, 3))
    expect(draw(sample, sample.slice(0, 3), 'Lieu', 4)).toEqual([sample[3]])
  })

  it('exclut les contraintes du tirage libre et les autorise sur demande', () => {
    const items = draw(catalogue, [], null, 1000)
    expect(items).toHaveLength(341)
    expect(items.some(item => item.kind === 'Contrainte')).toBe(false)
    expect(new Set(items).size).toBe(items.length)
    expect(draw(catalogue, items, null, 1)).toEqual([])
    expect(draw(catalogue, items, 'Contrainte', 1)[0].kind).toBe('Contrainte')
  })

  it('libère une entrée retirée et exclut le rôle équivalent', () => {
    const chef: Ingredient = { id: 'chef', label: 'Un cuisinier', kind: 'Personnage' }
    const variant = { ...chef, label: 'Une cuisinière' }
    const distinct = { ...chef, id: 'chef-nage', label: 'Un cuisinier qui ne sait pas nager' }
    expect(available([variant, distinct], [chef], 'Personnage')).toEqual([distinct])
    expect(available([chef, variant, distinct], [], 'Personnage')).toEqual([chef, distinct])
  })

  it('ajoute quatre lieux et deux émotions sans répétition', () => {
    const places = draw(catalogue, [], 'Lieu', 4)
    const emotions = draw(catalogue, places, 'Émotion', 2)
    expect(new Set([...places, ...emotions]).size).toBe(6)
    expect(places.every(item => item.kind === 'Lieu')).toBe(true)
    expect(emotions.every(item => item.kind === 'Émotion')).toBe(true)
  })
})
