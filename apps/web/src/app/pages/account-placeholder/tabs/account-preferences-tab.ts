import { Component, ViewEncapsulation } from '@angular/core'

import { GoogleCalendarIndicator } from '../../../shared/google-calendar/google-calendar-indicator'
import { MemberPreferencesForm } from '../../../shared/member-preferences-form/member-preferences-form'

@Component({
  selector: 'app-account-preferences-tab',
  imports: [MemberPreferencesForm, GoogleCalendarIndicator],
  templateUrl: './account-preferences-tab.html',
  styleUrl: '../account-placeholder.scss',
  encapsulation: ViewEncapsulation.None,
})
export class AccountPreferencesTab {}
