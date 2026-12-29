import { Component, input } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { RouterLink } from '@angular/router'
import { troupeAdminAuditPath, troupeAdminSettingsPath, troupeHubPath } from '../core/navigation/troupe-routes'

export type TroupeTab = 'troupe' | 'spectacles' | 'membres' | 'parametres' | 'journal'

@Component({
  selector: 'app-troupe-tabs',
  imports: [MatButtonModule, MatIconModule, RouterLink],
  template: `
    <nav aria-label="Ma troupe">
      @for (tab of tabs; track tab.key) {
        @if (tab.key !== 'membres' || showMembers()) {
          @if (!('admin' in tab) || admin()) {
            <a mat-button [routerLink]="path(tab.key)"
               [queryParams]="tab.key === 'spectacles' || tab.key === 'membres' ? { onglet: tab.key } : null"
               [attr.aria-current]="active() === tab.key ? 'page' : null">
              <span><mat-icon aria-hidden="true">{{ tab.icon }}</mat-icon>{{ tab.label }}</span>
            </a>
          }
        }
      }
    </nav>
  `,
  styles: `
    :host { display: block; container-type: inline-size; margin-bottom: 1.25rem; }
    nav { display: flex; background: var(--mat-sys-surface-container); border-radius: 12px; }
    a[mat-button] {
      flex: 1;
      min-width: 0;
      padding: 0;
      height: 56px;
      border-radius: 0;
      color: var(--mat-sys-on-surface-variant);
      border-bottom: 3px solid transparent;
    }
    a[aria-current] { color: var(--mat-sys-primary); border-color: currentColor; font-weight: 700; }
    span { display: flex; align-items: center; gap: 6px; }
    @container (max-width: 620px) {
      a[mat-button] { height: 64px; font-size: clamp(10px, 3.25cqw, 13px); letter-spacing: 0; }
      a[mat-button]:last-child { flex: 1.1; }
      span { flex-direction: column; gap: 3px; }
    }
  `,
})
export class TroupeTabs {
  readonly slug = input.required<string>()
  readonly active = input.required<TroupeTab>()
  readonly admin = input(false)
  readonly showMembers = input(true)
  protected readonly tabs = [
    { key: 'troupe', icon: 'groups', label: 'Troupe' },
    { key: 'spectacles', icon: 'theater_comedy', label: 'Spectacles' },
    { key: 'membres', icon: 'person', label: 'Membres' },
    { key: 'parametres', icon: 'settings', label: 'Paramètres', admin: true },
    { key: 'journal', icon: 'history', label: 'Journal', admin: true },
  ] as const

  protected path(key: TroupeTab): string[] {
    if (key === 'parametres') return troupeAdminSettingsPath(this.slug())
    if (key === 'journal') return troupeAdminAuditPath(this.slug())
    return troupeHubPath(this.slug())
  }
}
