import { AdventChristmasMatching, type ChristmasMatchingView, type ChristmasMatchPair } from './advent-christmas-matching'
import { AdventAwardsPreviewTrigger } from './advent-awards-preview'
import { AdventResultPortrait, type AdventResultPortraitData } from './advent-result-portrait'
import { AdventAwardsFilm, AwardsFilm } from './advent-awards-film'
import { AdventPersonalFilm, type PersonalFilm } from './advent-personal-film'
import { MatDialog } from '@angular/material/dialog'
import { AdventElfPicker, type AdventElfImages, type AdventPortraitReward } from './advent-elf-picker'
import { MatExpansionModule } from '@angular/material/expansion';
import { Component, ElementRef, ViewChild, HostListener, signal, computed, inject, effect, afterNextRender, Injector } from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatMenuModule } from '@angular/material/menu'
import { MatRadioModule } from '@angular/material/radio'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { NavigationEnd, Router } from '@angular/router'
import { Subscription } from 'rxjs'
import { AuthApiService } from '../../core/auth/auth-api.service'
import { PushNotificationsService } from '../../core/push/push-notifications.service'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'

import { AdventRankingReplay, type AdventReplayEntry } from './advent-ranking-replay'
import { AdventPointTimeline, type AdventRankingStep } from './advent-point-timeline'

const REQUEST_TIMEOUT_MS = 10_000

class TransientReadError extends Error {}
class StaleRequestError extends Error {}
class ReplayBlockedError extends Error {}

interface AdventVoteTotals { total: number; counts: number[] }
interface BonusGift { name: string; points: number }
interface AdventAnswerState {
  status: 'available' | 'recorded' | 'closed' | 'unavailable'
  generation?: string
  replayToken?: string
  late?: boolean
  bonusAvailable?: boolean
  bonusGift?: BonusGift | null
}

interface AdventResult { answerId: string; day: number; selectedChoice: number; falseChoice: number; correct: boolean; responsePoints: number; participationPoints: number; bonusPoints: number; totalPoints: number; seen: boolean; explanation?: string | null; late?: boolean; stories?: (string | null)[] | null; bonus?: boolean; bonusAvailable?: boolean; bonusUnseen?: boolean; bonusGift?: BonusGift | null }

interface ClockProjection { date: string; effectiveInstant: string; nextMidnight: string; simulated: boolean }

type ChristmasFixture = 'sole' | 'shared' | 'participant' | 'participant-tied' | 'zero'
interface AdventRankingEntry extends AdventReplayEntry {
  rank: number
  tieReason?: 'CORRECT' | 'ANSWERS' | 'STREAK' | 'ATTAINMENT' | 'NAME' | 'ID' | null
  pointTimeline?: AdventRankingStep[]
}

interface AdventRankingRead {
  ranking: AdventRanking | null
  priorityResult?: AdventResult | null
  final?: boolean
}

type ChristmasMatchingRead = ChristmasMatchingView & {
  priorityResult?: AdventResult | null
  date?: string
  refreshAfterMs?: number
}

interface AdventRanking { score: number | null; rank: number | null; entries: AdventRankingEntry[] }

interface QuizEditContent { statements: string[]; stories: (string | null)[]; falseChoice: number; explanation: string | null }
interface QuizEditView { day: number; name: string; version: string; content: QuizEditContent }

interface CalendarDay { bonusPortraitName?: string; portraitName?: string; day: number; state: 'locked' | 'played' | 'today' | 'past-unplayed' | 'missing' | 'christmas'; outcome?: 'pending' | 'correct' | 'incorrect' | null; bonusState?: 'available' | 'recorded' | null; bonusElfDownload?: boolean }
interface History { quiz: FictionalQuiz; falseChoice: number | null; result: AdventResult | null }

interface FictionalQuiz { ownElf?: boolean; bonus?: boolean; portraitAwarded?: boolean; giftIllustration?: string | null; avatarPortrait?: string | null; day: number; name: string; portrait: string; statements: string[]; genericElf: boolean; stories?: (string | null)[] | null }

@Component({
  selector: 'app-advent-test',
  standalone: true,
  imports: [AdventAwardsFilm, AdventPersonalFilm, AdventAwardsPreviewTrigger, MatExpansionModule, MatButtonModule, MatIconModule, MatMenuModule, MatRadioModule, MatFormFieldModule, MatInputModule, NgTemplateOutlet, AdventRankingReplay, AdventPointTimeline, AdventChristmasMatching],
  templateUrl: './advent-test.html',
  styleUrls: ['./advent-christmas.scss', './advent-test.scss', './advent-film-controls.scss', './advent-waiting.scss', './advent-result.scss', './advent-result-votes.scss', './advent-elf-portraits.scss', './advent-ranking.scss', './advent-calendar.scss', './advent-illustrated.scss', './advent-welcome.scss', './advent-controls.scss', './advent-reminder.scss'],
})
export class AdventTest {
  private readonly auth = inject(AuthApiService)
  private readonly router = inject(Router)
  private readonly dialog = inject(MatDialog)
  private readonly portraitAwarded = signal(false)
  readonly otherResult = signal<{ result: AdventResult; content: FictionalQuiz; forAnswer: string } | null>(null)

  canAdmire(content: FictionalQuiz): boolean {
    return !content.genericElf && !!content.portrait
  }

  openResultPortrait(content: FictionalQuiz, event: MouseEvent): void {
    if (this.loading() || !this.result() || this.resultContent() !== content) return
    if (content.ownElf) {
      this.openElfPicker(content)
      return
    }
    if (!this.canAdmire(content)) return
    this.dialog.open<AdventResultPortrait, AdventResultPortraitData>(AdventResultPortrait, {
      data: { name: content.name, portrait: content.portrait },
      width: 'min(460px, calc(100vw - 24px))', maxWidth: 'none',
      restoreFocus: event.currentTarget instanceof HTMLElement ? event.currentTarget : true,
    })
  }

  openElfPicker(content: FictionalQuiz): void {
    if (!content.ownElf) return
    const identity = this.auth.sessionUser()?.id ?? null
    const epoch = this.projectionEpoch
    this.dialog.open<AdventElfPicker, AdventElfImages>(AdventElfPicker, {
      data: {
        portrait: content.portrait,
        avatarPortrait: content.avatarPortrait,
        giftIllustration: content.giftIllustration,
        portraitAvailable: !content.genericElf,
        bonusAvailable: !content.portraitAwarded && !this.portraitAwarded(),
        savePortrait: async () => {
          if (!this.contextCurrent(epoch, identity)) throw new StaleRequestError()
          const reward = await this.requestJson<AdventPortraitReward>(
            `/v1/advent/doors/${content.day}/portrait?bonus=${!!content.bonus}`,
            { method: 'POST', credentials: 'include', cache: 'no-store', headers: { ...this.csrfHeaders(), ...this.sessionHeaders() } },
          )
          if (!this.contextCurrent(epoch, identity)) throw new StaleRequestError()
          if (!reward.simulated) void this.auth.getMe()
          this.portraitAwarded.set(true)
          return reward
        },
      },
      width: 'min(410px, calc(100vw - 24px))', maxWidth: 'none',
    })
  }

  private async loadOtherResult(current: AdventResult): Promise<void> {
    if (current.bonus === undefined || (!current.bonus && current.bonusAvailable)) return
    const options: RequestInit = { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }
    const door = `/v1/advent-test/doors/${current.day}`
    const query = `?bonus=${!current.bonus}`
    try {
      const result = await this.requestJson<AdventResult | null>(`${door}/result${query}`, options, true)
      if (!result || result.day !== current.day || !!result.bonus === !!current.bonus || this.result()?.answerId !== current.answerId) return
      const content = await this.requestJson<FictionalQuiz | null>(door + query, options, true)
      if (content && this.result()?.answerId === current.answerId) this.otherResult.set({ result, content, forAnswer: current.answerId })
    } catch { /* The displayed result remains usable when its companion cannot be retrieved. */ }
  }

  focusElfResult(event: Event, bonus: boolean): void {
    event.preventDefault()
    const tab = event.currentTarget as HTMLElement
    const target = bonus ? '#advent-result-tab-bonus' : '#advent-result-tab-daily'
    tab.parentElement?.querySelector<HTMLElement>(target)?.focus()
  }

  async switchElfResult(current: AdventResult): Promise<void> {
    const other = this.otherResult()
    if (this.loading() || !other || other.forAnswer !== current.answerId) return
    this.loading.set(true)
    this.error.set(false)
    this.portraitAwarded.set(false)
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    try {
      if (!(await this.acknowledgeDisplayedResult(current))) throw new Error('Result not acknowledged')
      await this.showResult(other.result, this.historicalResult(), undefined, false, this.calendarResult())
    } catch (error) {
      if (!(error instanceof StaleRequestError) && this.contextCurrent(epoch, identity)) {
        this.selectedBonus.set(current.bonus === true)
        this.error.set(true)
      }
    } finally { if (this.contextCurrent(epoch, identity)) this.loading.set(false) }
  }

  private readonly push = inject(PushNotificationsService)
  private readonly analytics = inject(ProductAnalyticsService)
  private lastTrackedScreen = ''
  readonly reminderEnabled = signal<boolean | null>(null)
  readonly previewReminderEnabled = signal(false)
  readonly reminderDeviceOwned = signal(false)
  readonly reminderBusy = signal(false)
  private readonly reminderLoadFailed = signal(false)
  readonly reminderMessage = signal('')
  private reminderEpoch = 0

