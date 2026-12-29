import type { PollDetail } from '../../core/polls/poll-api.service'
import type { ParamMap } from '@angular/router'
import { parseAgendaFilterUuid } from '../../core/agenda/user-agenda-filters-storage'
import { saisonWorkspacePath } from '../../core/navigation/troupe-routes'

export function pollDeadlineLabel(deadline: string | null): string {
  if (!deadline) return 'Sans échéance'
  const value = new Date(deadline)
  if (Number.isNaN(value.getTime())) return 'Échéance inconnue'
  return 'Échéance le ' + new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Paris',
  }).format(value)
}

export function pollReturnPath(query: ParamMap, slug: string | null): string[] {
  const origin = query.get('returnTo')
  if (origin === 'troupe' && slug) return ['/troupes', slug]
  if (origin === 'agenda' || origin === 'accueil') return ['/', origin]
  const season = query.get('returnSeasonSlug')
  if (origin === 'season' && slug && season) return saisonWorkspacePath(slug, season)
  return slug ? ['/troupes', slug, 'sondages'] : ['/troupes']
}

export function pollReturnQuery(query: ParamMap): Record<string, string> {
  const origin = query.get('returnTo')
  if (origin === 'accueil') return { returnTo: origin }
  if (origin === 'agenda') {
    const troupeId = parseAgendaFilterUuid(query.get('returnTroupeId'))
    const seasonId = parseAgendaFilterUuid(query.get('returnSeasonId'))
    return {
      returnTo: origin,
      ...(troupeId ? { returnTroupeId: troupeId } : {}),
      ...(seasonId ? { returnSeasonId: seasonId } : {}),
      ...(query.get('returnView') === 'history' ? { returnView: 'history' } : {}),
    }
  }
  if (origin === 'troupe') return { returnTo: 'troupe' }
  if (origin === 'season') {
    const season = query.get('returnSeasonSlug')
    const view = query.get('returnView')
    return {
      returnTo: origin,
      ...(season ? { returnSeasonSlug: season } : {}),
      ...(view && ['agenda', 'history', 'stats'].includes(view) ? { returnView: view } : {}),
    }
  }
  return {}
}

export function pollReturnParams(query: ParamMap): Record<string, string> {
  const values = pollReturnQuery(query)
  if (values['returnTo'] === 'agenda') {
    return {
      ...(values['returnTroupeId'] ? { troupeId: values['returnTroupeId'] } : {}),
      ...(values['returnSeasonId'] ? { seasonId: values['returnSeasonId'] } : {}),
      ...(values['returnView'] === 'history' ? { view: 'history' } : {}),
    }
  }
  if (values['returnTo'] === 'season' && values['returnView']) return { view: values['returnView'] }
  return {}
}

export function pollResultCount(poll: PollDetail, choiceId: string): number {
  return poll.results?.choices.find(choice => choice.id === choiceId)?.count ?? 0
}

export function pollResultPercent(poll: PollDetail, choiceId: string): number {
  const total = poll.results?.respondentCount ?? 0
  return total ? Math.round(100 * pollResultCount(poll, choiceId) / total) : 0
}
