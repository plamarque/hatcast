export const types = ['Personnage','Relation','Lieu','Situation','Émotion','Objet','Thème','Titre','Contrainte'] as const
export type Kind = typeof types[number]
export interface Ingredient {
  readonly id: string
  readonly kind: Kind
  readonly label: string
}

export function available(catalogue: readonly Ingredient[], selected: readonly Ingredient[], kind: Kind | null) {
  const used = new Set(selected.map(item => item.id))
  return catalogue.filter(item => {
    if (used.has(item.id)) return false
    used.add(item.id)
    return kind === null ? item.kind !== 'Contrainte' : item.kind === kind
  })
}

export function draw(catalogue: readonly Ingredient[], selected: readonly Ingredient[], kind: Kind | null, count: number, random = Math.random) {
  const pools = new Map<Kind, Ingredient[]>()
  for (const item of available(catalogue, selected, kind)) {
    const pool = pools.get(item.kind) ?? []
    pool.push(item)
    pools.set(item.kind, pool)
  }
  const result: Ingredient[] = []
  while (result.length < count && pools.size) {
    const choices = [...pools.values()]
    const pool = choices.length === 1 ? choices[0] : choices[Math.floor(random() * choices.length)]
    const index = Math.floor(random() * pool.length)
    result.push(pool.splice(index, 1)[0])
    if (!pool.length) pools.delete(result[result.length - 1].kind)
  }
  return result
}