  private async reminderRequest(path: string, method = 'GET', body?: unknown): Promise<any> {
    const response = await fetch(`${this.api}/${path}`, { method, credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: { ...this.sessionHeaders(), 'X-Advent-User': this.identity ?? '', ...(method === 'GET' ? {} : { ...this.csrfHeaders(), 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
    if (!response.ok) throw new Error('Reminder request failed')
    return response.status === 204 || path === 'reminder-device' || path === 'test-reminder-device' ? null : response.json()
  }

  readonly testReminderMessage = signal('')
  readonly testReminderBusy = signal(false)
  private notificationParametersConsumed = false

  async sendTestReminder(): Promise<void> {
    const date = this.simulatedDate()
    if (!this.testMode() || !this.testControls() || this.testReminderBusy() || !date || !/^2026-12-(0[1-9]|1[0-9]|2[0-4])$/.test(date)) {
      this.testReminderMessage.set('Choisis un jour du 1er au 24 décembre pour tester le rappel.')
      return
    }
    const identity = this.identityEpoch
    const context = this.projectionEpoch
    this.testReminderBusy.set(true); this.testReminderMessage.set('')
    try {
      let subscription: PushSubscriptionJSON | null = null
      const device = await this.push.activateAdventDevice(async value => {
        if (identity !== this.identityEpoch || context !== this.projectionEpoch || !this.testMode()) return false
        await this.reminderRequest('test-reminder-device', 'PUT', value)
        subscription = value
        return identity === this.identityEpoch && context === this.projectionEpoch && this.testMode()
      })
      if (identity !== this.identityEpoch || context !== this.projectionEpoch || !this.testMode()) return
      if (!device.endpoint || !subscription) { this.testReminderMessage.set(device.message ?? 'Active les notifications sur cet appareil.'); return }
      await this.reminderRequest('test-reminder', 'POST', subscription)
      if (identity === this.identityEpoch && context === this.projectionEpoch) this.testReminderMessage.set('Envoi accepté. Vérifie la réception sur cet appareil.')
    } catch { if (identity === this.identityEpoch && context === this.projectionEpoch) this.testReminderMessage.set('Envoi non confirmé. Vérifie ton appareil avant de réessayer.') }
    finally { this.testReminderBusy.set(false) }
  }

  async loadReminder(): Promise<void> {
    if (this.testMode()) return
    const identity = this.identityEpoch
    const revision = ++this.reminderEpoch
    try {
      const preference = await this.reminderRequest('reminder-preference')
      if (identity !== this.identityEpoch || revision !== this.reminderEpoch || this.testMode()) return
      const endpoint = await this.push.adventDeviceEndpoint()
      const device = endpoint ? await this.reminderRequest('reminder-device/status', 'POST', { endpoint }) : { owned: false }
      if (identity !== this.identityEpoch || revision !== this.reminderEpoch || this.testMode()) return
      this.reminderEnabled.set(preference.enabled)
      this.reminderDeviceOwned.set(device.owned)
    } catch { if (identity === this.identityEpoch && revision === this.reminderEpoch) this.reminderLoadFailed.set(true) }
  }

  async changeReminder(enabled: boolean, deviceOnly = false): Promise<void> {
    if (this.reminderBusy() || this.testMode()) return
    this.reminderEpoch++
    const identity = this.identityEpoch
    this.reminderBusy.set(true); this.reminderMessage.set('')
    try {
      let endpoint: string | undefined
      if (enabled) {
        const device = await this.push.activateAdventDevice(async subscription => {
          if (identity !== this.identityEpoch) return false
          await this.reminderRequest('reminder-device', 'PUT', subscription)
          return identity === this.identityEpoch
        })
        if (identity !== this.identityEpoch) return
        if (!device.endpoint) { this.reminderMessage.set(device.message ?? 'Réessaie plus tard.'); return }
        endpoint = device.endpoint
        this.reminderDeviceOwned.set(true)
      }
      if (!deviceOnly) {
        const preference = await this.reminderRequest('reminder-preference', 'PUT', { enabled, endpoint })
        if (identity !== this.identityEpoch) return
        this.reminderEnabled.set(preference.enabled)
      }
    } catch { if (identity === this.identityEpoch) this.reminderMessage.set('Impossible de modifier les rappels. Réessaie.') }
    finally { if (identity === this.identityEpoch) this.reminderBusy.set(false) }
  }

  async onReminderChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    if (this.testMode()) { this.previewReminderEnabled.set(input.checked); return }
    const desired = input.checked
    input.checked = this.reminderEnabled() === true
    await this.changeReminder(desired)
    input.checked = this.reminderEnabled() === true
  }
  readonly openingReplayDate = signal<string | null>(null)
  readonly openingReplayError = signal('')
  readonly openingReplayBusy = signal(false)
  readonly openingReplayOutcome = signal<'confirm' | 'uncertain' | 'logout-failed'>('confirm')
  private openingReplayUncertain = false
  @ViewChild('openingReplayCancel') private openingReplayCancel?: ElementRef<HTMLElement>
  @ViewChild('openingReplayButton', { read: ElementRef }) private openingReplayButton?: ElementRef<HTMLElement>
  @ViewChild('previewReplayButton', { read: ElementRef }) private previewReplayButton?: ElementRef<HTMLElement>
  @ViewChild('personalResetHeading') private personalResetHeading?: ElementRef<HTMLElement>

  async prepareOpeningReplay(): Promise<void> {
    if (!this.testMode() || this.openingReplayBusy() || this.pendingMutations() > 0) return
    const identity = this.auth.sessionUser()?.id
    if (!identity) return
    this.openingReplayBusy.set(true); this.openingReplayError.set(''); this.openingReplayDate.set(null); this.openingReplayOutcome.set('confirm'); this.openingReplayUncertain = false
    try {
      const response = await fetch(`${this.api}/entry/replay`, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: { ...this.sessionHeaders(), 'X-Advent-User': identity } })
      if (!response.ok || identity !== this.auth.sessionUser()?.id) throw new Error('Preparation failed')
      const preparation = await response.json() as { date: string; eligible: boolean; reason?: string }
      if (identity !== this.auth.sessionUser()?.id) throw new Error('Session changed')
      if (!preparation.eligible) {
        this.openingReplayError.set(preparation.reason === 'missing-quiz' ? 'Aucun quiz n’est disponible pour la date ordinaire de développement.' : 'La date ordinaire de développement est hors de la période des quiz.')
        return
      }
      this.openingReplayDate.set(preparation.date)
      setTimeout(() => this.openingReplayCancel?.nativeElement?.focus())
    } catch { this.openingReplayError.set('Impossible de préparer le rejeu. Vérifie ta session et réessaie.') }
    finally { this.openingReplayBusy.set(false) }
  }

  cancelOpeningReplay(): void {
    this.openingReplayDate.set(null)
    setTimeout(() => this.openingReplayButton?.nativeElement?.focus())
  }

  async confirmOpeningReplay(): Promise<void> {
    const date = this.openingReplayDate()
    const identity = this.auth.sessionUser()?.id
    if (!date || !identity || !this.testMode() || this.openingReplayOutcome() !== 'confirm' || this.openingReplayBusy() || this.pendingMutations() > 0) return
    this.openingReplayBusy.set(true); this.openingReplayError.set('')
    try {
      const response = await fetch(`${this.api}/entry/replay`, { method: 'POST', credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: { ...this.csrfHeaders(), ...this.sessionHeaders(), 'X-Advent-User': identity, 'Content-Type': 'application/json' }, body: JSON.stringify({ date }) })
      if (!response.ok || identity !== this.auth.sessionUser()?.id) throw new Error('Replay outcome uncertain')
      await this.signOutAfterReplay()
    } catch {
      this.openingReplayUncertain = true
      this.openingReplayOutcome.set('uncertain')
      this.openingReplayError.set('Impossible de confirmer si ta réponse a été effacée. Ne relance pas cette suppression ; déconnecte-toi puis vérifie à la connexion.')
    } finally { this.openingReplayBusy.set(false) }
  }

  private async signOutAfterReplay(): Promise<void> {
    let loggedOut = false
    try { loggedOut = await this.auth.logout() } catch { /* retry is available below */ }
    if (loggedOut) {
      await this.router.navigateByUrl('/connexion')
    } else {
      this.openingReplayOutcome.set('logout-failed')
      this.openingReplayError.set(this.openingReplayUncertain ? 'Le résultat de la suppression reste incertain et la déconnexion a échoué. Réessaie la déconnexion.' : 'La préparation est terminée, mais la déconnexion a échoué. Réessaie la déconnexion avant de te reconnecter.')
    }
  }

  async retryOpeningReplayLogout(): Promise<void> {
    if (this.openingReplayBusy() || this.openingReplayOutcome() !== 'logout-failed') return
    this.openingReplayBusy.set(true)
    try { await this.signOutAfterReplay() }
    catch { this.openingReplayError.set('La déconnexion a échoué. Réessaie la déconnexion avant de te reconnecter.') }
    finally { this.openingReplayBusy.set(false) }
  }

  async leaveUncertainReplay(): Promise<void> {
    if (this.openingReplayBusy() || this.openingReplayOutcome() !== 'uncertain') return
    this.openingReplayBusy.set(true)
    try {
      const ok = await this.auth.logout()
      if (ok) await this.router.navigateByUrl('/connexion')
      else { this.openingReplayOutcome.set('logout-failed'); this.openingReplayError.set('Le résultat de la suppression reste incertain et la déconnexion a échoué. Réessaie la déconnexion.') }
    } catch { this.openingReplayOutcome.set('logout-failed'); this.openingReplayError.set('Le résultat de la suppression reste incertain et la déconnexion a échoué. Réessaie la déconnexion.') }
    finally { this.openingReplayBusy.set(false) }
  }

  readonly closeError = signal(false)
  readonly closingExperience = signal(false)

  async closeExperience(): Promise<void> {
    if (this.openingReplayBusy() || this.openingReplayDate() || this.closingExperience() || this.loading() || this.submitting() || this.pendingMutations() > 0 || this.closingDay() !== null) return
    if (this.archived() || this.unavailable()) {
      await this.leaveExperience()
      return
    }
    const identity = this.auth.sessionUser()?.id ?? null
    this.closingExperience.set(true)
    this.closeError.set(false)
    try {
      const response = await fetch(`${this.api}/entry/dismiss`, { method: 'POST', credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: { ...this.csrfHeaders(), ...this.sessionHeaders() } })
      if (identity !== (this.auth.sessionUser()?.id ?? null)) throw new Error('Dismissal failed')
      if (!response.ok && response.status !== 404 && response.status !== 403) throw new Error('Dismissal failed')
      await this.leaveExperience()
    } catch {
      if (identity === (this.auth.sessionUser()?.id ?? null)) {
        this.closeFilm()
        this.closeError.set(true)
      }
    }
    finally { this.closingExperience.set(false) }
  }

  async leaveExperience(): Promise<void> {
      const target = sessionStorage.getItem('hatcast-advent-return') || '/accueil'
      sessionStorage.removeItem('hatcast-advent-return')
      await this.router.navigateByUrl(target.startsWith('/') && !target.startsWith('//') && !target.startsWith('/avent') ? target : '/accueil')
  }
  private requestedDay: number | null = this.dayFromUrl()
  protected personalFilmRequested = this.personalFilmFromUrl()
  private dayQueryKey = this.dayKeyFromUrl()
  private navigationSubscription?: Subscription
  private dayKeyFromUrl(): string {
    const query = this.router.parseUrl(this.router.url).queryParamMap
    return JSON.stringify([query.getAll('jour'), query.getAll('preview'), query.getAll('film')])
  }
  private personalFilmFromUrl(): boolean {
    const params = this.router.parseUrl(this.router.url).queryParams
    return params['film'] === 'perso' && !('jour' in params || 'preview' in params || 'test' in params)
  }
  private dayFromUrl(): number | null {
    const values = this.router.parseUrl(this.router.url).queryParamMap.getAll('jour')
    if (values.length !== 1 || !/^(?:[1-9]|1[0-9]|2[0-4])$/.test(values[0])) return null
    return Number(values[0])
  }
  private identity = this.auth.sessionUser()?.id ?? null
  private projectionEpoch = 0
  private identityEpoch = 0
  constructor() {
    effect(() => {
      let screen: 'ranking' | 'gifts' | 'quiz' | 'result' | null = null
      let day: number | undefined
      if (!this.testMode() && !this.productionPreview() && !this.selectedFutureTestDay() && !this.welcome() && !this.replayReloading() && !this.replayReloadFailed()) {
        if (this.bonusOffer()) { screen = 'gifts'; day = this.selectedDay() }
        else if (this.history()) { screen = this.history()?.result ? 'result' : 'quiz'; day = this.history()?.quiz.day }
        else if (this.calendarOpen()) screen = 'gifts'
        else if (this.rankingOpen()) screen = 'ranking'
        else if (!this.transitionRequired() && !this.unavailable() && this.result()) { screen = 'result'; day = this.result()?.day }
        else if (!this.transitionRequired() && !this.unavailable() && this.quiz() && this.answerState() === 'available') { screen = 'quiz'; day = this.selectedDay() }
        else if (!this.transitionRequired() && !this.unavailable() && !this.quiz() && this.preview()) { screen = 'gifts'; day = this.selectedDay() }
      }
      const key = screen ? `${screen}:${day ?? ''}` : ''
      if (key !== this.lastTrackedScreen) {
        this.lastTrackedScreen = key
        if (screen) this.analytics.captureAdventScreen(screen, day)
      }
    })
    effect(() => {
      const relevant = !!this.result() || !!this.history()?.result || (!!this.quiz() && this.answerState() === 'recorded')
      if (relevant && this.memberMode && this.reminderEnabled() === null && !this.reminderBusy() && !this.reminderLoadFailed()) {
        void this.loadReminder()
      }
    })
    effect(() => {
      const identity = this.auth.sessionUser()?.id ?? null
      if (identity === this.identity) return
      this.identity = identity
      this.requestedDay = this.dayFromUrl()
      this.personalFilmRequested = this.personalFilmFromUrl()
      this.reminderLoadFailed.set(false); this.previewReminderEnabled.set(false); this.reminderEnabled.set(null); this.reminderDeviceOwned.set(false); this.reminderBusy.set(false); this.reminderMessage.set('')
      this.discoveryAttempt = null
      this.identityEpoch++
      this.personalResetConfirm.set(null)
      this.replayReloading.set(false); this.replayReloadFailed.set(false)
      this.projectionEpoch++; this.clearChristmasMatching()
      this.calendarDays.set([]); this.calendarOpen.set(false); this.welcome.set(false); this.discoveryError.set(false)
      this.result.set(null); this.resultContent.set(null); this.history.set(null)
      this.christmasFixture.set(null)
      this.closeRanking()
      this.christmasBoard.set(null); this.christmasScore.set(null); this.christmasPlace.set(null); this.christmasVictory.set(null); this.christmasPreviewOpen.set(false)
      this.quiz.set(null); this.preview.set(null); this.clearVisibilityListener(); this.stopWaiting()
      this.loading.set(false); this.submitting.set(false); this.closingDay.set(null)
      this.error.set(false); this.rankingError.set(false); this.christmasError.set(false); this.calendarActionMessage.set('')
      this.awardsPublished.set(false)
      this.canPublishAwards.set(false)
      this.film.set(null)
      this.filmUpload?.abort()
      this.activeFilm.set(null)
      this.personalFilm.set(null)
      this.availableFilm.set(null)
      this.generation = null; this.replayToken = null; this.sessionId = null; this.recordedLate = false
      this.selectedBonus.set(false); this.bonusOffer.set(false); this.bonusGift.set(null)
      this.recordedBonusAvailable = false; this.recordedBonusGift = null
      clearTimeout(this.editorRefreshTimer); this.editorListEpoch++; this.editorRetryDelay = 1000; this.editDraft.set(null); this.editDirty.set(false); this.editMessage.set(''); this.editableDays.set([]); this.quizEditing.set(false); this.guestPlay.set(false); this.editBusy.set(false); this.editConflict.set(false); this.choice.set(null); this.answerState.set('checking'); this.testControls.set(false); this.testMode.set(false); this.productionPreview.set(false); this.sessionChanged.set(false)
      if (identity) void this.start()
    })
  }
  readonly welcome = signal(false)
  readonly welcomePreview = signal(false)
  readonly confirmationPreview = signal(false)
  readonly discoveryError = signal(false)
  private discoveryAttempt: string | null = null
  @ViewChild("welcomeHeading") private welcomeHeading?: ElementRef<HTMLElement>
  @ViewChild("christmasHeading") private christmasHeading?: ElementRef<HTMLElement>
  readonly quizEditing = signal(false)
  readonly editableDays = signal<number[]>([])
  private editorRefreshTimer: ReturnType<typeof setTimeout> | undefined
  private editorListEpoch = 0
  private editorRetryDelay = 1000
  private async loadEditableDays(): Promise<void> {
    const identity = this.identityEpoch
    const revision = ++this.editorListEpoch
    clearTimeout(this.editorRefreshTimer)
    this.editableDays.set([])
    if (!this.quizEditing()) return
    try {
      const response = await fetch('/v1/advent/editor/days', { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
      if (!response.ok) throw new Error('Editor list unavailable')
      const result = await response.json() as { days: number[]; refreshAfterMs?: number }
      if (!Array.isArray(result.days)) throw new Error('Invalid editor list')
      if (identity === this.identityEpoch && revision === this.editorListEpoch && this.quizEditing() && Array.isArray(result.days)) {
        this.editableDays.set(result.days)
        this.editorRetryDelay = 1000
        const delay = Math.max(1, Math.min(21_600_000, Number(result.refreshAfterMs) || 21_600_000))
        this.editorRefreshTimer = setTimeout(() => void this.loadEditableDays(), delay)
      }
    } catch {
      if (identity === this.identityEpoch && revision === this.editorListEpoch && this.quizEditing()) {
        const delay = this.editorRetryDelay
        this.editorRetryDelay = Math.min(delay * 2, 30_000)
        this.editorRefreshTimer = setTimeout(() => void this.loadEditableDays(), delay)
      }
    }
  }
  readonly editDraft = signal<QuizEditView | null>(null)
  readonly editDirty = signal(false)
  canLeaveEditor(): boolean { return !this.editDirty() || window.confirm('Quitter et perdre le brouillon non enregistré ?') }
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { if (this.editDirty()) { event.preventDefault(); event.returnValue = '' } }
  readonly editMessage = signal('')
  readonly editBusy = signal(false)
  readonly editConflict = signal(false)

  async loadEditor(day: number, discard = false): Promise<void> {
    if (!this.quizEditing() || this.editBusy()) return
    if (this.editDirty() && !discard && !window.confirm('Abandonner les modifications non enregistrées ?')) return
    if (discard && !window.confirm('Recharger effacera ton brouillon. Continuer ?')) return
    const identity = this.identityEpoch
    this.editBusy.set(true); this.editMessage.set('')
    try {
      const response = await fetch(`/v1/advent/editor/${day}${this.selectedBonus() ? "?bonus=true" : ""}`, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
      if (identity !== this.identityEpoch) return
      if (!response.ok) { this.editMessage.set(response.status === 410 ? 'Ce quiz ne peut plus être modifié : son jour a commencé.' : 'Ce quiz est indisponible ou tu ne peux pas le modifier.'); return }
      const view = await response.json() as QuizEditView
      if (identity !== this.identityEpoch) return
      this.editDraft.set(view); this.editDirty.set(false); this.editConflict.set(false)
      setTimeout(() => document.getElementById('advent-editor-title')?.focus())
    } catch { if (identity === this.identityEpoch) this.editMessage.set('Impossible de charger le quiz. Réessaie.') }
    finally { if (identity === this.identityEpoch) this.editBusy.set(false) }
  }

  editField(field: 'statements' | 'stories', index: number, value: string): void {
    this.editDirty.set(true)
    this.editDraft.update(draft => {
      if (!draft) return null
      const values = [...draft.content[field]]; values[index] = field === 'stories' && !value ? null : value
      return { ...draft, content: { ...draft.content, [field]: values } }
    })
  }
  editExplanation(value: string): void { this.editDirty.set(true); this.editDraft.update(draft => draft && ({ ...draft, content: { ...draft.content, explanation: value || null } })) }
  editFalseChoice(value: number): void { this.editDirty.set(true); this.editDraft.update(draft => draft && ({ ...draft, content: { ...draft.content, falseChoice: value } })) }
  closeEditor(): void { if (this.editDirty() && !window.confirm('Abandonner les modifications non enregistrées ?')) return; this.editDraft.set(null); this.editDirty.set(false); this.editMessage.set(''); this.editConflict.set(false); setTimeout(() => document.getElementById('advent-edit-button')?.focus()) }

  async saveEditor(): Promise<void> {
    const draft = this.editDraft()
    if (!draft || this.editBusy() || this.editConflict()) return
    const identity = this.identityEpoch
    this.editBusy.set(true); this.editMessage.set('')
    const content = { ...draft.content, stories: draft.content.stories.map(value => value?.trim() ? value : null), explanation: draft.content.explanation?.trim() ? draft.content.explanation : null }
    try {
      const response = await fetch(`/v1/advent/editor/${draft.day}${this.selectedBonus() ? "?bonus=true" : ""}`, { method: 'PUT', credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: { ...this.csrfHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ version: draft.version, content }) })
      if (identity !== this.identityEpoch) return
      if (response.status === 409) { this.editConflict.set(true); this.editMessage.set('Ce quiz a été modifié ailleurs. Ton brouillon est conservé ; copie-le avant de recharger.'); return }
      if (response.status === 410) { this.editableDays.update(days => days.filter(day => day !== draft.day)); this.editMessage.set('Le jour du quiz a commencé. Ton brouillon est conservé mais ne peut plus être enregistré.'); return }
      if (!response.ok) { this.editMessage.set('Enregistrement impossible. Vérifie les champs et réessaie ; ton brouillon est conservé.'); return }
      const saved = await response.json() as QuizEditView
      if (identity !== this.identityEpoch) return
      this.quiz.update(quiz => quiz && quiz.day === saved.day ? { ...quiz, statements: [...saved.content.statements], stories: [...saved.content.stories] } : quiz); this.editDraft.set(null); this.editDirty.set(false); this.editConflict.set(false); this.editMessage.set('Modifications enregistrées.'); setTimeout(() => document.getElementById('advent-edit-success')?.focus())
    } catch { if (identity === this.identityEpoch) this.editMessage.set('Enregistrement non confirmé. Ton brouillon est conservé ; vérifie avant de réessayer.') }
    finally { if (identity === this.identityEpoch) this.editBusy.set(false) }
  }

  readonly guestPlay = signal(false)
  readonly testControls = signal(false)
  readonly testMode = signal(false)
  readonly productionPreview = signal(false)
  readonly pendingMutations = signal(0)
  readonly resetConfirm = signal(false)
  readonly personalResetConfirm = signal<'calendar' | 'replay' | null>(null)
  readonly replayReloadFailed = signal(false)
  readonly replayReloading = signal(false)
  get memberMode(): boolean { return !this.testMode() }
  async toggleTestMode(): Promise<void> {
    if (!this.testControls() || this.loading() || this.submitting() || this.closingDay() !== null || this.pendingMutations()) return
    const identity = this.auth.sessionUser()?.id ?? null
    const identityEpoch = this.identityEpoch
    const enabled = !this.testMode()
    const previousScreen = this.calendarOpen() ? 'calendar' : this.rankingOpen() ? 'ranking' : null
    this.projectionEpoch++; this.clearChristmasMatching()
    this.testMode.set(enabled)
    this.resetConfirm.set(false)
    this.personalResetConfirm.set(null)
    this.simulatedDate.set(enabled ? (this.clockDate() && this.clockDate()! >= '2026-12-01' && this.clockDate()! <= '2027-01-15' ? this.clockDate() : '2026-12-01') : null)
    await this.start(enabled)
    if (identityEpoch === this.identityEpoch && identity === (this.auth.sessionUser()?.id ?? null) && !this.error() && !this.unavailable() && !this.result() && !this.transitionRequired() && !this.welcome()) {
      if (!enabled && previousScreen === 'calendar') await this.openCalendar()
      if (!enabled && previousScreen === 'ranking') await this.openRanking()
    }
  }
  private readonly api = '/v1/advent'
  readonly ranking = signal<AdventRanking | null>(null)
  readonly failedRankingPortraits = signal<ReadonlySet<string>>(new Set())
  failRankingPortrait(url: string): void { this.failedRankingPortraits.update(failed => new Set([...failed, url])) }
  readonly expandedRankingEntry = signal<AdventRankingEntry | null>(null)
  private readonly injector = inject(Injector)
  readonly activeRace = signal<AdventRanking | null>(null)
  readonly raceOpen = computed(() => this.rankingOpen() && !this.fictionalRanking() &&
    this.activeRace() !== null && this.activeRace() === this.ranking())
  @ViewChild('raceButton', { read: ElementRef }) private raceButton?: ElementRef<HTMLButtonElement>

  closeRace(): void {
    this.activeRace.set(null)
    afterNextRender(() => this.raceButton?.nativeElement.focus(), { injector: this.injector })
  }

  readonly fictionalRanking = signal<AdventRanking | null>(null)
  private lastFictionalRanking: AdventRanking | null = null
  generateFictionalRanking(): void {
    const board = this.ranking()
    if (!board || !this.rankingOpen() || !this.testControls() || !this.testMode() || this.productionPreview() || this.sessionChanged()) return
    // Each total is attainable by answering correctly on that many days.
    const randomScore = (): number => {
      const days = Math.floor(Math.random() * 25)
      return 11 * days + 2 * Math.floor(days / 3)
    }
    const scores = board.entries.map(() => randomScore())
    if (scores.length > 1) {
      const first = Math.floor(Math.random() * scores.length)
      let second = Math.floor(Math.random() * (scores.length - 1))
      if (second >= first) second++
      scores[second] = scores[first]
    }
    let personalScore = randomScore()
    const previous = this.lastFictionalRanking
    // Even a repeated random draw must visibly change the distribution.
    const signature = (entries: AdventRanking['entries']): string =>
      JSON.stringify(entries.map(entry => [entry.name, entry.mine, entry.score]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))))
    if (previous && signature(previous.entries) === signature(board.entries.map((entry, index) => ({ ...entry, score: scores[index] }))) &&
      (board.entries.some(entry => entry.mine) || previous.score === personalScore)) {
      const replacement = (scores[0] ?? personalScore) === 0 ? 1 : 0
      scores.fill(replacement)
      personalScore = replacement
    }
    const entries = board.entries.map((entry, index) => ({ ...entry, score: scores[index] }))
      .sort((a, b) => b.score - a.score)
    for (let i = 0; i < entries.length; i++) {
      let last = i
      while (last + 1 < entries.length && entries[last + 1].score === entries[i].score) last++
      for (let j = i; j <= last; j++) entries[j].rank = last + 1
      i = last
    }
    const mine = entries.find(entry => entry.mine)
    this.lastFictionalRanking = { entries, score: mine?.score ?? personalScore, rank: mine?.rank ?? null }
    this.fictionalRanking.set(this.lastFictionalRanking)
  }
  restoreCalculatedRanking(): void { this.fictionalRanking.set(null); setTimeout(() => this.openingReplayButton?.nativeElement.focus()) }
  isTied(board: AdventRanking, rank: number): boolean { return board.entries.filter(entry => entry.rank === rank).length > 1 }
  readonly calendarOpen = signal(false)
  readonly calendarDays = signal<CalendarDay[]>([])
  readonly closingDay = signal<number | null>(null)
  readonly calendarActionMessage = signal('')
  readonly christmasError = signal(false)
  readonly matching = signal<ChristmasMatchingView | null>(null)
  readonly christmasResultSeen = signal(false)
  readonly christmasPreviewFarewell = signal(false)
  readonly awardsPublished = signal(false)
  readonly film = signal<AwardsFilm | null>(null)
  readonly uploadProgress = signal<number | null>(null)
  readonly activeFilm = signal<{ id: string; draft: boolean } | null>(null)
  readonly personalFilm = signal<PersonalFilm | null>(null)
  readonly availableFilm = signal<PersonalFilm | null>(null)
  readonly viewingFilm = computed(() => !!this.activeFilm() || !!this.personalFilm())
  private filmUpload?: AbortController

  private readonly watchFilm = effect(() => {
    const viewer = this.activeFilm()
    if (viewer && (viewer.id !== this.film()?.id || (!viewer.draft && !this.awardsVisible()))) {
      this.activeFilm.set(null)
    }
  })

  async uploadFilm(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0]
    input.value = ''
    if (!file || this.publicationBusy() || !this.canPublishAwards() || this.awardsPublished()) return
    this.publicationError.set(false)
    if (!file.name.toLowerCase().endsWith('.mp4') || file.size < 12 || file.size > 256 * 1024 * 1024) {
      this.publicationError.set(true)
      return
    }
    const controller = new AbortController()
    this.filmUpload = controller
    this.publicationBusy.set(true)
    this.uploadProgress.set(0)
    const id = crypto.randomUUID()
    const blockSize = 4 * 1024 * 1024
    try {
      for (let offset = 0; offset < file.size; offset += blockSize) {
        const response = await fetch('/v1/advent/final-awards/film/' + id + '/' + offset / blockSize + '?size=' + file.size, {
          method: 'PUT', credentials: 'include', cache: 'no-store', signal: controller.signal,
          headers: { ...this.sessionHeaders(), ...this.csrfHeaders(), 'Content-Type': 'application/octet-stream' },
          body: file.slice(offset, offset + blockSize),
        })
        if (!response.ok) throw new Error('Film upload failed')
        const state = await response.json()
        if (controller.signal.aborted) return
        this.uploadProgress.set(Math.min(100, Math.round(100 * (offset + blockSize) / file.size)))
        if (state.film?.id === id) this.film.set(state.film)
      }
      if (this.film()?.id !== id) throw new Error('Film incomplete')
    } catch {
      if (!controller.signal.aborted) this.publicationError.set(true)
    } finally {
      if (this.filmUpload === controller) {
        this.filmUpload = undefined
        this.publicationBusy.set(false)
        this.uploadProgress.set(null)
      }
    }
  }

  openFilm(draft: boolean): void {
    const film = this.film()
    if (!film || this.activeFilm() || (draft ? !this.canPublishAwards() : !this.awardsVisible())) return
    this.personalFilm.set(null)
    this.activeFilm.set({ id: film.id, draft })
  }

  trackFilmStart(): void {
    const viewer = this.activeFilm()
    if (!viewer || viewer.draft || this.testMode() || !this.awardsVisible() || viewer.id !== this.film()?.id) return
    this.analytics.captureAdventAwardsFilmStarted()
  }

  closeFilm(played = false): void {
    const viewer = this.activeFilm()
    this.activeFilm.set(null)
    this.personalFilm.set(null)
    const film = this.film()
    if (played && viewer?.draft && film?.id === viewer.id && !film.previewed) void this.confirmPreview(film.id)
  }

  private async confirmPreview(id: string): Promise<void> {
    this.publicationBusy.set(true)
    this.publicationError.set(false)
    try {
      const film = await this.requestJson<AwardsFilm>('/v1/advent/final-awards/film/' + id + '/previewed', {
        method: 'PUT', credentials: 'include', cache: 'no-store',
        headers: { ...this.sessionHeaders(), ...this.csrfHeaders() },
      })
      if (this.film()?.id === id) this.film.set(film)
    } catch {
      this.publicationError.set(true)
    } finally {
      this.publicationBusy.set(false)
    }
  }
  readonly canPublishAwards = signal(false)
  readonly publicationBusy = signal(false)
  readonly publicationError = signal(false)
  readonly archived = computed(() => (this.clockDate() ?? '') >= '2027-01-16')
  readonly afterChristmas = computed(() => !this.productionPreview() && (this.clockDate() ?? '') >= '2026-12-26')
  readonly awardsVisible = computed(() => this.afterChristmas() && !this.sessionChanged() &&
    this.awardsPublished() && !!this.film()?.id)

  private readonly watchPublication = effect(onCleanup => {
    if (!this.afterChristmas() || this.testMode() || this.sessionChanged() || this.publicationBusy()) return
    const controller = new AbortController()
    const refresh = async () => {
      if (document.hidden) return
      try {
        const response = await fetch('/v1/advent/session', {
          credentials: 'include', cache: 'no-store', signal: controller.signal,
        })
        if (!response.ok) throw new Error()
        const state = await response.json()
        if (!controller.signal.aborted && !this.publicationBusy()) {
          this.film.set(state.sessionId === this.sessionId && state.film?.id ? state.film : null)
          this.awardsPublished.set(state.sessionId === this.sessionId && state.awardsPublished === true)
        }
      } catch {
        if (!controller.signal.aborted) this.awardsPublished.set(false)
      }
    }
    const timer = setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    onCleanup(() => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    })
  })

  async changePublication(): Promise<void> {
    if (this.publicationBusy() || !this.canPublishAwards() || this.testMode()) return
    this.publicationBusy.set(true)
    this.publicationError.set(false)
    try {
      const state = await this.requestJson<{ published: boolean }>('/v1/advent/final-awards/publication', {
        method: 'PUT', credentials: 'include', cache: 'no-store',
        headers: { ...this.sessionHeaders(), ...this.csrfHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ published: !this.awardsPublished(), filmId: this.film()?.id }),
      })
      this.awardsPublished.set(state.published)
    } catch {
      this.publicationError.set(true)
    } finally {
      this.publicationBusy.set(false)
    }
  }

