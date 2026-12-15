import { validateCatalogueDocument } from './advent-catalogue-validation.mjs'

/**
 * Build a private, read-only plan. Callers must keep rows out of logs and
 * revalidate the catalogue generation and target inside a transaction before
 * performing any later write.
 */
export function planChristmasStories(catalogue, targetRows) {
  validateCatalogueDocument(catalogue)
  if (!Array.isArray(targetRows)) throw new Error('Invalid target')
  const rows = new Map(targetRows.map(row => [row.anecdote_id, row]))
  if (rows.size !== targetRows.length) throw new Error('Duplicate target')
  const updates = []
  let missing = 0
  let unchanged = 0
  for (const entry of catalogue.christmas_contributions ?? []) {
    if (!entry.story) continue
    const target = rows.get(entry.anecdote_id)
    if (!target) { missing++; continue }
    const portrait = entry.portrait.object.slice('portraits/'.length)
    if (target.portrait_id !== entry.portrait_id || target.title !== entry.title.trim() ||
        target.portrait_name !== entry.name.trim() || target.portrait_ref !== portrait) {
      throw new Error('Target identity mismatch')
    }
    const story = entry.story.trim()
    if (target.story && target.story !== story) throw new Error('Target story differs')
    if (target.story === story) { unchanged++; continue }
    updates.push({ anecdote_id: entry.anecdote_id, story })
  }
  return { updates, missing, unchanged }
}
