import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthApiService } from '../../core/auth/auth-api.service';
import { PwaInstallService } from '../../core/pwa/pwa-install.service';
import { UserAccountMenuItemsComponent } from './user-account-menu-items';

describe('UserAccountMenuItemsComponent', () => {
  const sessionUser = signal<{ id: string } | null>(null);
  const sessionIdentityVersion = signal(0);
  afterEach(() => { sessionUser.set(null); sessionIdentityVersion.set(0); vi.unstubAllGlobals(); });
  async function setup(options?: {
    pwaInstalled?: boolean;
    showLogout?: boolean;
    routerUrl?: string;
  }) {
    await TestBed.configureTestingModule({
      imports: [UserAccountMenuItemsComponent],
      providers: [
        provideRouter([]),
        {
          provide: PwaInstallService,
          useValue: {
            isPwaInstalled: () => options?.pwaInstalled ?? true,
            installFromUserMenu: vi.fn(),
          },
        },
        {
          provide: AuthApiService,
          useValue: {
            logout: vi.fn().mockResolvedValue(true),
            sessionUser, sessionIdentityVersion,
          },
        },
      ],
    }).compileComponents();

    if (options?.routerUrl) {
      const router = TestBed.inject(Router);
      Object.defineProperty(router, 'url', {
        value: options.routerUrl,
        configurable: true,
      });
    }

    const fixture = TestBed.createComponent(UserAccountMenuItemsComponent);
    if (options?.showLogout === false) {
      fixture.componentRef.setInput('showLogout', false);
    }
    fixture.detectChanges();

    return fixture;
  }

  it('renders Mon compte and logout by default', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('Mon compte');
    expect(fixture.nativeElement.querySelector('a[href="/a-propos"]')?.textContent).toContain('À propos');
    expect(fixture.nativeElement.textContent).toContain('Se déconnecter');
    expect(fixture.nativeElement.textContent).not.toContain("Ma saison en un clin d'œil");
    expect(fixture.nativeElement.textContent).not.toContain('Mon agenda');
  });

  it('orders account, install, about, divider and logout', async () => {
    const fixture = await setup({ pwaInstalled: false });
    const elements = Array.from(fixture.nativeElement.querySelectorAll('[mat-menu-item], mat-divider')) as HTMLElement[];
    expect(elements.map((element) => element.tagName === 'MAT-DIVIDER' ? 'separator' : element.textContent?.trim()))
      .toEqual(['Mon compte', "Installer l'app", 'À propos', 'separator', 'Se déconnecter']);
  });

  it('hides logout when showLogout is false', async () => {
    const fixture = await setup({ showLogout: false });
    expect(fixture.nativeElement.textContent).not.toContain('Se déconnecter');
    expect(fixture.nativeElement.querySelector('mat-divider')).toBeNull();
  });

  it('hides Mon compte when already on /compte', async () => {
    const fixture = await setup({ routerUrl: '/compte' });
    expect(fixture.nativeElement.textContent).not.toContain('Mon compte');
    expect(fixture.nativeElement.textContent).toContain('Se déconnecter');
  });

  it('hides Mon compte when on a child tab route', async () => {
    const fixture = await setup({ routerUrl: '/compte/preferences' });
    expect(fixture.nativeElement.textContent).not.toContain('Mon compte');
    expect(fixture.nativeElement.textContent).toContain('Se déconnecter');
  });

  it('shows Installer l\'app when PWA is not installed', async () => {
    const fixture = await setup({ pwaInstalled: false });
    expect(fixture.nativeElement.textContent).toContain("Installer l'app");
  });

  it('hides Installer l\'app when PWA is installed', async () => {
    const fixture = await setup({ pwaInstalled: true });
    expect(fixture.nativeElement.textContent).not.toContain("Installer l'app");
  });

  it('calls installFromUserMenu when install item is clicked', async () => {
    const installFromUserMenu = vi.fn();
    await TestBed.configureTestingModule({
      imports: [UserAccountMenuItemsComponent],
      providers: [
        provideRouter([]),
        {
          provide: PwaInstallService,
          useValue: {
            isPwaInstalled: () => false,
            installFromUserMenu,
          },
        },
        {
          provide: AuthApiService,
          useValue: { logout: vi.fn().mockResolvedValue(true), sessionUser, sessionIdentityVersion },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(UserAccountMenuItemsComponent);
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('button');
    const installBtn = Array.from(buttons).find((btn) =>
      (btn as HTMLButtonElement).textContent?.includes("Installer l'app"),
    ) as HTMLButtonElement | undefined;
    expect(installBtn).toBeTruthy();
    installBtn!.click();
    expect(installFromUserMenu).toHaveBeenCalled();
  });

  it('keeps Avent-première out of the account menu', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).not.toContain('Avent-première');
  });
});