  readonly ceremonyIntroduction = computed(() =>
    (this.productionPreview() && this.christmasPreviewOpen() && this.christmasResultSeen())
  )
  readonly matchingError = signal(false)
  readonly rankingIsFinal = signal<boolean | null>(null)
  private matchingRefreshTimer?: ReturnType<typeof setTimeout>
  private matchingRefreshAt: number | null = null
  readonly history = signal<History | null>(null)
  readonly christmasFixture = signal<ChristmasFixture | null>(null)
  readonly christmasPlace = signal<{ rank: number; tied: boolean } | null>(null)
  readonly christmasBoard = signal<AdventRanking | null>(null)
  readonly christmasScore = signal<number | null>(null)
  readonly christmasVictory = signal<'sole' | 'shared' | null>(null)
  readonly christmasPreviewOpen = signal(false)
  @ViewChild('giftButton') private giftButton?: ElementRef<HTMLButtonElement>
  @ViewChild('calendarHeading') private calendarHeading?: ElementRef<HTMLElement>
  @ViewChild('historyHeading') private historyHeading?: ElementRef<HTMLElement>
  readonly rankingOpen = signal(false)
  readonly rankingError = signal(false)
  @ViewChild('rankingButton', { read: ElementRef }) private rankingButton?: ElementRef<HTMLElement>
  @ViewChild('rankingHeading') private rankingHeading?: ElementRef<HTMLElement>
  readonly historicalResult = signal(false)
  readonly calendarResult = signal(false)
  readonly voteTotals = signal<AdventVoteTotals | 'loading' | 'unavailable'>('unavailable')

  votePercentage(count: number, total: number): number {
    return total ? Math.round(count * 100 / total) : 0
  }

