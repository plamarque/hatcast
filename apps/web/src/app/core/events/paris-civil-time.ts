/** Resolve a validated Paris civil time independently of the browser time zone. */
export function parisInstant(date: string, time: string): Date | null {
  const target = Date.parse(`${date}T${time.slice(0, 5)}:00Z`)
  if (!Number.isFinite(target)) return null
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', era: 'short', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  })
  // Offset candidates include historical offsets with seconds, as well as DST overlaps.
  const offsets = new Set<number>()
  for (const delta of [-172800000, 0, 172800000]) {
    const sample = new Date(target + delta)
    const parts = Object.fromEntries(format.formatToParts(sample).map(p => [p.type, p.value]))
    const year = parts['era'] === 'BC' ? 1 - Number(parts['year']) : Number(parts['year'])
    const local = new Date(0)
    local.setUTCFullYear(year, Number(parts['month']) - 1, Number(parts['day']))
    local.setUTCHours(Number(parts['hour']), Number(parts['minute']), Number(parts['second']), 0)
    offsets.add(local.getTime() - sample.getTime())
  }
  for (const offset of [...offsets].sort((a, b) => b - a)) {
    const candidate = new Date(target - offset)
    const parts = Object.fromEntries(format.formatToParts(candidate).map(p => [p.type, p.value]))
    if (`${parts['year'].padStart(4, '0')}-${parts['month']}-${parts['day']}` === date && `${parts['hour']}:${parts['minute']}:${parts['second']}` === `${time.slice(0, 5)}:00`) return candidate
  }
  return null
}

