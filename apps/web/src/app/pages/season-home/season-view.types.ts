import type { MemberGender } from '../../core/account/member-gender'

/** Season workspace views — ADR 0012: Agenda | Historique | Statistiques (story 3.3 / 3.6). */
export type SeasonView = 'agenda' | 'history' | 'stats'

export interface EventFilterOption {
  id: string
  title: string
  startsAt?: string
  monthKey?: string
  templateType?: string
  archived?: boolean
  past?: boolean
  /** Dispos non ouvertes (story 3.21). */
  draft?: boolean
}

export interface ParticipantFilterOption {
  id: string | null
  label: string
  avatarUrl?: string | null
  gender?: MemberGender | null
}
