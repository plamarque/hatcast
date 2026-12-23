import { DatePipe, NgTemplateOutlet } from '@angular/common'
import { Component, input, output, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatCheckboxModule } from '@angular/material/checkbox'
import { MatIconModule } from '@angular/material/icon'
import { MatProgressBarModule } from '@angular/material/progress-bar'
import { MatRadioModule } from '@angular/material/radio'
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner'

import type { CompositionPoolPreviewSegment } from '../../core/composition/composition-api.service'
import type { PollVoter } from '../../core/polls/poll-api.service'
import type { SummaryRoleCandidate } from '../../core/availability/availability-api.service'
import { AvailabilityRecordedCandidates } from './availability-recorded-candidates'
import { CompositionPoolPreview } from '../composition/composition-pool-preview'
import { UserAvatarComponent } from '../user-avatar/user-avatar'
import type { PollRowKind } from './availability-vote.utils'

@Component({
  selector: 'app-availability-poll-row',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    MatCheckboxModule,
    MatRadioModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    CompositionPoolPreview,
    AvailabilityRecordedCandidates,
    UserAvatarComponent,
  ],
  templateUrl: './availability-poll-row.html',
  styleUrl: './availability-poll-row.scss',
})
export class AvailabilityPollRow {
  readonly rowKind = input.required<PollRowKind>()
  readonly roleKey = input<string | null>(null)
  readonly choiceMode = input<'checkbox' | 'radio' | 'label'>('checkbox')
  readonly resultsMode = input<'candidates' | 'voters' | 'aggregate' | 'hidden'>('candidates')
  readonly label = input.required<string>()
  readonly emoji = input<string | null>(null)
  readonly checked = input(false)
  readonly mandatory = input(false)
  protected readonly helpOpen = signal(false)
  readonly disabled = input(false)
  readonly fillPercent = input(0)
  readonly counterText = input('')
  readonly avatars = input<SummaryRoleCandidate[]>([])
  readonly voters = input<PollVoter[]>([])
  readonly expanded = input(false)
  readonly poolLoading = input(false)
  readonly poolSegments = input<CompositionPoolPreviewSegment[]>([])
  readonly poolShowChancePreview = input(false)
  readonly poolShowNeutral = input(false)
  readonly poolInteractive = input(false)
  readonly showRecorded = input(false)
  readonly showSnapshot = input(false)
  readonly snapshotAt = input<string | null>(null)
  readonly chanceProvenance = input<'observed' | 'reconstructed' | null>(null)
  readonly saving = input(false)
  readonly hasCandidates = input(false)

  readonly checkedChange = output<boolean>()
  readonly poolTrigger = output<void>()
  readonly poolSegmentTap = output<{ participantId: string; chancePercent: number | null }>()

  protected readonly hasMissingChance = (candidate: SummaryRoleCandidate): boolean => candidate.chancePercent == null
  protected readonly hasChance = (candidate: SummaryRoleCandidate): boolean => candidate.chancePercent != null
  protected readonly hasPublishedAssignment = (candidate: SummaryRoleCandidate): boolean => !!candidate.publishedAssignment

  protected onCheckboxChange(checked: boolean): void {
    if (this.disabled() || this.saving() || this.mandatory()) {
      return
    }
    this.checkedChange.emit(checked)
  }

  protected onPoolClick(event: MouseEvent): void {
    event.stopPropagation()
    if (!this.hasCandidates() && !this.poolLoading()) {
      return
    }
    this.poolTrigger.emit()
  }

  protected poolAriaLabel(): string {
    const label = this.label()
    const counter = this.counterText()
    if (this.resultsMode() === 'voters') return `Voir les votants pour ${label} (${this.voters().length})`
    if (counter.includes('/')) {
      return `Voir les candidats pour ${label} (${counter})`
    }
    return `Voir les ${counter || '0'} membres pour ${label}`
  }

  protected namedPeople() {
    return this.resultsMode() === 'voters'
      ? this.voters().map(voter => ({ ...voter, id: voter.userId }))
      : this.avatars().map(candidate => ({ ...candidate, id: candidate.participantId }))
  }

  protected visibleAvatars() {
    return this.namedPeople().slice(0, 3)
  }
}
