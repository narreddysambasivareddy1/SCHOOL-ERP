import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-shell',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="platform-app">
      <div class="platform-shell" [class.collapsed]="collapsed()" [class.nav-open]="navOpen()">
        <aside class="platform-sidebar" id="platform-nav">
          <div class="platform-brand">
            <span class="platform-mark"><i class="pi pi-building"></i></span>
            @if (!collapsed()) {
              <div><strong>EduCampus</strong><small>Platform administration</small></div>
            }
          </div>
          <nav class="platform-nav" aria-label="Platform">
            @for (item of nav; track item.route) {
              <a [routerLink]="item.route" routerLinkActive="active" (click)="navOpen.set(false)">
                <i [class]="item.icon"></i>
                @if (!collapsed()) { <span>{{ item.label }}</span> }
              </a>
            }
          </nav>
          <footer>
            <button class="platform-btn ghost" type="button" (click)="collapsed.set(!collapsed())">{{ collapsed() ? 'Expand' : 'Collapse' }}</button>
            <button class="platform-btn secondary" type="button" (click)="logout()">Log out</button>
          </footer>
        </aside>
        <div>
          <header class="platform-topbar">
            <div>
              <button class="platform-btn ghost menu-toggle" type="button" (click)="navOpen.set(!navOpen())" aria-label="Open navigation">Menu</button>
              <strong>Platform control</strong>
            </div>
            <div class="platform-user">
              <span class="platform-avatar">{{ initials() }}</span>
              <span>{{ session.admin()?.firstName }} {{ session.admin()?.lastName }}</span>
            </div>
          </header>
          <div class="platform-content">
            <router-outlet />
          </div>
        </div>
      </div>
      <div class="platform-toast-stack" aria-live="polite">
        @for (toast of ui.toasts(); track toast.id) {
          <div class="platform-toast" [class.err]="toast.kind === 'err'">{{ toast.text }}</div>
        }
      </div>
      @if (ui.confirm(); as dialog) {
        <div class="platform-modal-back" role="presentation">
          <div class="platform-modal platform-card" role="dialog" aria-modal="true" [attr.aria-label]="dialog.title">
            <h2>{{ dialog.title }}</h2>
            <p>{{ dialog.message }}</p>
            <div class="platform-actions">
              <button class="platform-btn ghost" type="button" (click)="ui.answer(false)">Cancel</button>
              <button class="platform-btn" [class.danger]="dialog.danger" type="button" (click)="ui.answer(true)">{{ dialog.confirmLabel }}</button>
            </div>
          </div>
        </div>
      }
    </div>
  `
})
export class PlatformShellComponent {
  collapsed = signal(false);
  navOpen = signal(false);
  nav = [
    { label: 'Dashboard', icon: 'pi pi-th-large', route: '/platform/dashboard' },
    { label: 'Leads', icon: 'pi pi-megaphone', route: '/platform/leads' },
    { label: 'Organizations', icon: 'pi pi-building', route: '/platform/organizations' },
    { label: 'Campuses', icon: 'pi pi-map-marker', route: '/platform/campuses' },
    { label: 'Administrators', icon: 'pi pi-users', route: '/platform/administrators' },
    { label: 'Subscriptions', icon: 'pi pi-credit-card', route: '/platform/subscriptions' },
    { label: 'Audit logs', icon: 'pi pi-history', route: '/platform/audit-logs' },
    { label: 'Settings', icon: 'pi pi-cog', route: '/platform/settings' }
  ];

  constructor(public session: PlatformSessionService, public ui: PlatformUiService, private router: Router) {}

  initials() {
    const admin = this.session.admin();
    return `${admin?.firstName?.[0] || 'P'}${admin?.lastName?.[0] || ''}`.toUpperCase();
  }

  logout() {
    this.session.logout();
    this.router.navigateByUrl('/platform/login');
  }
}
