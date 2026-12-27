import { Component, Input, Output, EventEmitter, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { navGroupsFor, groupColor } from '../core/nav/nav-items';
import { Router, NavigationEnd } from '@angular/router';

@Component({
  selector: 'app-premium-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  template: `
    <aside class="premium-sidebar" [class.collapsed]="collapsed">
      <!-- Brand -->
      <div class="brand">
        <div class="logo">E</div>
        <div class="brand-copy" *ngIf="!collapsed">
          <strong>EduCampus</strong>
          <small>SCHOOL MANAGEMENT</small>
        </div>
      </div>

      <!-- Navigation: role-based, grouped, collapsible -->
      <nav class="nav" aria-label="Main navigation">
        @for (group of groups(); track group.name) {
          @if (!collapsed) {
            <button type="button" class="nav-label" (click)="toggle(group.name)"
              [attr.aria-expanded]="isOpen(group.name)">
              <span class="group-dot" [style.background]="color(group.name)"></span>
              <span class="group-name">{{ group.name }}</span>
              <i [class]="isOpen(group.name) ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"></i>
            </button>
          }
          @if (collapsed || isOpen(group.name)) {
            @for (item of group.items; track item.route) {
              <a class="nav-item" [class.collapsed]="collapsed" [routerLink]="item.route"
                routerLinkActive="active" [routerLinkActiveOptions]="{exact: true}"
                [attr.title]="collapsed ? item.label : null" [attr.aria-label]="collapsed ? item.label : null"
                (click)="navigated.emit()">
                <i class="nav-icon" [class]="item.icon" [style.color]="color(group.name)"></i>
                @if (!collapsed) { <span>{{ item.label }}</span> }
              </a>
            }
          }
        }
      </nav>

      <!-- Collapse Button -->
      <button class="collapse-btn" (click)="toggleCollapse()" [title]="collapsed ? 'Expand sidebar' : 'Collapse sidebar'">
        {{ collapsed ? '→' : '←' }}
      </button>
    </aside>
  `,
  styles: [`
    .premium-sidebar {
      width: var(--sidebar-w);
      background: linear-gradient(180deg, var(--navy), var(--navy2));
      color: white;
      padding: 24px 16px;
      position: fixed;
      inset: 0 auto 0 0;
      z-index: 50;
      display: flex;
      flex-direction: column;
      transition: width 0.25s ease;
      overflow-y: auto;
    }

    .premium-sidebar.collapsed {
      width: var(--sidebar-collapsed-w);
      padding: 24px 10px;
    }

    /* Brand */
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 2px 10px 28px;
    }

    .logo {
      width: 42px;
      height: 42px;
      border-radius: 14px;
      background: linear-gradient(135deg, #a18aff, #5e57dd);
      display: grid;
      place-items: center;
      font-weight: 900;
      font-size: 18px;
      box-shadow: 0 8px 20px rgba(101, 92, 231, 0.33);
      flex-shrink: 0;
    }

    .brand-copy strong {
      font-size: 18px;
      letter-spacing: -0.4px;
      display: block;
    }

    .brand-copy small {
      display: block;
      color: #aeb4d1;
      font-size: 10px;
      letter-spacing: 1.8px;
      margin-top: 3px;
    }

    /* Navigation Labels */
    .nav-label {
      font-size: 10px;
      letter-spacing: 1.5px;
      color: #858cac;
      padding: 10px 12px 9px;
      font-weight: 800;
      text-transform: uppercase;
    }

    /* Navigation Items */
    .nav {
      display: grid;
      gap: 5px;
    }

    .nav-item {
      border: 0;
      background: transparent;
      color: #d4daf0;
      text-align: left;
      padding: 10px 13px;
      border-radius: 11px;
      display: flex;
      align-items: center;
      gap: 13px;
      cursor: pointer;
      font-size: 12.5px;
      font-weight: 650;
      transition: all 0.2s ease;
      text-decoration: none;
    }

    .nav-item.collapsed {
      justify-content: center;
      padding: 12px;
    }

    .nav-item:hover {
      background: rgba(255, 255, 255, 0.08);
      color: white;
    }

    .premium-sidebar .nav-item {
      color: #eef2ff !important;
      opacity: 1 !important;
      text-shadow: 0 1px 1px rgba(7, 14, 35, 0.18);
    }

    .premium-sidebar .nav-item .nav-icon {
      color: #c7d2e9 !important;
      opacity: 1 !important;
    }

    .premium-sidebar .nav-item:hover,
    .premium-sidebar .nav-item:hover .nav-icon,
    .premium-sidebar .nav-item.active,
    .premium-sidebar .nav-item.active .nav-icon {
      color: #ffffff !important;
      opacity: 1 !important;
    }

    .nav-item.active {
      background: linear-gradient(100deg, rgba(107, 97, 233, 0.96), rgba(130, 112, 237, 0.78));
      color: white;
      box-shadow: 0 8px 20px rgba(98, 89, 220, 0.20);
      border-left: 3px solid #a9a3ff;
      padding-left: 10px;
    }

    .nav-icon {
      width: 19px;
      text-align: center;
      font-size: 16px;
      flex-shrink: 0;
    }

    /* Sidebar Bottom */
    .sidebar-bottom {
      margin-top: auto;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 15px;
      padding: 14px;
    }

    .sidebar-bottom strong {
      font-size: 12px;
      display: block;
    }

    .sidebar-bottom p {
      font-size: 11px;
      color: #aeb4d1;
      line-height: 1.5;
      margin: 7px 0 12px;
    }

    .progress {
      height: 5px;
      background: rgba(255, 255, 255, 0.13);
      border-radius: 8px;
      overflow: hidden;
    }

    .progress span {
      display: block;
      width: 72%;
      height: 100%;
      background: linear-gradient(90deg, #8b7bff, #53d6bd);
      border-radius: 8px;
    }

    /* Collapse Button */
    .collapse-btn {
      position: absolute;
      top: 24px;
      right: -12px;
      width: 24px;
      height: 24px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--surface);
      color: var(--ink);
      display: grid;
      place-items: center;
      font-size: 12px;
      cursor: pointer;
      z-index: 51;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    }

    .collapse-btn:hover {
      background: var(--primary-soft);
      color: var(--primary);
    }

    /* Scrollbar */
    .premium-sidebar::-webkit-scrollbar {
      width: 4px;
    }

    .premium-sidebar::-webkit-scrollbar-track {
      background: transparent;
    }

    .premium-sidebar::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.1);
      border-radius: 2px;
    }

    .premium-sidebar::-webkit-scrollbar-thumb:hover {
      background: rgba(255, 255, 255, 0.2);
    }

    /* Responsive */
    @media (max-width: 800px) {
      .premium-sidebar {
        transform: translateX(-100%);
      }
      
      .premium-sidebar.open {
        transform: translateX(0);
      }
      
      .collapse-btn {
        display: none;
      }
    }

    :host { display: contents; }
    .nav { display: flex; flex-direction: column; gap: 3px; padding-bottom: 24px; }
    button.nav-label {
      display: flex; align-items: center; gap: 9px; width: 100%; margin-top: 10px;
      border: 0; background: transparent; cursor: pointer; text-align: left;
      color: #aab3d3; font: inherit; font-size: 10.5px; font-weight: 800;
      letter-spacing: 1.3px; text-transform: uppercase; padding: 9px 12px;
      border-radius: 9px;
    }
    button.nav-label:hover { background: rgba(255,255,255,.06); color: #fff; }
    button.nav-label .group-name { flex: 1; }
    button.nav-label i { font-size: 10px; }
    .group-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
    .nav-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    :host(.open) .premium-sidebar { transform: translateX(0); }
    @media (max-width: 800px) {
      .premium-sidebar { width: min(290px, 86vw); box-shadow: 0 0 40px rgba(0,0,0,.35); }
    }
  `]
})
export class PremiumSidebarComponent {
  @Input() collapsed = false;
  @Output() collapsedChange = new EventEmitter<boolean>();

  constructor(private auth: AuthService, private router: Router) {
    this.router.events.subscribe(e => { if (e instanceof NavigationEnd) this.currentUrl.set(e.urlAfterRedirects.split('?')[0]); });
  }

  @Output() navigated = new EventEmitter<void>();

  private openState = signal<Record<string, boolean>>({});
  private currentUrl = signal(window.location.pathname);

  groups = computed(() => navGroupsFor(this.auth.user()?.roles ?? []));

  isOpen(name: string): boolean {
    const saved = this.openState()[name];
    if (saved !== undefined) return saved;
    // Open the group that holds the current page, plus the first group.
    const g = this.groups().find(x => x.name === name);
    const url = this.currentUrl();
    const holdsPage = !!g?.items.some(i => url === i.route || url.startsWith(i.route + '/'));
    return holdsPage || this.groups()[0]?.name === name || name === 'Admissions & People';
  }

  toggle(name: string) {
    const open = this.isOpen(name);
    this.openState.update(s => ({ ...s, [name]: !open }));
  }

  color(name: string): string { return groupColor(name); }

  toggleCollapse() {
    this.collapsed = !this.collapsed;
    this.collapsedChange.emit(this.collapsed);
  }
}