  private async loadVoteTotals(result: AdventResult): Promise<void> {
    this.voteTotals.set('loading')
    let totals: AdventVoteTotals | 'unavailable'
    try {
      totals = await this.requestJson<AdventVoteTotals>(
        `/v1/advent-test/doors/${result.day}/result/votes?bonus=${result.bonus === true}`,
        { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() },
      )
      if (!totals || !Array.isArray(totals.counts) || totals.counts.length !== 3
        || !totals.counts.every(count => Number.isSafeInteger(count) && count >= 0)
        || !Number.isSafeInteger(totals.total) || totals.total !== totals.counts.reduce((sum, count) => sum + count, 0)) {
        totals = 'unavailable'
      }
    } catch (error) {
      if (error instanceof StaleRequestError) return
      totals = 'unavailable'
    }
    if (this.result() === result && this.calendarResult()) this.voteTotals.set(totals)
  }
  readonly result = signal<AdventResult | null>(null)
  readonly resultContent = signal<FictionalQuiz | null>(null)
  readonly clockDate = signal<string | null>(null)
  private readonly simulatedDate = signal<string | null>(null)
  simulatedDay(): number | null { const date = this.clockDate(); return date ? Number(date.slice(-2)) : null }
  simulatedDateLabel(short = false): string {
    const date = this.clockDate()
    if (!date) return 'Jour simulé non disponible'
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: short ? 'short' : 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
  }
  readonly selectedDay = signal(1)
  readonly selectedBonus = signal(false)
  readonly bonusOffer = signal(false)
  readonly bonusGift = signal<BonusGift | null>(null)
  readonly preview = signal<FictionalQuiz | null>(null)
  readonly loading = signal(false)
  readonly error = signal(false)
  readonly replayBlocked = signal(false)
  readonly unavailable = signal(false)
  readonly transitionRequired = signal(false)
  readonly quiz = signal<FictionalQuiz | null>(null)
  readonly choice = signal<number | null>(null)
  readonly waiting = signal(false)
  readonly waitingError = signal(false)
  readonly remainingSeconds = signal<number | null>(null)
  private waitingGeneration = 0
  private waitingTimer: ReturnType<typeof setInterval> | null = null
  private waitingVisibility: (() => void) | null = null
  private waitingRefreshInFlight = false
  private waitingRefreshPending = false

  private stopWaiting(): void {
    this.waitingGeneration++
    this.waiting.set(false); this.waitingError.set(false); this.remainingSeconds.set(null)
    if (this.waitingTimer !== null) clearInterval(this.waitingTimer)
    this.waitingTimer = null
    if (this.waitingVisibility) document.removeEventListener('visibilitychange', this.waitingVisibility)
    this.waitingVisibility = null
    this.waitingRefreshInFlight = false
    this.waitingRefreshPending = false
  }

  private async beginWaiting(): Promise<void> {
    this.stopWaiting()
    this.waiting.set(true)
    const generation = this.waitingGeneration
    this.waitingVisibility = () => { if (document.visibilityState === 'visible') void this.refreshWaiting(generation) }
    document.addEventListener('visibilitychange', this.waitingVisibility)
    await this.refreshWaiting(generation)
  }

  async retryWaiting(): Promise<void> { await this.refreshWaiting(this.waitingGeneration) }

  private async refreshWaiting(generation: number): Promise<void> {
    if (!this.waiting() || generation !== this.waitingGeneration) return
    if (this.waitingRefreshInFlight) { this.waitingRefreshPending = true; return }
    this.waitingRefreshInFlight = true
    if (this.waitingTimer !== null) clearInterval(this.waitingTimer)
    this.waitingTimer = null
    try {
      const clock = await this.requestJson<ClockProjection>('/v1/advent-test/clock', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
      if (!this.waiting() || generation !== this.waitingGeneration) return
      const effective = Date.parse(clock.effectiveInstant), midnight = Date.parse(clock.nextMidnight)
      if (!Number.isFinite(effective) || !Number.isFinite(midnight) || midnight <= effective || clock.simulated !== this.testMode()) throw new Error('Invalid clock projection')
      this.waitingError.set(false)
      const expectedDate = `2026-12-${String(this.selectedDay()).padStart(2, '0')}`
      if (clock.date > expectedDate) {
        // The clock is only a hint. Read the server-authorized priority result.
        const latest = await this.requestJson<{ result: AdventResult | null }>('/v1/advent-test/results/latest-unseen', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
        if (!this.waiting() || generation !== this.waitingGeneration) return
        if (latest.result) {
          await this.showResult(latest.result, false, generation)
          if (this.result()?.answerId === latest.result.answerId) this.clockDate.set(clock.date)
        } else {
          // Another device may already have acknowledged it; still read the result from the server.
          const result = await this.requestJson<AdventResult | null>(`/v1/advent-test/doors/${this.selectedDay()}/result`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }, true)
          if (!this.waiting() || generation !== this.waitingGeneration) return
          if (!result) throw new Error('Result requires refresh')
          await this.showResult(result, true, generation)
          if (this.result()?.answerId === result.answerId) this.clockDate.set(clock.date)
        }
        return
      }
      if (clock.date < expectedDate) {
        this.remainingSeconds.set(null)
        // Refresh at each real Paris midnight without presenting it as the gift's reveal.
        if (!clock.simulated) {
          const sample = performance.now()
          this.waitingTimer = setInterval(() => {
            if (performance.now() - sample >= midnight - effective) void this.refreshWaiting(generation)
          }, 1000)
        }
        return
      }
      const sample = performance.now()
      // The server sampled during the request. Starting at receipt can only delay, never anticipate, the boundary.
      const remainingAtSample = midnight - effective
      const tick = () => {
        if (!this.waiting() || generation !== this.waitingGeneration) return
        const remaining = Math.max(0, remainingAtSample - (performance.now() - sample))
        this.remainingSeconds.set(Math.ceil(remaining / 1000))
        if (remaining === 0) {
          const wasRunning = this.waitingTimer !== null
          if (this.waitingTimer !== null) clearInterval(this.waitingTimer)
          this.waitingTimer = null
          // A simulated date remains fixed at real midnight. Never auto-advance it.
          if (!clock.simulated && wasRunning) void this.refreshWaiting(generation)
        }
      }
      tick()
      if (this.remainingSeconds()! > 0) this.waitingTimer = setInterval(tick, 1000)
    } catch (error) {
      if (!(error instanceof StaleRequestError) && this.waiting() && generation === this.waitingGeneration) {
        this.remainingSeconds.set(null); this.waitingError.set(true)
      }
    } finally {
      if (generation === this.waitingGeneration) {
        this.waitingRefreshInFlight = false
        if (this.waitingRefreshPending && this.waiting()) {
          this.waitingRefreshPending = false
          void this.refreshWaiting(generation)
        }
      }
    }
  }

  waitingPart(part: 'hours' | 'minutes' | 'seconds'): string {
    const seconds = this.remainingSeconds() ?? 0
    const value = part === 'hours' ? Math.floor(seconds / 3600) : part === 'minutes' ? Math.floor(seconds / 60) % 60 : seconds % 60
    return String(value).padStart(2, '0')
  }

  waitingTime(): string {
    return `${this.waitingPart('hours')} heures ${this.waitingPart('minutes')} minutes ${this.waitingPart('seconds')} secondes`
  }

  readonly answerState = signal<'checking' | 'available' | 'recorded' | 'closed' | 'uncertain'>('checking')
  readonly submitting = signal(false)
  readonly sessionChanged = signal(false)
  private sessionId: string | null = null
  private generation: string | null = null
  private replayToken: string | null = null
  private recordedLate = false
  private recordedBonusAvailable = false
  private recordedBonusGift: BonusGift | null = null
  readonly lateDiscovery = signal(false)
  private visibilityListener: (() => void) | null = null
  @ViewChild('entryHeading', { read: ElementRef }) private entryHeading?: ElementRef<HTMLElement>
  @ViewChild('resultHeading') private resultHeading?: ElementRef<HTMLElement>
  @ViewChild('quizHeading') private quizHeading?: ElementRef<HTMLElement>
  @ViewChild('recordedStatus') private recordedStatus?: ElementRef<HTMLElement>

  owner(name: string): string {
    if (name === 'Lutin de Noël') return 'du lutin de Noël'
    return /^[aeiouyàâéèêëîïôùûü]/i.test(name) ? `d’${name}` : `de ${name}`
  }

  ngOnInit(): void {
    this.navigationSubscription = this.router.events.subscribe(event => {
      if (!(event instanceof NavigationEnd)) return
      const key = this.dayKeyFromUrl()
      if (key === this.dayQueryKey) return
      this.dayQueryKey = key
      this.requestedDay = this.dayFromUrl()
      this.personalFilmRequested = this.personalFilmFromUrl()
      void this.start()
    })
    void this.start(); setTimeout(() => this.entryHeading?.nativeElement.focus())
  }
  ngOnDestroy(): void { this.filmUpload?.abort(); this.activeFilm.set(null); this.editorListEpoch++; clearTimeout(this.editorRefreshTimer); this.navigationSubscription?.unsubscribe(); this.projectionEpoch++; this.clearChristmasMatching(); this.clearVisibilityListener(); this.stopWaiting() }
  private clearVisibilityListener(): void {
    if (this.visibilityListener) document.removeEventListener('visibilitychange', this.visibilityListener)
    this.visibilityListener = null
  }

  async start(openTestDay = false): Promise<void> {
    this.christmasFixture.set(null)
    this.replayReloadFailed.set(false)
    this.replayReloading.set(false)
    this.stopWaiting()
    const epoch = ++this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    this.clearChristmasMatching()
    this.bonusOffer.set(false); this.bonusGift.set(null)
    this.recordedBonusAvailable = false; this.recordedBonusGift = null
    this.welcome.set(false); this.welcomePreview.set(false); this.confirmationPreview.set(false); this.discoveryError.set(false)
    this.calendarOpen.set(false); this.calendarDays.set([]); this.history.set(null); this.christmasBoard.set(null); this.christmasScore.set(null); this.christmasPlace.set(null); this.christmasVictory.set(null); this.christmasPreviewOpen.set(false); this.lateDiscovery.set(false)
    this.closeRanking()
    this.rankingError.set(false)
    this.loading.set(true)
    this.error.set(false)
    this.sessionChanged.set(false)
    this.transitionRequired.set(false)
    this.unavailable.set(false)
    this.clearVisibilityListener()
    this.result.set(null); this.resultContent.set(null); this.quiz.set(null); this.preview.set(null)
    this.generation = null; this.replayToken = null; this.choice.set(null)
    this.awardsPublished.set(false)
    this.canPublishAwards.set(false)
    this.film.set(null)
    this.filmUpload?.abort()
    this.activeFilm.set(null)
    this.personalFilm.set(null)
    this.availableFilm.set(null)
    this.clockDate.set(null)
    try {
      const session = await this.requestJson<{ testControls: boolean; film?: AwardsFilm; awardsPublished?: boolean; canPublishAwards?: boolean; productionPreview?: boolean; quizEditing?: boolean; sessionId: string; participationMode?: 'member' | 'guest'; transitionRequired?: boolean }>('/v1/advent/session', { credentials: 'include', cache: 'no-store' })
      if (!session.sessionId) throw new Error('Invalid session')
      this.guestPlay.set(session.participationMode === 'guest')
      const params = this.router.parseUrl(this.router.url).queryParams
      if (!this.notificationParametersConsumed) {
        this.notificationParametersConsumed = true
        const day = this.dayFromUrl()
        const notificationTest = params['test'] === '1' && day !== null && session.testControls === true
        if (notificationTest) {
          this.testMode.set(true)
          this.simulatedDate.set(`2026-12-${String(day).padStart(2, '0')}`)
        }
      }
      if (!this.testMode() && params['source'] === 'advent_reminder' && params['test'] !== '1' && params['preview'] !== '1' && this.dayFromUrl() !== null) {
        const url = new URL(window.location.href)
        if (url.searchParams.getAll('source').length === 1) {
          const day = this.dayFromUrl()!
          this.analytics.captureAdventReminderArrival(day)
          url.searchParams.delete('source')
          window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
        }
      }
      const previewRequested = params['preview'] === '1'
      this.quizEditing.set(session.quizEditing === true)
      await this.loadEditableDays()
      if (!this.contextCurrent(epoch, identity)) return
      if (previewRequested && session.productionPreview !== true) { this.showUnavailable(); return }
      this.productionPreview.set(previewRequested && session.productionPreview === true)
      this.testControls.set(!this.productionPreview() && session.testControls === true)
      if (this.productionPreview()) { this.testMode.set(false); this.simulatedDate.set(null) }
      if (!session.testControls) { this.testMode.set(false); this.simulatedDate.set(null) }
      this.sessionId = session.sessionId
      this.film.set(session.film?.id ? session.film : null)
      this.awardsPublished.set(session.awardsPublished === true)
      this.canPublishAwards.set(session.canPublishAwards === true)
      if (session.transitionRequired) { this.transitionRequired.set(true); this.loading.set(false); return }
      const clock = await this.requestJson<{ date: string } | null>('/v1/advent-test/clock', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }, true)
      if (!clock) { this.showUnavailable(); return }
      this.clockDate.set(clock.date)
      if (this.archived()) {
        this.testControls.set(false)
        this.loading.set(false)
        await this.openCalendar()
        return
      }
      const discovery = await this.requestJson<{ discovered: boolean; attemptId?: string | null }>('/v1/advent/discovery', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
      if (!discovery.discovered) {
        if (!discovery.attemptId) throw new Error('Discovery attempt unavailable')
        this.discoveryAttempt = discovery.attemptId
        this.welcome.set(true); this.loading.set(false)
        setTimeout(() => this.welcomeHeading?.nativeElement.focus())
        return
      }
      if (this.productionPreview()) { this.loading.set(false); await this.openCalendar() }
      else {
        await this.enterAt(clock.date, openTestDay && this.testMode())
      }
    } catch (error) { if (!(error instanceof StaleRequestError)) { this.error.set(true); this.loading.set(false) } }
  }

  previewWelcome(): void {
    if (this.welcome() || this.loading() || this.submitting() || this.closingDay() !== null || this.pendingMutations() || this.result() || this.sessionChanged() || this.transitionRequired() || this.unavailable()) return
    this.closeRanking()
    this.christmasFixture.set(null); this.christmasPreviewOpen.set(false)
    this.welcomePreview.set(true); this.welcome.set(true); this.calendarOpen.set(false)
    setTimeout(() => this.welcomeHeading?.nativeElement.focus())
  }

  previewConfirmation(): void {
    if (!this.testMode() || !this.testControls() || !this.calendarOpen() || this.loading() || this.result()) return
    this.calendarOpen.set(false); this.confirmationPreview.set(true)
    this.preview.set(null); this.history.set(null); this.rankingOpen.set(false)
    this.quiz.set({ day: 1, name: 'Lutin de Noël', portrait: '/advent/welcome-elf-v1.webp', statements: [], genericElf: true })
    this.answerState.set('recorded')
    setTimeout(() => this.recordedStatus?.nativeElement.focus())
  }

  async discoverCalendar(): Promise<void> {
    if (!this.welcome() || this.loading()) return
    if (this.welcomePreview()) {
      this.welcomePreview.set(false); this.welcome.set(false)
      await this.openCalendar()
      return
    }
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    this.loading.set(true); this.discoveryError.set(false)
    try {
      if (!this.discoveryAttempt) throw new Error('Discovery attempt unavailable')
      const response = await this.requestJson<{ days: CalendarDay[] | null; priorityResult?: AdventResult | null }>('/v1/advent/discovery', { method: 'POST', credentials: 'include', cache: 'no-store', headers: { ...this.csrfHeaders(), ...this.sessionHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ attemptId: this.discoveryAttempt }) })
      if (response.priorityResult) { await this.showResult(response.priorityResult); this.welcome.set(false); return }
      if (!response.days) throw new Error('Calendar unavailable')
      this.discoveryAttempt = null
      this.calendarDays.set(response.days); this.welcome.set(false); this.calendarOpen.set(true)
      if (this.requestedDay !== null || this.personalFilmRequested) { this.loading.set(false); await this.openCalendar(); return }
      void this.loadCalendarFilm(response.days)
      setTimeout(() => this.calendarHeading?.nativeElement.focus())
    } catch (error) {
      if (!(error instanceof StaleRequestError) && this.contextCurrent(epoch, identity)) this.discoveryError.set(true)
    } finally { if (this.contextCurrent(epoch, identity)) this.loading.set(false) }
  }

  private resultAckId: string | null = null
  private resultDisplayed = false
  private resultAcknowledged = false
  private resultAckPromise: Promise<boolean> | null = null

  private acknowledgeDisplayedResult(result: AdventResult): Promise<boolean> {
    if (result.seen || this.resultAckId === null) return Promise.resolve(true)
    if (this.resultAckId !== result.answerId || !this.resultDisplayed) return Promise.resolve(false)
    if (this.resultAcknowledged) return Promise.resolve(true)
    if (this.resultAckPromise) return this.resultAckPromise
    const epoch = this.projectionEpoch, identity = this.auth.sessionUser()?.id ?? null
    this.pendingMutations.update(n => n + 1)
    const pending = fetch(`${this.api}/doors/${result.day}/result/acknowledge${result.bonus ? '?bonus=true' : ''}`, { method: 'POST', credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: { ...this.csrfHeaders(), ...this.sessionHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ answerId: result.answerId }) })
      .then(response => {
        if (!this.contextCurrent(epoch, identity) || this.resultAckId !== result.answerId) return false
        if (response.status === 409) { this.sessionChanged.set(true); this.error.set(true) }
        if (response.ok) this.resultAcknowledged = true
        return response.ok
      }).catch(() => false).finally(() => { this.pendingMutations.update(n => n - 1); if (this.resultAckPromise === pending) this.resultAckPromise = null })
    this.resultAckPromise = pending
    return pending
  }

  private async showResult(result: AdventResult, historical = false, waitingGeneration?: number, focusHeading = true, fromCalendar = false): Promise<void> {
    const waitingCurrent = () => waitingGeneration === undefined || (this.waiting() && this.waitingGeneration === waitingGeneration)
    if (!waitingCurrent()) return
    this.selectedBonus.set(result.bonus === true)
    this.bonusOffer.set(false)
    // Existing entry and history paths need the target day even when its content is missing.
    // Waiting transitions defer this mutation until their generation has been validated.
    if (waitingGeneration === undefined) { this.historicalResult.set(historical); this.selectedDay.set(result.day) }
    const content = await this.requestJson<FictionalQuiz | null>(`/v1/advent-test/doors/${result.day}`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }, true)
    if (!waitingCurrent()) return
    if (!content) { if (waitingGeneration !== undefined) throw new Error('Result content unavailable'); this.showUnavailable(); return }
    // Fence the content fetch and bind the replay token to the same answer.
    const state = await this.requestJson<{ status: string; replayToken?: string }>(`/v1/advent-test/doors/${result.day}/answer`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
    const current = await this.requestJson<AdventResult | null>(`/v1/advent-test/doors/${result.day}/result`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }, true)
    if (!waitingCurrent()) return
    if (state.status === 'unavailable' || !current) { if (waitingGeneration !== undefined) throw new Error('Result unavailable'); this.showUnavailable(); return }
    if (state.status !== 'recorded' || (!this.memberMode && !state.replayToken) || current.answerId !== result.answerId) throw new Error('Result changed')
    this.stopWaiting()
    this.historicalResult.set(historical)
    this.clearVisibilityListener()
    this.calendarOpen.set(false); this.history.set(null); this.closeRanking(); this.christmasError.set(false)
    this.selectedDay.set(result.day)
    this.quiz.set(null)
    this.replayToken = state.replayToken ?? null
    this.answerState.set('recorded')
    const previousContent = this.resultContent()
    this.resultContent.set(content)
    this.unavailable.set(false)
    this.resultAckId = current.answerId; this.resultDisplayed = false; this.resultAcknowledged = current.seen; this.resultAckPromise = null
    const previousResult = this.result()
    this.calendarResult.set(fromCalendar)
    this.result.set(current)
    if (fromCalendar) void this.loadVoteTotals(current)
    if (previousResult && previousContent && previousResult.day === current.day && previousResult.bonus !== current.bonus) {
      this.otherResult.set({ result: previousResult, content: previousContent, forAnswer: current.answerId })
    } else {
      this.otherResult.set(null)
      void this.loadOtherResult(current)
    }
    this.loading.set(false)
    const resultEpoch = this.projectionEpoch
    const resultIdentity = this.auth.sessionUser()?.id ?? null
    const display = () => {
      if (document.visibilityState !== 'visible') return
      this.clearVisibilityListener()
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const heading = this.resultHeading?.nativeElement
        if (!this.contextCurrent(resultEpoch, resultIdentity)) return
        if (document.visibilityState !== 'visible' || !heading?.isConnected || this.result()?.answerId !== result.answerId) {
          if (this.result()?.answerId === result.answerId && document.visibilityState !== 'visible') {
            this.visibilityListener = display
            document.addEventListener('visibilitychange', display)
          }
          return
        }
        if (focusHeading) heading.focus()
        this.resultDisplayed = true
        void this.acknowledgeDisplayedResult(current)
      }))
    }
    if (document.visibilityState === 'visible') display()
    else { this.visibilityListener = display; document.addEventListener('visibilitychange', display) }
  }

  /** Re-enter at a simulated date, giving any eligible unseen reveal priority. */
  private async enterAt(date: string, openTestDay = false): Promise<void> {
    this.selectedBonus.set(false); this.bonusOffer.set(false)
    this.stopWaiting()
    this.projectionEpoch++; this.clearChristmasMatching()
    const returnToCalendar = this.calendarOpen()
    this.closeRanking()
    this.calendarOpen.set(false); this.calendarDays.set([]); this.history.set(null); this.christmasBoard.set(null); this.christmasScore.set(null); this.christmasPlace.set(null); this.christmasVictory.set(null); this.christmasPreviewOpen.set(false); this.lateDiscovery.set(false)
    this.clearVisibilityListener()
    this.result.set(null); this.resultContent.set(null); this.quiz.set(null); this.preview.set(null)
    this.generation = null; this.replayToken = null; this.choice.set(null)
    this.unavailable.set(false)
    this.clockDate.set(date)
    const latest = await this.requestJson<{ result: AdventResult | null }>('/v1/advent-test/results/latest-unseen', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
    if (latest.result) {
      this.preview.set(null)
      await this.showResult(latest.result)
    } else {
      this.clearVisibilityListener()
      this.result.set(null); this.resultContent.set(null); this.quiz.set(null); this.preview.set(null)
      this.replayToken = null
      this.unavailable.set(false)
      if (this.requestedDay !== null || this.personalFilmRequested) { this.loading.set(false); await this.openCalendar(); return }
      if (!returnToCalendar && this.afterChristmas()) {
        this.loading.set(false)
        await this.openRanking()
        return
      }
      if (!returnToCalendar && date >= '2026-12-25') {
        await this.enterChristmas()
        return
      }
      this.loading.set(false)
      if (returnToCalendar) await this.openCalendar()
      else if (date < '2026-12-25') {
        const day = Math.min(24, Math.max(1, Number(date.slice(-2))))
        const state = await this.requestJson<{ status: string }>(`/v1/advent-test/doors/${day}/answer`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
        if (state.status === 'recorded' && !openTestDay) {
          const priority = await this.requestJson<{ result: AdventResult | null }>('/v1/advent-test/results/latest-unseen', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
          if (priority.result) { await this.showResult(priority.result); return }
        }
        await this.selectDay(day, state.status === 'recorded' && !openTestDay)
      }
    }
  }

  private stopChristmasRefresh(): void {
    clearTimeout(this.matchingRefreshTimer)
    this.matchingRefreshAt = null
  }

  private clearChristmasMatching(): void {
    this.stopChristmasRefresh()
    this.matching.set(null)
    this.christmasResultSeen.set(false)
    this.christmasPreviewFarewell.set(false)
    this.matchingError.set(false)
    this.rankingIsFinal.set(null)
  }

  private async enterChristmas(): Promise<void> {
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    try {
      const openRanking = await this.loadChristmas(undefined, false)
      if (openRanking && this.contextCurrent(epoch, identity)) {
        this.loading.set(false)
        await this.openRanking()
      }
    } finally { if (this.contextCurrent(epoch, identity)) this.loading.set(false) }
  }

  private async loadChristmas(pairs?: ChristmasMatchPair[], redirectPastSummary = false): Promise<boolean> {
    this.stopChristmasRefresh()
    if (this.christmasFixture() || (!this.productionPreview() && (this.clockDate() ?? '') < '2026-12-25')) {
      this.matching.set(null)
      await this.loadChristmasScore()
      return false
    }
    const options: RequestInit = { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }
    const view = await this.requestJson<ChristmasMatchingRead>('/v1/advent/christmas-matching', pairs ? {
      ...options, method: 'POST', headers: { ...this.sessionHeaders(), ...this.csrfHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairs }),
    } : options)
    if (view.priorityResult) {
      this.matching.set(null)
      await this.showResult(view.priorityResult)
      if (!this.result()) throw new Error('Priority result unavailable')
      return false
    }
    if (view.date) this.clockDate.set(view.date)
    if (view.status === 'summary' && redirectPastSummary && (this.clockDate() ?? '') > '2026-12-25') return true
    if (view.status === 'summary' || view.status === 'result') {
      await this.loadChristmasScore()
      if (this.result()) return false
    }
    const matching = view.status === 'summary' ? null : view
    this.matching.set(matching)
    if (!this.testMode() && view.refreshAfterMs !== undefined) {
      const delay = Math.max(0, view.refreshAfterMs) + 100
      this.matchingRefreshAt = performance.now() + delay
      this.matchingRefreshTimer = setTimeout(() => this.recheckChristmasAtMidnight(matching), delay)
    }
    return false
  }

  private recheckChristmasAtMidnight(view: ChristmasMatchingView | null): void {
    if (this.matchingRefreshAt === null || this.matching() !== view || this.welcome() || this.calendarOpen() || this.result()) return
    if (this.loading() || this.submitting()) {
      this.matchingRefreshTimer = setTimeout(() => this.recheckChristmasAtMidnight(view), 250)
      return
    }
    // Only a new authorized response may reveal the finale.
    void this.refreshChristmasMatching()
  }

  readonly loadChristmasPortrait = async (url: string, signal?: AbortSignal): Promise<Blob> => {
    if (!/^\/v1\/advent\/christmas-matching\/portraits\/[a-f0-9-]{36}$/.test(url)) throw new Error('Invalid portrait URL')
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    const response = await fetch(url, {
      credentials: 'include', cache: 'no-store', headers: this.sessionHeaders(),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (!response.ok) throw new Error('Portrait unavailable')
    const portrait = await response.blob()
    if (!this.contextCurrent(epoch, identity)) throw new StaleRequestError()
    return portrait
  }

  async skipChristmasPreviewGame(): Promise<void> {
    if (!this.productionPreview() || this.loading() || this.submitting()) return
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    this.loading.set(true)
    this.matchingError.set(false)
    try {
      await this.loadChristmasScore()
      if (!this.contextCurrent(epoch, identity) || this.result()) return
      this.matching.set(null)
      this.christmasResultSeen.set(true)
    } catch (error) {
      if (!(error instanceof StaleRequestError) && this.contextCurrent(epoch, identity)) this.matchingError.set(true)
    } finally {
      if (this.contextCurrent(epoch, identity)) this.loading.set(false)
    }
  }

  async refreshChristmasMatching(pairs?: ChristmasMatchPair[]): Promise<void> {
    if (this.loading() || this.submitting()) return
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    this.submitting.set(true)
    this.matchingError.set(false)
    try {
      await this.loadChristmas(pairs)
      if (pairs && this.productionPreview() && this.matching()?.status === 'result') this.christmasPreviewFarewell.set(true)
    }
    catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
      if (pairs && !this.sessionChanged()) {
        // A request interrupted after commit may have recorded the only allowed submission.
        try {
          await this.loadChristmas()
          if (this.matching()?.status !== 'play') return
        } catch (readError) {
          if (readError instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
        }
      }
      if (this.sessionChanged()) {
        this.clearChristmasMatching()
        this.error.set(true)
      } else {
        this.matchingError.set(true)
      }
    } finally { if (this.contextCurrent(epoch, identity)) this.submitting.set(false) }
  }

  private async loadChristmasScore(): Promise<void> {
    this.christmasBoard.set(null); this.christmasScore.set(null)
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    const date = this.clockDate()
    const calendar = this.calendarOpen()
    const ranking = this.rankingOpen()
    const mode = this.testMode()
    const simulatedDate = this.simulatedDate()
    const response = await this.requestJson<AdventRankingRead>('/v1/advent-test/ranking', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
    if (!this.contextCurrent(epoch, identity) || date !== this.clockDate() || calendar !== this.calendarOpen() || ranking !== this.rankingOpen() || mode !== this.testMode() || simulatedDate !== this.simulatedDate()) throw new StaleRequestError()
    if (response.priorityResult) { await this.showResult(response.priorityResult); if (!this.result()) throw new Error('Priority result unavailable'); return }
    if (!response.ranking) throw new Error('Ranking unavailable')
    this.rankingIsFinal.set(response.final ?? null)
    const fixture = this.testMode() ? this.christmasFixture() : null
    const board: AdventRanking = fixture ? this.christmasFixtureRanking(fixture) : response.ranking
    if (ranking) {
      this.ranking.set(board)
      this.expandedRankingEntry.set(null)
    }
    this.applyChristmasRanking(board)
  }

  private applyChristmasRanking(board: AdventRanking): void {
    this.christmasBoard.set(board)
    const mine = board.entries.find(entry => entry.mine)
    const highest = Math.max(0, ...board.entries.map(entry => entry.score))
    const winner = mine && highest > 0 && mine.score === highest && mine.score === board.score
    this.christmasVictory.set(winner ? (board.entries.filter(entry => entry.score === highest).length > 1 ? 'shared' : 'sole') : null)
    this.christmasPlace.set((board.score ?? 0) > 0 && !winner && board.rank !== null ? { rank: board.rank, tied: this.isTied(board, board.rank) } : null)
    this.christmasScore.set(board.score)
    setTimeout(() => {
      if (!this.rankingOpen() && this.matching()?.status !== 'result') this.christmasHeading?.nativeElement.focus()
    })
  }

  podiumEntries(): AdventRanking['entries'] {
    if (this.rankingIsFinal() === false && !this.christmasFixture() && !this.christmasPreviewOpen()) return []
    const positive = (this.christmasBoard()?.entries ?? []).filter(entry => entry.score > 0)
    if (this.rankingIsFinal() !== true || this.christmasFixture() || this.christmasPreviewOpen()) return positive.slice(0, 3)
    const threshold = positive[2]?.score ?? 0
    return positive.filter(entry => entry.score >= threshold)
  }

  podiumHasSharedPlace(): boolean {
    const board = this.christmasBoard()
    return board !== null && this.podiumEntries().some(entry => this.isTied(board, entry.rank))
  }

  podiumReason(): string | null {
    const entry = this.podiumEntries().find(player => player.tieReason)
    if (!entry?.tieReason) {
      const board = this.christmasBoard()
      const places = [...new Set(this.podiumEntries().filter(player => board && this.isTied(board, player.rank)).map(player => player.rank))]
      if (places.length === 0) return null
      return places.map(rank => rank === 1 ? '1ʳᵉ place ex æquo' : `${rank}ᵉ place ex æquo`).join(' · ')
    }
    const criterion = ({ CORRECT: 'les bonnes réponses', ANSWERS: 'le nombre de réponses', STREAK: 'la plus longue série de bonnes réponses', ATTAINMENT: 'le moment où le score final a été atteint', NAME: 'l’ordre alphabétique', ID: 'un identifiant stable' } as const)[entry.tieReason]
    return `La ${entry.rank}ᵉ place est départagée par ${criterion}.`
  }

  private christmasFixtureRanking(kind: ChristmasFixture): AdventRanking {
    if (kind === 'zero') return { score: 0, rank: null, entries: [] }
    const first = { name: 'Camille', score: 250, rank: 1, mine: false }
    const second = { name: 'Alex', score: 143, rank: 2, mine: false }
    const third = { name: 'Lou', score: 120, rank: 3, mine: false }
    if (kind === 'sole') return { score: 250, rank: 1, entries: [{ ...first, mine: true }] }
    if (kind === 'shared') return { score: 250, rank: 1, entries: [{ ...first, mine: true }, { ...second, score: 250, tieReason: 'CORRECT' }] }
    if (kind === 'participant') return { score: 143, rank: 2, entries: [first, { ...second, mine: true }] }
    return { score: 120, rank: 3, entries: [first, second, { ...third, mine: true, tieReason: 'NAME' }, { name: 'Zoé', score: 120, rank: 4, mine: false, tieReason: 'NAME' }] }
  }

  async previewChristmas(kind: ChristmasFixture): Promise<void> {
    if (!this.testMode() || !this.testControls() || this.loading() || this.submitting() || this.closingDay() !== null || this.pendingMutations() || this.result() || this.sessionChanged() || this.transitionRequired()) return
    this.welcome.set(false); this.welcomePreview.set(false)
    this.christmasFixture.set(kind)
    this.simulatedDate.set('2026-12-25')
    this.calendarOpen.set(false)
    this.loading.set(true); this.error.set(false)
    try { await this.enterAt('2026-12-25', true) }
    catch (error) { if (!(error instanceof StaleRequestError)) { this.error.set(true); this.loading.set(false) } }
  }

  selectedFutureTestDay(): boolean {
    const date = this.clockDate()
    return this.testControls() && date !== null && date < `2026-12-${String(this.selectedDay()).padStart(2, '0')}`
  }

  selectedDayIsPast(): boolean {
    return (this.clockDate() ?? '') > `2026-12-${String(this.selectedDay()).padStart(2, '0')}`
  }

  isCalendarToday(day: CalendarDay): boolean {
    return this.clockDate() === `2026-12-${String(day.day).padStart(2, '0')}`
  }

  futureGiftAppearance(day: CalendarDay): boolean {
    const date = this.clockDate()
    return this.testControls() && !this.productionPreview() && date !== null && date < `2026-12-${String(day.day).padStart(2, '0')}` && (day.state === 'today' || day.state === 'christmas')
  }

  calendarLabel(day: CalendarDay): string {
    if (this.archived() && day.state === 'past-unplayed') return 'Anecdotes'
    if (day.portraitName && day.state === 'past-unplayed') return 'Quiz à jouer'
    if (day.state === 'played') return ({ pending: 'Réponse enregistrée, résultat en attente', correct: 'Bonne réponse', incorrect: 'Mauvaise réponse' })[day.outcome ?? 'pending']
    if ((this.productionPreview() || this.testControls()) && day.state === 'today' && !this.isCalendarToday(day)) return 'Cadeau disponible'
    return ({ locked: 'Verrouillé', played: 'Réponse enregistrée', today: 'Aujourd’hui', 'past-unplayed': 'Cadeau fermé', missing: 'Sans contenu', christmas: 'Noël' })[day.state]
  }

  private async loadCalendarFilm(days: CalendarDay[]): Promise<void> {
    const identity = this.auth.sessionUser()?.id
    const requested = this.personalFilmRequested
    this.personalFilmRequested = false
    this.availableFilm.set(null)
    if (requested) this.calendarActionMessage.set('')
    if (!identity || !this.afterChristmas() || this.archived() || this.guestPlay() || this.testMode()) return
    let film: PersonalFilm | null
    try {
      film = await this.requestJson<PersonalFilm | null>('/v1/advent/personal-film', {
        credentials: 'include', cache: 'no-store', headers: { ...this.sessionHeaders(), 'X-Advent-User': identity },
      }, true)
    } catch (error) {
      if (error instanceof StaleRequestError) return
      if (this.sessionChanged()) {
        this.personalFilmSessionExpired()
      } else if (requested) {
        this.personalFilmRequested = true
        this.calendarActionMessage.set('Impossible de charger ton film.')
      }
      return
    }
    if (days !== this.calendarDays() || !this.calendarOpen()) return
    const day = days.find(item => item.day === film?.day)
    if (!film || !day || day.state === 'locked' || day.state === 'missing' || day.state === 'christmas' ||
        (film.bonus && !day.bonusState && !day.bonusPortraitName)) {
      if (requested) this.calendarActionMessage.set('Ton film n’est pas disponible pour le moment.')
      return
    }
    this.availableFilm.set(film)
    if (requested) this.playPersonalFilm()
  }

  playPersonalFilm(): void {
    const film = this.availableFilm()
    if (!film || !this.calendarOpen() || this.sessionChanged() || this.testMode()) return
    this.selectedDay.set(film.day)
    this.selectedBonus.set(film.bonus)
    this.personalFilm.set(film)
  }

  private personalFilmSessionExpired(): void {
    this.personalFilm.set(null)
    this.availableFilm.set(null)
    this.sessionChanged.set(true)
    this.personalFilmRequested = true
    this.calendarActionMessage.set('Ta session a changé. Recharge ton film.')
  }

  readonly readPersonalVideo = async (signal: AbortSignal): Promise<Blob> => {
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id
    const film = this.personalFilm()
    if (!identity || !film) throw new StaleRequestError()
    const response = await fetch('/v1/advent/personal-film/video', {
      credentials: 'include', cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
      headers: { ...this.sessionHeaders(), 'X-Advent-User': identity },
    })
    if (!this.contextCurrent(epoch, identity) || film !== this.personalFilm()) throw new StaleRequestError()
    if (response.status === 409) this.personalFilmSessionExpired()
    if (response.status !== 200 || response.headers.get('Content-Type')?.split(';')[0] !== 'video/mp4') throw new Error('Film unavailable')
    const blob = await response.blob()
    if (!blob.size || !this.contextCurrent(epoch, identity) || film !== this.personalFilm()) throw new StaleRequestError()
    return blob
  }

  async closePersonalFilm(): Promise<void> {
    const film = this.personalFilm()
    const day = this.calendarDays().find(item => item.day === film?.day)
    this.personalFilm.set(null)
    // Load the quiz only once visible so a result hidden by the film is never acknowledged.
    if (!day || !film) return
    if (film.bonus) await this.openCalendarBonus(day)
    else await this.openCalendarDay(day)
  }

  async openCalendar(): Promise<void> {
    this.closeFilm()
    this.personalResetConfirm.set(null)
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    if (this.loading() || this.submitting() || this.result() || this.sessionChanged()) return
    void this.loadEditableDays()
    const restoreWaiting = this.waiting()
    const previousWaiting = restoreWaiting ? { day: this.selectedDay(), quiz: this.quiz(), preview: this.preview(), replay: this.replayToken, historical: this.historicalResult() } : null
    if (restoreWaiting) this.stopWaiting()
    this.loading.set(true); this.error.set(false)
    try {
      const response = await this.requestJson<{ days: CalendarDay[] | null; priorityResult: AdventResult | null }>('/v1/advent-test/calendar', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
      if (response.priorityResult) { this.calendarOpen.set(false); this.history.set(null); await this.showResult(response.priorityResult); if (previousWaiting && !this.result()) throw new Error('Priority result unavailable'); return }
      if (!response.days) throw new Error('Calendar unavailable')
      this.replayReloadFailed.set(false)
      if (this.christmasFixture()) { this.christmasBoard.set(null); this.christmasScore.set(null); this.christmasPlace.set(null); this.christmasVictory.set(null) }
      this.christmasFixture.set(null)
      this.bonusOffer.set(false); this.selectedBonus.set(false)
      this.clearChristmasMatching()
      this.calendarDays.set(response.days); this.history.set(null); this.closeRanking(); this.christmasPreviewOpen.set(false); this.calendarOpen.set(true)
      if (this.confirmationPreview()) { this.confirmationPreview.set(false); this.quiz.set(null) }
      if (this.personalFilmRequested) {
        await this.loadCalendarFilm(response.days)
        if (!this.contextCurrent(epoch, identity)) return
      } else if (this.requestedDay === null) {
        void this.loadCalendarFilm(response.days)
      } else {
        const requested = this.requestedDay
        const day = response.days.find(item => item.day === requested)
        this.loading.set(false)
        this.calendarActionMessage.set('')
        const unavailable = !day || day.state === 'locked' || day.state === 'missing'
        if (unavailable) this.calendarActionMessage.set('Ce quiz n’est pas disponible. Voici ton calendrier.')
        const priorityInterrupt = !unavailable && day ? await this.openCalendarDay(day) : false
        if (this.contextCurrent(epoch, identity) && this.unavailable() && !this.error() && !this.result()) {
          this.unavailable.set(false)
          this.calendarOpen.set(true)
          this.calendarActionMessage.set('Ce quiz n’est pas disponible. Voici ton calendrier.')
        }
        if (this.contextCurrent(epoch, identity) && !priorityInterrupt && !this.error() && !this.sessionChanged()) this.requestedDay = null
      }
      if (this.calendarOpen() && !this.personalFilm()) setTimeout(() => this.calendarHeading?.nativeElement.focus())
    } catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
      this.error.set(true)
      if (previousWaiting) { this.selectedDay.set(previousWaiting.day); this.quiz.set(previousWaiting.quiz); this.preview.set(previousWaiting.preview); this.replayToken = previousWaiting.replay; this.historicalResult.set(previousWaiting.historical); this.unavailable.set(false); await this.beginWaiting() } }
    finally { if (this.contextCurrent(epoch, identity)) this.loading.set(false) }
  }

  currentPlayedDay(): CalendarDay | undefined {
    const date = this.clockDate()
    if (!date || !/^2026-12-(0[1-9]|1[0-9]|2[0-4])$/.test(date)) return undefined
    return this.calendarDays().find(day => day.state === 'played' && this.isCalendarToday(day))
  }

  requestPersonalReset(action: 'calendar' | 'replay'): void {
    this.personalResetConfirm.set(action)
    setTimeout(() => this.personalResetHeading?.nativeElement.focus())
  }

  cancelPersonalReset(): void {
    this.personalResetConfirm.set(null)
    setTimeout(() => ((this.productionPreview() || (!this.testMode() && this.selectedFutureTestDay())) ? this.previewReplayButton : this.openingReplayButton)?.nativeElement.focus())
  }

  async confirmPersonalReset(): Promise<void> {
    const action = this.personalResetConfirm()
    this.personalResetConfirm.set(null)
    if (!this.testMode() && !this.productionPreview() && !this.selectedFutureTestDay()) return
    if (action === 'calendar') await this.closeCalendarDay()
    if (action === 'replay') await this.replay()
  }

  async closeCalendarDay(): Promise<void> {
    const day = this.currentPlayedDay()
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    if (!day || !this.testMode() || !this.calendarOpen() || this.loading() || this.submitting() || this.closingDay() !== null) return
    this.closingDay.set(day.day)
    this.calendarActionMessage.set('')
    try {
      const state = await this.requestJson<{ status: string; replayToken?: string }>(`/v1/advent-test/doors/${day.day}/answer`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
      if (state.status !== 'recorded' || !state.replayToken) throw new Error('Answer changed')
      const response = await this.requestJson<{ status: string; priorityResult?: AdventResult | null }>(`/v1/advent-test/doors/${day.day}/answer/replay`, {
        method: 'POST', credentials: 'include', cache: 'no-store', headers: { ...this.csrfHeaders(), ...this.sessionHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ replayToken: state.replayToken, close: true }),
      })
      if (response.priorityResult) { this.calendarOpen.set(false); await this.showResult(response.priorityResult); return }
      if (response.status !== 'cleared') throw new Error('Answer changed')
      await this.openCalendar()
      if (this.contextCurrent(epoch, identity) && this.calendarOpen() && !this.error()) this.calendarActionMessage.set(`La case ${day.day} est refermée.`)
    } catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
      this.calendarActionMessage.set('Impossible de refermer cette case. Actualise le calendrier avant de réessayer.')
      await this.openCalendar()
    } finally { if (this.contextCurrent(epoch, identity)) this.closingDay.set(null) }
  }

  private showBonusOffer(gift: BonusGift | null = null): void {
    this.bonusGift.set(gift)
    this.bonusOffer.set(true)
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    setTimeout(() => {
      if (this.contextCurrent(epoch, identity) && this.bonusOffer()) document.getElementById('bonus-title')?.focus()
    })
  }

  async continueAfterBonusGift(): Promise<void> {
    if (!this.bonusGift()) return
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    this.bonusOffer.set(false)
    this.bonusGift.set(null)
    try {
      if (this.productionPreview()) await this.showPreviewResult()
      else if (this.recordedLate) await this.showLateResult()
      else if (this.recordedBonusAvailable) this.showBonusOffer()
      else setTimeout(() => {
        if (this.contextCurrent(epoch, identity)) this.recordedStatus?.nativeElement.focus()
      })
    } catch (error) {
      if (!(error instanceof StaleRequestError) && this.contextCurrent(epoch, identity)) this.answerState.set('uncertain')
    }
  }

  async playBonus(): Promise<void> {
    this.bonusOffer.set(false); this.selectedBonus.set(true)
    this.lateDiscovery.set(this.selectedDayIsPast())
    this.quiz.set(null); this.preview.set(null); this.answerState.set('checking')
    await this.selectDay(this.selectedDay())
    if (this.preview() && !this.error()) await this.openDoor()
  }

  private hasRevealedOutcome(day: CalendarDay): boolean {
    return !this.productionPreview() && (day.outcome === 'correct' || day.outcome === 'incorrect')
  }

  async openCalendarBonus(day: CalendarDay): Promise<void> {
    if (this.loading()) return
    this.selectedDay.set(day.day); this.selectedBonus.set(true)
    this.lateDiscovery.set(this.selectedDayIsPast())
    if (this.archived() || (day.bonusState === 'recorded' && (this.selectedDayIsPast() || this.hasRevealedOutcome(day)))) {
      await this.openCalendarHistory(day.day)
      return
    }
    this.calendarOpen.set(false)
    if (day.bonusState === 'recorded') {
      await this.selectDay(day.day, true)
      return
    }
    if (day.bonusPortraitName) {
      await this.playBonus()
      return
    }
    this.selectedBonus.set(false); this.showBonusOffer()
  }

  async openCalendarDay(day: CalendarDay): Promise<boolean | void> {
    if (day.state === 'locked' || this.loading()) return
    this.selectedBonus.set(false); this.bonusOffer.set(false)
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    if (day.state === 'christmas') {
      this.christmasError.set(false); this.loading.set(true)
      try {
        await this.loadChristmas()
        if (!this.result()) { this.christmasPreviewOpen.set((this.clockDate() ?? '') < '2026-12-25'); this.calendarOpen.set(false); this.history.set(null); this.quiz.set(null); this.preview.set(null); this.unavailable.set(false); setTimeout(() => this.christmasHeading?.nativeElement.focus()) }
      } catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
        this.christmasError.set(true) }
      finally { if (this.contextCurrent(epoch, identity)) this.loading.set(false) }
      return
    }
    if (day.state === 'played' && this.hasRevealedOutcome(day)) return this.openCalendarHistory(day.day)
    if (day.state === 'today' || (day.state === 'played' && (this.clockDate() === `2026-12-${String(day.day).padStart(2, '0')}` || (this.testControls() && (this.clockDate() ?? '') < `2026-12-${String(day.day).padStart(2, '0')}`)))) {
      this.lateDiscovery.set(false)
      this.calendarOpen.set(false); this.history.set(null); this.unavailable.set(false); await this.selectDay(day.day, day.state === 'played' && day.outcome === 'pending'); return
    }
    if (day.state === 'missing') { this.history.set(null); this.calendarOpen.set(false); this.unavailable.set(true); this.selectedDay.set(day.day); return }
    return this.openCalendarHistory(day.day)
  }

  private async openCalendarHistory(day: number): Promise<boolean | void> {
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    this.loading.set(true); this.error.set(false)
    try {
      const history = await this.requestJson<History & { priorityResult: AdventResult | null }>(`/v1/advent-test/doors/${day}/history`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
      if (history.priorityResult) { this.calendarOpen.set(false); await this.showResult(history.priorityResult); return true }
      if (!history.quiz) throw new Error('History unavailable')
      if (this.archived()) {
        this.calendarOpen.set(false)
        this.history.set(history)
        this.selectedDay.set(day)
        setTimeout(() => this.historyHeading?.nativeElement.focus())
        return
      }
      if (history.result) { await this.showResult(history.result, true, undefined, true, true); return }
      this.calendarOpen.set(false)
      this.lateDiscovery.set(true)
      this.loading.set(false)
      await this.selectDay(day)
      if (this.preview() && this.contextCurrent(epoch, identity)) {
        setTimeout(() => {
          if (this.contextCurrent(epoch, identity)) this.giftButton?.nativeElement.focus()
        })
      }
    } catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
      this.error.set(true) }
    finally { if (this.contextCurrent(epoch, identity)) this.loading.set(false) }
  }

  async returnToCalendar(): Promise<void> {
    const result = this.result()
    if (result && !(await this.acknowledgeDisplayedResult(result))) { this.error.set(true); return }
    this.clearVisibilityListener()
    this.result.set(null); this.resultContent.set(null); this.quiz.set(null); this.preview.set(null)
    this.historicalResult.set(false)
    await this.openCalendar()
  }

  hasChristmasPoints(board: AdventRanking): boolean {
    return board.entries.some(entry => entry.pointsByDay?.[25] !== undefined)
  }

  finalRankingAvailable(): boolean {
    const date = this.clockDate()
    return this.rankingIsFinal() ?? (date !== null && date >= '2026-12-25')
  }

  async navigateRanking(): Promise<void> {
    this.closeFilm()
    if (this.raceOpen()) {
      this.closeRace()
      return
    }
    const result = this.result()
    if (result && !(await this.acknowledgeDisplayedResult(result))) { this.error.set(true); return }
    if (this.historicalResult()) {
      this.clearVisibilityListener()
      this.result.set(null); this.resultContent.set(null); this.quiz.set(null); this.preview.set(null)
      this.historicalResult.set(false)
      this.calendarOpen.set(true)
    }
    await this.openRanking()
  }

  async openRanking(): Promise<void> {
    this.closeFilm()
    this.personalResetConfirm.set(null)
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    if (this.loading() || this.submitting() || this.result() || this.sessionChanged() || this.rankingOpen()) return
    const restoreWaiting = this.waiting()
    const previousWaiting = restoreWaiting ? { day: this.selectedDay(), quiz: this.quiz(), preview: this.preview(), replay: this.replayToken, historical: this.historicalResult() } : null
    if (restoreWaiting) this.stopWaiting()
    this.loading.set(true)
    this.error.set(false)
    this.rankingError.set(false)
    try {
      const response = await this.requestJson<AdventRankingRead>('/v1/advent-test/ranking', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
      if (response.priorityResult) { await this.showResult(response.priorityResult); if (previousWaiting && !this.result()) throw new Error('Priority result unavailable'); return }
      if (!response.ranking) throw new Error('Ranking unavailable')
      const previewBoard = this.christmasFixture() && this.testMode() && this.testControls() ? this.christmasBoard() : null
      if (previewBoard) this.applyChristmasRanking(response.ranking)
      this.christmasFixture.set(null)
      this.rankingIsFinal.set(response.final ?? null)
      this.ranking.set(response.ranking)
      this.fictionalRanking.set(previewBoard)
      if (this.confirmationPreview()) { this.confirmationPreview.set(false); this.quiz.set(null) }
      this.calendarOpen.set(false); this.history.set(null); this.bonusOffer.set(false); this.selectedBonus.set(false)
      this.replayReloadFailed.set(false)
      this.rankingOpen.set(true)
      setTimeout(() => this.rankingHeading?.nativeElement.focus())
    } catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
      this.rankingError.set(true)
      if (previousWaiting) { this.selectedDay.set(previousWaiting.day); this.quiz.set(previousWaiting.quiz); this.preview.set(previousWaiting.preview); this.replayToken = previousWaiting.replay; this.historicalResult.set(previousWaiting.historical); this.unavailable.set(false); await this.beginWaiting() } }
    finally { if (this.contextCurrent(epoch, identity)) this.loading.set(false) }
  }

  closeRanking(restoreFocus = false): void {
    this.activeRace.set(null)
    this.rankingOpen.set(false)
    this.expandedRankingEntry.set(null)
    this.ranking.set(null)
    this.fictionalRanking.set(null)
    this.lastFictionalRanking = null
    if (restoreFocus) {
      setTimeout(() => this.rankingButton?.nativeElement.focus())
      if (this.matchingRefreshAt !== null && performance.now() >= this.matchingRefreshAt) {
        this.recheckChristmasAtMidnight(this.matching())
      }
    }
  }

  async resetGame(): Promise<void> {
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    if (!this.testMode() || !this.resetConfirm() || this.loading() || this.submitting()) return
    this.loading.set(true)
    this.error.set(false)
    try {
      const response = await fetch(`${this.api}/session/reset`, { method: 'POST', credentials: 'include', cache: 'no-store', headers: { ...this.csrfHeaders(), ...this.sessionHeaders() } })
      if (!this.contextCurrent(epoch, identity)) throw new StaleRequestError()
      if (!response.ok) throw new Error('Reset failed')
      this.resetConfirm.set(false)
      await this.start()
    } catch (error) { if (!(error instanceof StaleRequestError) && this.contextCurrent(epoch, identity)) { this.error.set(true); this.loading.set(false) } }
  }

  private shiftedDate(days: number): string | null {
    const current = this.clockDate()
    if (!current) return null
    const date = new Date(`${current}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() + days)
    const target = date.toISOString().slice(0, 10)
    return target >= '2026-12-01' && target <= '2027-01-15' ? target : null
  }

  async advanceClock(): Promise<void> {
    const target = this.shiftedDate(1)
    if (!this.testMode() || !target || this.loading() || this.submitting() || this.closingDay() !== null) return
    this.loading.set(true)
    this.error.set(false)
    this.christmasFixture.set(null)
    this.simulatedDate.set(target)
    try { await this.enterAt(target, true) }
    catch (error) { if (!(error instanceof StaleRequestError)) { this.error.set(true); this.loading.set(false) } }
  }

  async continueAfterResult(): Promise<void> {
    if (this.loading()) return
    const previousResult = this.result()
    this.loading.set(true)
    this.error.set(false)
    try {
      if (previousResult && !(await this.acknowledgeDisplayedResult(previousResult))) throw new Error('Acknowledgment failed')
      // Refresh the server reference using this tab’s simulation context.
      const clock = await this.requestJson<{ date: string }>('/v1/advent-test/clock', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
      this.clockDate.set(clock.date)
      this.quiz.set(null)
      this.preview.set(null)
      this.clearVisibilityListener()
      this.result.set(null)
      this.resultContent.set(null)
      this.replayToken = null
      this.unavailable.set(false)
      if (previousResult?.bonusUnseen) {
        const nextReveal = await this.requestJson<{ result: AdventResult | null }>('/v1/advent-test/results/latest-unseen', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
        if (nextReveal.result) { await this.showResult(nextReveal.result); return }
      }
      if (previousResult?.bonusAvailable && !this.afterChristmas()) {
        this.selectedDay.set(previousResult.day); this.selectedBonus.set(false); this.showBonusOffer(); this.loading.set(false); return
      }
      this.selectedBonus.set(false)
      if (this.requestedDay !== null || this.personalFilmRequested) { this.loading.set(false); await this.openCalendar(); return }
      if (clock.date >= '2026-12-25') {
        await this.enterChristmas()
        return
      }
      this.loading.set(false)
      const day = Math.min(24, Math.max(1, Number(clock.date.slice(-2))))
      const state = await this.requestJson<{ status: string }>(`/v1/advent-test/doors/${day}/answer`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
      if (state.status === 'recorded' && !this.testMode()) {
        const priority = await this.requestJson<{ result: AdventResult | null }>('/v1/advent-test/results/latest-unseen', { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() })
        if (priority.result) { await this.showResult(priority.result); return }
      }
      await this.selectDay(day, state.status === 'recorded' && !this.testMode())
    } catch (error) {
      if (error instanceof StaleRequestError) return
      this.error.set(true)
      this.loading.set(false)
    }
  }

  private showUnavailable(): void {
    this.clearVisibilityListener()
    this.result.set(null); this.resultContent.set(null); this.quiz.set(null); this.preview.set(null)
    this.generation = null; this.replayToken = null; this.choice.set(null)
    this.unavailable.set(true); this.error.set(false); this.loading.set(false)
  }

  async selectDay(day: number, calendarRevisit = false): Promise<void> {
    this.stopWaiting()
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    if (this.loading() || this.submitting() || (this.quiz() && this.answerState() === 'checking')) return
    this.selectedDay.set(day)
    this.unavailable.set(false)
    this.quiz.set(null)
    this.choice.set(null)
    this.answerState.set('checking')
    this.preview.set(null)
    this.loading.set(true)
    this.error.set(false)
    this.sessionChanged.set(false)
    try {
      const [content, state] = await Promise.all([
        this.requestJson<FictionalQuiz | null>(`/v1/advent-test/doors/${day}`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }, true),
        this.requestJson<AdventAnswerState>(`/v1/advent-test/doors/${day}/answer`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }),
      ])
      if (!content) { this.showUnavailable(); return }
      if (state.status === 'unavailable') { this.showUnavailable(); return }
      if (!['available', 'recorded', 'closed'].includes(state.status)) throw new Error('Invalid state')
      if (!this.memberMode && state.status === 'recorded' && !state.replayToken) throw new Error('Invalid state')
      this.preview.set(content)
      if (state.status === 'recorded') {
        const result = await this.requestJson<AdventResult | null>(`/v1/advent-test/doors/${day}/result`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }, true)
        if (result) {
          await this.showResult(result, calendarRevisit || this.productionPreview() || this.selectedFutureTestDay())
          return
        }
        this.replayToken = state.replayToken ?? null
        this.answerState.set('recorded')
        this.quiz.set(content)
        this.recordedLate = state.late === true
        this.recordedBonusAvailable = state.bonusAvailable === true
        if (!this.afterChristmas() && !this.selectedBonus() && state.bonusGift) { this.showBonusOffer(state.bonusGift); return }
        if (!this.afterChristmas() && !this.selectedBonus() && state.bonusAvailable) { this.showBonusOffer(); return }
        if (calendarRevisit && !state.late) {
          await this.beginWaiting()
          if (this.waiting() && this.contextCurrent(epoch, identity)) setTimeout(() => {
            if (this.waiting() && this.contextCurrent(epoch, identity)) this.recordedStatus?.nativeElement.focus()
          })
        }
      }
    } catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
      this.preview.set(null)
      this.error.set(true)
    } finally {
      if (this.contextCurrent(epoch, identity)) this.loading.set(false)
    }
  }

  async retryEntry(): Promise<void> {
    const target = this.simulatedDate()
    if (!target || this.sessionChanged()) { await this.start(); return }
    if (this.loading() || this.submitting()) return
    this.loading.set(true)
    this.error.set(false)
    try { await this.enterAt(target, this.testMode()) }
    catch (error) { if (!(error instanceof StaleRequestError)) { this.error.set(true); this.loading.set(false) } }
  }

  async previousDay(): Promise<void> {
    const target = this.shiftedDate(-1)
    if (!this.testMode() || !target || this.loading() || this.submitting() || this.closingDay() !== null || (this.quiz() && this.answerState() === 'checking')) return
    this.loading.set(true)
    this.error.set(false)
    this.christmasFixture.set(null)
    this.simulatedDate.set(target)
    try { await this.enterAt(target, true) }
    catch (error) { if (!(error instanceof StaleRequestError)) { this.error.set(true); this.loading.set(false) } }
  }

  async nextDay(): Promise<void> {
    if ((this.clockDate() ?? '') >= '2027-01-15') return
    await this.advanceClock()
  }

  async openDoor(): Promise<void> {
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    if (this.loading() || this.submitting() || (this.quiz() && this.answerState() === 'checking')) return
    if (!this.preview()) await this.selectDay(this.selectedDay())
    if (!this.contextCurrent(epoch, identity)) return
    const content = this.preview()
    if (content) {
      this.quiz.set(content)
      await this.reconcile()
      if (this.contextCurrent(epoch, identity)) setTimeout(() => { if (this.contextCurrent(epoch, identity)) (this.answerState() === 'recorded' ? this.recordedStatus : this.quizHeading)?.nativeElement.focus() })
    }
  }
  async reconcile(): Promise<void> {
    this.answerState.set('checking')
    try {
      const data = await this.requestJson<AdventAnswerState>(`/v1/advent-test/doors/${this.selectedDay()}/answer/reconcile`, { method: 'POST', credentials: 'include', cache: 'no-store', headers: { ...this.csrfHeaders(), ...this.sessionHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ late: this.lateDiscovery() }) })
      if (data.status === 'unavailable') { this.showUnavailable(); return }
      if (!['available', 'recorded', 'closed'].includes(data.status)) throw new Error('Invalid state')
      if (data.status === 'available' && !data.generation) throw new Error('Invalid state')
      if (!this.memberMode && data.status === 'recorded' && !data.replayToken) throw new Error('Invalid state')
      this.generation = data.generation ?? null
      this.replayToken = data.replayToken ?? null
      if (data.status === 'available' && data.late === true) this.lateDiscovery.set(true)
      this.answerState.set(data.status)
      this.recordedLate = data.late === true
      this.recordedBonusAvailable = data.bonusAvailable === true
      this.recordedBonusGift = data.bonusGift ?? null
      if (data.status === 'recorded' && !this.submitting()) {
        if (!this.afterChristmas() && !this.selectedBonus() && this.recordedBonusGift) this.showBonusOffer(this.recordedBonusGift)
        else if (this.productionPreview()) await this.showPreviewResult()
        else if (this.recordedLate) await this.showLateResult()
        else if (!this.afterChristmas() && !this.selectedBonus() && this.recordedBonusAvailable) this.showBonusOffer()
      }
    } catch (error) { if (!(error instanceof StaleRequestError)) { this.generation = null; this.answerState.set('uncertain') } }
  }

  async retryReplayContent(): Promise<void> {
    if (this.loading() || this.submitting()) return
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    this.replayReloading.set(true)
    try {
      await this.selectDay(this.selectedDay())
      if (this.contextCurrent(epoch, identity) && !this.error()) this.replayReloadFailed.set(false)
    } finally {
      if (this.contextCurrent(epoch, identity)) this.replayReloading.set(false)
    }
  }

  async replay(): Promise<void> {
    this.stopWaiting()
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    if (this.submitting() || this.answerState() !== 'recorded' || !this.replayToken) return
    this.replayBlocked.set(false)
    this.submitting.set(true)
    this.choice.set(null)
    const reveal = this.result()
    const historical = this.history()
    try {
      const result = await this.requestJson<{ status: string; replayToken?: string }>(`/v1/advent-test/doors/${this.selectedDay()}/answer/replay`, { method: 'POST', credentials: 'include', cache: 'no-store', headers: { ...this.csrfHeaders(), ...this.sessionHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ replayToken: this.replayToken }) })
      if (result.status === 'unavailable') { this.showUnavailable(); return }
      if (result.status === 'recorded' && !result.replayToken) throw new Error('Invalid state')
      if (!['available', 'recorded', 'closed'].includes(result.status)) throw new Error('Invalid state')
      if ((reveal || historical) && result.status !== 'available') throw new Error('Result changed')
      if (result.status === 'available') {
        this.selectedBonus.set(false); this.bonusOffer.set(false)
        this.clearVisibilityListener()
        this.lateDiscovery.set(reveal?.late === true)
        const previousContent = historical?.quiz ?? this.resultContent() ?? this.quiz() ?? this.preview()
        this.history.set(null)
        this.result.set(null)
        this.resultContent.set(null)
        this.quiz.set(null)
        this.preview.set(null)
        if (this.productionPreview() || this.selectedFutureTestDay()) {
          this.replayReloadFailed.set(false)
          this.replayReloading.set(true)
          try {
            const currentContent = await this.requestJson<FictionalQuiz | null>(`/v1/advent-test/doors/${this.selectedDay()}`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }, true)
            if (!currentContent) throw new Error('Quiz unavailable')
            this.quiz.set(currentContent)
            this.preview.set(currentContent)
          } catch (error) {
            if (!(error instanceof StaleRequestError) && this.contextCurrent(epoch, identity)) this.replayReloadFailed.set(true)
            throw error
          } finally {
            if (this.contextCurrent(epoch, identity)) this.replayReloading.set(false)
          }
        } else this.quiz.set(previousContent)
      }
      await this.reconcile()
      if (this.contextCurrent(epoch, identity)) setTimeout(() => { if (this.contextCurrent(epoch, identity)) (this.answerState() === 'recorded' ? this.recordedStatus : this.quizHeading)?.nativeElement.focus() })
    } catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
      this.generation = null; if (error instanceof ReplayBlockedError) { this.replayBlocked.set(true); this.error.set(true) } else if (reveal || historical) this.error.set(true); else this.answerState.set('uncertain') }
    finally { if (this.contextCurrent(epoch, identity)) this.submitting.set(false) }
  }

  async confirm(): Promise<void> {
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    const choice = this.choice()
    if (choice === null || this.submitting() || this.answerState() !== 'available' || !this.generation) return
    this.submitting.set(true)
    try {
      const attemptId = crypto.randomUUID()
      const url = `/v1/advent-test/doors/${this.selectedDay()}/answer`
      const headers = { ...this.csrfHeaders(), ...this.sessionHeaders(), 'Content-Type': 'application/json' }
      const reserved = await this.requestJson<AdventAnswerState>(`${url}/reserve`, {
        method: 'POST', credentials: 'include', cache: 'no-store', headers, body: JSON.stringify({ attemptId, generation: this.generation }),
      })
      if (reserved.status === 'unavailable') { this.showUnavailable(); return }
      if (reserved.status === 'recorded') {
        if (!this.memberMode && !reserved.replayToken) throw new Error('Invalid state')
        this.replayToken = reserved.replayToken ?? null
        this.recordedLate = reserved.late === true
        this.recordedBonusAvailable = reserved.bonusAvailable === true
        this.recordedBonusGift = reserved.bonusGift ?? null
        this.answerState.set('recorded')
        return
      }
      if (reserved.status === 'closed') { this.answerState.set('closed'); return }
      if (reserved.status !== 'available') throw new Error('Uncertain')
      const data = await this.requestJson<AdventAnswerState>(url, {
        method: 'POST', credentials: 'include', cache: 'no-store', headers, body: JSON.stringify({ choice, attemptId }),
      })
      if (data.status === 'unavailable') { this.showUnavailable(); return }
      if (data.status !== 'recorded' && data.status !== 'closed') throw new Error('Uncertain')
      if (!this.memberMode && data.status === 'recorded' && !data.replayToken) throw new Error('Invalid state')
      this.replayToken = data.replayToken ?? null
      this.recordedLate = data.late === true
      this.recordedBonusAvailable = data.bonusAvailable === true
      this.recordedBonusGift = data.bonusGift ?? null
      this.answerState.set(data.status)
    } catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
      if (this.sessionChanged()) this.answerState.set('uncertain')
      else await this.reconcile()
    }
    finally {
      if (!this.contextCurrent(epoch, identity)) return
      this.submitting.set(false)
      if (this.answerState() === 'recorded' && !this.afterChristmas() && !this.selectedBonus() && this.recordedBonusGift) {
        this.showBonusOffer(this.recordedBonusGift)
        return
      }
      if (this.answerState() === 'recorded' && this.productionPreview()) {
        try { await this.showPreviewResult(); return } catch (error) {
          if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
          this.answerState.set('uncertain'); return
        }
      }
      if (this.answerState() === 'recorded' && this.recordedLate) {
        try { await this.showLateResult(); return } catch (error) {
      if (error instanceof StaleRequestError || !this.contextCurrent(epoch, identity)) return
          this.answerState.set('uncertain'); return }
      }
      if (this.answerState() === 'recorded' && !this.afterChristmas() && !this.selectedBonus() && this.recordedBonusAvailable) { this.showBonusOffer(); return }
      if (this.answerState() === 'recorded') setTimeout(() => { if (this.contextCurrent(epoch, identity)) this.recordedStatus?.nativeElement.focus() })
    }
  }

  private async showLateResult(): Promise<void> {
    const result = await this.requestJson<AdventResult | null>(`/v1/advent-test/doors/${this.selectedDay()}/result`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }, true)
    if (!result && this.testMode() && this.clockDate() === `2026-12-${String(this.selectedDay()).padStart(2, '0')}`) {
      const epoch = this.projectionEpoch
      const identity = this.auth.sessionUser()?.id ?? null
      setTimeout(() => { if (this.contextCurrent(epoch, identity)) this.recordedStatus?.nativeElement.focus() })
      return
    }
    if (!result || !result.late) throw new Error('Late result unavailable')
    await this.showResult(result, true)
  }

  private async showPreviewResult(): Promise<void> {
    const result = await this.requestJson<AdventResult | null>(`/v1/advent-test/doors/${this.selectedDay()}/result`, { credentials: 'include', cache: 'no-store', headers: this.sessionHeaders() }, true)
    if (!result) throw new Error('Preview result unavailable')
    await this.showResult(result, true)
  }

  private contextCurrent(epoch: number, identity: string | null): boolean {
    return epoch === this.projectionEpoch && identity === (this.auth.sessionUser()?.id ?? null)
  }

  private async requestJson<T>(url: string, options: RequestInit, notFoundAsNull = false): Promise<T> {
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    const mutation = (options.method ?? 'GET').toUpperCase() !== 'GET'
    if (mutation) this.pendingMutations.update(n => n + 1)
    try {
      return await this.requestJsonOnce<T>(url, options, notFoundAsNull)
    } catch (error) {
      if (!this.contextCurrent(epoch, identity)) throw new StaleRequestError()
      if ((options.method ?? 'GET').toUpperCase() !== 'GET' || !(error instanceof TransientReadError)) throw error
      return await this.requestJsonOnce<T>(url, options, notFoundAsNull)
    } finally { if (mutation) this.pendingMutations.update(n => n - 1) }
  }

  private async requestJsonOnce<T>(url: string, options: RequestInit, notFoundAsNull: boolean): Promise<T> {
    const epoch = this.projectionEpoch
    const identity = this.auth.sessionUser()?.id ?? null
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new TransientReadError('Timeout')) }, REQUEST_TIMEOUT_MS)
    })
    try {
      return await Promise.race([
        (async () => {
          const selectedUrl = this.selectedBonus() && /\/doors\/\d+(?:\/|$)/.test(url) && !url.includes('?') ? `${url}?bonus=true` : url
          const response = await fetch(selectedUrl.replace('/v1/advent-test', this.api), { ...options, signal: controller.signal }).catch(() => { throw new TransientReadError('Network failure') })
          if (epoch !== this.projectionEpoch || identity !== (this.auth.sessionUser()?.id ?? null)) throw new StaleRequestError()
          if (response.status === 423) throw new ReplayBlockedError()
          if (response.status === 409) {
            this.sessionChanged.set(true)
            this.fictionalRanking.set(null)
            this.lastFictionalRanking = null
            this.generation = null
            this.replayToken = null
          }
          if ((response.status === 404 || response.status === 204) && notFoundAsNull) return null as T
          if (response.status >= 500) throw new TransientReadError('Server unavailable')
          if (!response.ok) throw new Error('Unavailable')
          try {
            const data = await response.json() as T
            if (epoch !== this.projectionEpoch || identity !== (this.auth.sessionUser()?.id ?? null)) throw new StaleRequestError()
            return data
          }
          catch (error) { if (error instanceof TypeError) throw new TransientReadError('Response interrupted'); throw error }
        })(),
        timeout,
      ])
    } catch (error) {
      if (!this.contextCurrent(epoch, identity)) throw new StaleRequestError()
      throw error
    } finally { clearTimeout(timer) }
  }

  readonly readAwardsPreview = async (signal: AbortSignal): Promise<ArrayBuffer | null> => {
    const identity = this.auth.sessionUser()?.id ?? null
    const epoch = this.projectionEpoch
    const session = this.sessionId
    const current = () => !signal.aborted && this.contextCurrent(epoch, identity) && this.sessionId === session &&
      this.productionPreview() && (this.calendarOpen() || (this.christmasPreviewOpen() && this.christmasResultSeen())) && !this.sessionChanged() && !this.loading() && !this.result()
    if (!current()) throw new StaleRequestError()
    const response = await fetch(`${this.api}/awards-preview`, {
      credentials: 'include', cache: 'no-store', signal,
      headers: { ...this.sessionHeaders(), 'X-Advent-User': identity ?? '' },
    })
    if (!current()) throw new StaleRequestError()
    if (response.status === 412) {
      await this.openCalendar()
      return null
    }
    if (response.status === 409) this.sessionChanged.set(true)
    if (!response.ok || response.headers.get('Content-Type') !== 'application/octet-stream') throw new Error('Unavailable')
    const bytes = await response.arrayBuffer()
    if (!current()) throw new StaleRequestError()
    if (!bytes.byteLength || bytes.byteLength > 5_000_000) throw new Error('Invalid size')
    return bytes
  }

  private sessionHeaders(): Record<string, string> {
    return {
      ...(this.sessionId ? { 'X-Advent-Test-Session': this.sessionId } : {}),
      ...(this.productionPreview() ? { 'X-Advent-Preview': 'true' } : {}),
      ...(this.testMode() ? { 'X-Advent-Test-Mode': 'true' } : {}),
      ...(this.testMode() && this.simulatedDate() ? { 'X-Advent-Simulated-Date': this.simulatedDate()! } : {}),
    }
  }

  private csrfHeaders(): Record<string, string> {
    const token = document.cookie.split('; ').find(item => item.startsWith('XSRF-TOKEN='))?.slice('XSRF-TOKEN='.length)
    return token ? { 'X-XSRF-TOKEN': decodeURIComponent(token) } : {}
  }

}
