import { Component, OnInit, signal, HostListener } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { SchoolContextService } from '../core/services/school-context.service';
import { ApiService } from '../core/services/api.service';
import { PremiumSidebarComponent } from './premium-sidebar.component';

@Component({
  selector: 'app-premium-shell',
  standalone: true,
  imports: [RouterOutlet, CommonModule, FormsModule, PremiumSidebarComponent],
  template: `
    <div class="premium-app-shell">
      <!-- Sidebar Backdrop for Mobile -->
      <button class="sidebar-backdrop" type="button" [hidden]="!sidebarOpen()"
        aria-label="Close navigation" (click)="sidebarOpen.set(false)"></button>

      <!-- Premium Sidebar -->
      <app-premium-sidebar 
        [collapsed]="sidebarCollapsed()" 
        (collapsedChange)="sidebarCollapsed.set($event)"
        [class.open]="sidebarOpen()">
      </app-premium-sidebar>

      <!-- Main Layout -->
      <div class="layout" [class.collapsed]="sidebarCollapsed()">
        <!-- Topbar -->
        <header class="topbar">
          <button class="icon-btn mobile-menu-btn" (click)="sidebarOpen.set(!sidebarOpen())"
            [attr.aria-expanded]="sidebarOpen()" aria-label="Toggle navigation">
            ☰
          </button>

          <!-- Search -->
          <div class="search">
            <span class="search-icon">⌕</span>
            <input placeholder="Search anything..." (keydown.enter)="onSearch($event)">
          </div>

          <!-- Route Context -->
          <nav class="route-context" aria-label="Breadcrumb">
            <span>{{ currentGroup() }}</span>
            <strong>{{ currentPage() }}</strong>
          </nav>

          <!-- Topbar Actions -->
          <div class="topbar-right">
            <!-- Academic Year Selector -->
            @if (years().length) {
              <select class="year-select" [ngModel]="ctx.academicYearId" (ngModelChange)="onYearChange($event)" aria-label="Academic year">
                @for (y of years(); track y.id) {
                  <option [value]="y.id">{{ y.name }}</option>
                }
              </select>
            }

            <!-- Notifications -->
            <button class="icon-btn notifications" title="Notifications">
              <span class="bell">♧</span>
              <span class="dot"></span>
            </button>

            <!-- User Profile -->
            <div class="user-wrap">
              <button class="user-btn" type="button" (click)="$event.stopPropagation(); userMenu.set(!userMenu())" 
                [attr.aria-expanded]="userMenu()">
                <span class="avatar">{{ initials() }}</span>
                <span class="user-meta">
                  <span class="user-name">{{ auth.user()?.firstName }} {{ auth.user()?.lastName }}</span>
                  <span class="role-badge">{{ primaryRole() }}</span>
                </span>
                <span class="chevron">▼</span>
              </button>

              <!-- User Menu -->
              @if (userMenu()) {
                <div class="menu">
                  <div class="menu-meta">{{ auth.user()?.email }}</div>
                  <div class="menu-meta">{{ ctx.locale }} · {{ ctx.currency }}</div>
                  
                  <div class="menu-section">
                    <div class="menu-meta">Appearance</div>
                    <div class="mode-switch" role="group" aria-label="Appearance">
                      <button type="button" [class.on]="themeMode() === 'light'" (click)="setThemeMode('light')">Light</button>
                      <button type="button" [class.on]="themeMode() === 'dark'" (click)="setThemeMode('dark')">Dark</button>
                    </div>
                  </div>

                  <button type="button" class="menu-item" (click)="auth.logout()">
                    <span class="menu-icon">↪</span>
                    Sign out
                  </button>
                </div>
              }
            </div>
          </div>
        </header>

        <!-- Main Content -->
        <main class="main-content">
          <router-outlet />
        </main>
      </div>

      <!-- Command Palette -->
      @if (paletteOpen()) {
        <div class="palette-back" (click)="paletteOpen.set(false)">
          <div class="palette" (click)="$event.stopPropagation()" role="dialog" aria-label="Jump to">
            <div class="palette-input">
              <span class="search-icon">⌕</span>
              <input #cmdInput type="search" placeholder="Jump to a page…" 
                [ngModel]="query()" (ngModelChange)="query.set($event)" />
            </div>
            <div class="palette-list">
              @for (item of filteredNav(); track item.route) {
                <button type="button" class="palette-item" (click)="go(item.route)">
                  <span class="item-icon">{{ item.icon }}</span>
                  <span>{{ item.label }}</span>
                  <small>{{ item.group }}</small>
                </button>
              } @empty {
                <div class="palette-empty">No matching pages</div>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .premium-app-shell {
      min-height: 100vh;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--font-ui);
    }

    /* Layout */
    .layout {
      margin-left: var(--sidebar-w);
      min-height: 100vh;
      transition: margin-left 0.25s ease;
    }

    .layout.collapsed {
      margin-left: var(--sidebar-collapsed-w);
    }

    /* Topbar */
    .topbar {
      display: flex;
      align-items: center;
      height: var(--topbar-h);
      padding: 0 34px;
      background: var(--surface);
      border-bottom: 1px solid var(--line);
      box-shadow: var(--shadow-sm);
      position: sticky;
      top: 0;
      z-index: 40;
    }

    .mobile-menu-btn {
      display: none;
      width: 39px;
      height: 39px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--surface);
      cursor: pointer;
      color: var(--ink);
      font-size: 16px;
    }

    .search {
      position: relative;
      margin-left: 20px;
    }

    .search input {
      width: 230px;
      border: 1px solid var(--line);
      background: var(--surface);
      border-radius: 11px;
      padding: 11px 14px 11px 36px;
      outline: none;
      font-size: 12px;
      box-shadow: var(--shadow);
      color: var(--ink);
    }

    .search input::placeholder {
      color: var(--muted);
    }

    .search-icon {
      position: absolute;
      left: 13px;
      top: 9px;
      color: var(--muted);
    }

    .route-context {
      margin-left: 30px;
      padding-left: 20px;
      border-left: 1px solid var(--line);
      font-size: 12px;
    }

    .route-context span {
      color: var(--muted);
      display: block;
    }

    .route-context strong {
      color: var(--ink);
      font-weight: 700;
      display: block;
    }

    .topbar-right {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-left: auto;
    }

    .year-select {
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--surface);
      padding: 8px 12px;
      color: var(--ink);
      font-size: 12px;
      outline: none;
      cursor: pointer;
    }

    .icon-btn {
      width: 39px;
      height: 39px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--surface);
      cursor: pointer;
      position: relative;
      display: grid;
      place-items: center;
      color: var(--ink);
    }

    .icon-btn .dot {
      width: 7px;
      height: 7px;
      background: var(--error);
      border-radius: 50%;
      position: absolute;
      right: 8px;
      top: 7px;
      border: 1px solid var(--surface);
    }

    .user-wrap {
      position: relative;
    }

    .user-btn {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 4px 8px 4px 4px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--surface);
      cursor: pointer;
      color: var(--ink);
    }

    .avatar {
      width: 38px;
      height: 38px;
      border-radius: 12px;
      background: linear-gradient(135deg, #f2c8ac, #a47de7);
      display: grid;
      place-items: center;
      color: white;
      font-weight: 800;
      font-size: 12px;
    }

    .user-meta {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }

    .user-name {
      font-size: 12px;
      font-weight: 700;
      color: var(--ink);
    }

    .role-badge {
      font-size: 10px;
      color: var(--muted);
      font-weight: 600;
    }

    .chevron {
      font-size: 10px;
      color: var(--muted);
    }

    /* User Menu */
    .menu {
      position: absolute;
      top: calc(100% + 10px);
      right: 0;
      z-index: 45;
      width: 286px;
      max-height: min(75vh, 620px);
      overflow: auto;
      padding: 10px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--shadow-lg);
    }

    .menu-meta {
      padding: 5px 8px;
      color: var(--muted);
      font-size: 11px;
    }

    .menu-section {
      margin: 6px 0;
      padding-top: 8px;
      border-top: 1px solid var(--line);
    }

    .mode-switch {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      padding: 4px 8px 8px;
    }

    .mode-switch button {
      min-height: 34px;
      border: 1px solid var(--line);
      border-radius: 9px;
      background: var(--bg);
      color: var(--ink);
      cursor: pointer;
      font-size: 12px;
      font-weight: 650;
    }

    .mode-switch button.on {
      border-color: var(--primary);
      background: var(--primary);
      color: white;
    }

    .menu-item {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 10px;
      border: 0;
      border-radius: 9px;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
      font-size: 12px;
      text-align: left;
    }

    .menu-item:hover {
      background: var(--primary-soft);
      color: var(--primary);
    }

    .menu-icon {
      font-size: 14px;
    }

    /* Main Content */
    .main-content {
      padding: 26px 34px 38px;
      max-width: 1800px;
      margin: 0 auto;
    }

    /* Command Palette */
    .palette-back {
      position: fixed;
      inset: 0;
      z-index: 60;
      display: grid;
      place-items: start center;
      padding-top: 12vh;
      background: rgba(22, 27, 54, 0.38);
      backdrop-filter: blur(6px);
    }

    .palette {
      width: min(580px, calc(100% - 32px));
      max-height: 70vh;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 18px;
      background: var(--surface);
      box-shadow: var(--shadow-lg);
    }

    .palette-input {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 16px 18px;
      border-bottom: 1px solid var(--line);
    }

    .palette-input input {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: none;
      background: transparent;
      color: var(--ink);
      font-size: 14px;
      box-shadow: none;
    }

    .palette-list {
      max-height: 52vh;
      overflow: auto;
      padding: 7px;
    }

    .palette-item {
      display: flex;
      align-items: center;
      gap: 11px;
      width: 100%;
      min-height: 43px;
      padding: 10px 12px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: var(--ink);
      cursor: pointer;
      font-size: 12px;
      text-align: left;
    }

    .palette-item:hover {
      background: var(--primary-soft);
      color: var(--primary);
    }

    .palette-item small {
      margin-left: auto;
      color: var(--muted);
    }

    .palette-empty {
      padding: 24px;
      color: var(--muted);
      font-size: 12px;
      text-align: center;
    }

    /* Sidebar Backdrop for Mobile */
    .sidebar-backdrop {
      display: none;
      position: fixed;
      inset: 0;
      z-index: 30;
      width: 100%;
      border: 0;
      background: rgba(19, 24, 48, 0.35);
    }

    /* Responsive */
    @media (max-width: 1100px) {
      .main-content {
        padding: 23px;
      }
    }

    @media (max-width: 800px) {
      .layout {
        margin-left: 0 !important;
      }

      .mobile-menu-btn {
        display: grid;
      }

      .search {
        margin-left: auto;
      }

      .search input {
        width: 160px;
      }

      .route-context {
        display: none;
      }

      .main-content {
        padding: 18px;
      }

      .sidebar-backdrop:not([hidden]) {
        display: block;
      }
    }

    @media (max-width: 520px) {
      .topbar {
        padding: 0 14px;
      }

      .search {
        display: none;
      }

      .year-select {
        max-width: 100px;
      }

      .user-meta {
        display: none;
      }

      .user-btn {
        padding: 4px;
      }
    }

    /* Dark Theme */
    html[data-theme='dark'] .menu,
    html[data-theme='dark'] .palette {
      background: var(--surface);
      border-color: var(--line);
      color: var(--ink);
    }

    html[data-theme='dark'] .menu-meta,
    html[data-theme='dark'] .palette-item small {
      color: var(--muted);
    }

    html[data-theme='dark'] .menu-item,
    html[data-theme='dark'] .palette-input input,
    html[data-theme='dark'] .palette-item {
      color: var(--ink);
    }

    html[data-theme='dark'] .menu-item:hover,
    html[data-theme='dark'] .palette-item:hover {
      background: var(--primary-soft);
      color: var(--primary);
    }

    html[data-theme='dark'] .palette-input {
      border-bottom-color: var(--line);
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        scroll-behavior: auto !important;
        transition-duration: .01ms !important;
        animation-duration: .01ms !important;
      }
    }
  `]
})
export class PremiumShellComponent implements OnInit {
  sidebarOpen = signal(false);
  userMenu = signal(false);
  paletteOpen = signal(false);
  sidebarCollapsed = signal(false);
  query = signal('');
  currentRoute = signal('');
  years = signal<{ id: string; name: string }[]>([]);
  themeMode = signal<'light' | 'dark'>('light');

  // Navigation items for command palette
  navItems = [
    { label: 'Overview', icon: '▦', route: '/dashboard', group: 'Workspace' },
    { label: 'Students', icon: '♙', route: '/students', group: 'Admissions & People' },
    { label: 'Teachers & Staff', icon: '♟', route: '/staff', group: 'Admissions & People' },
    { label: 'Admissions', icon: '✚', route: '/admissions', group: 'Admissions & People' },
    { label: 'Attendance', icon: '◷', route: '/attendance', group: 'Academics' },
    { label: 'Academics', icon: '▤', route: '/academics', group: 'Academics' },
    { label: 'Fees & Finance', icon: '₹', route: '/fees', group: 'Finance' },
    { label: 'Examinations', icon: '✎', route: '/examinations', group: 'Academics' },
    { label: 'Transport', icon: '⌖', route: '/transport', group: 'Operations' },
    { label: 'Reports & Analytics', icon: '▥', route: '/analytics', group: 'Reports & Administration' },
    { label: 'Settings', icon: '⚙', route: '/settings', group: 'System' },
    { label: 'Help & Support', icon: 'ⓘ', route: '/help', group: 'System' },
  ];

  filteredNav = signal(this.navItems);

  currentPage = signal('Overview');
  currentGroup = signal('Workspace');

  primaryRole = signal('School Administrator');
  initials = signal('AD');

  constructor(
    public auth: AuthService,
    public ctx: SchoolContextService,
    private api: ApiService,
    private router: Router
  ) {}

  ngOnInit() {
    // Set current route
    this.currentRoute.set(this.router.url.split('?')[0]);
    
    // Subscribe to route changes
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd)
    ).subscribe(event => {
      this.currentRoute.set(event.urlAfterRedirects.split('?')[0]);
      this.updateCurrentPage();
    });

    // Load academic years
    if (this.ctx.schoolId) {
      this.api.getAcademicYears(this.ctx.schoolId).subscribe({
        next: (list) => this.years.set((list ?? []).map((y: any) => ({ 
          id: y.id ?? y.Id, 
          name: y.name ?? y.Name 
        }))),
        error: () => this.years.set([])
      });
    }

    // Initialize user info
    const user = this.auth.user();
    if (user) {
      this.initials.set(`${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || 'U');
      this.primaryRole.set(user.roles?.[0] ?? 'User');
    }

    // Initialize theme
    const savedTheme = localStorage.getItem('educampus-theme') as 'light' | 'dark';
    if (savedTheme) {
      this.themeMode.set(savedTheme);
      document.documentElement.setAttribute('data-theme', savedTheme);
    }
  }

  updateCurrentPage() {
    const route = this.currentRoute();
    const item = this.navItems.find(item => route === item.route || route.startsWith(`${item.route}/`));
    if (item) {
      this.currentPage.set(item.label);
      this.currentGroup.set(item.group);
    }
  }

  onYearChange(id: string) {
    const year = this.years().find(y => y.id === id);
    if (year) {
      this.ctx.setAcademicYear(year.id, year.name);
    }
  }

  onSearch(event: Event) {
    const input = event.target as HTMLInputElement;
    const query = input.value.trim();
    if (query) {
      console.log('Searching for:', query);
      // Implement search functionality
    }
  }

  setThemeMode(mode: 'light' | 'dark') {
    this.themeMode.set(mode);
    document.documentElement.setAttribute('data-theme', mode);
    localStorage.setItem('educampus-theme', mode);
  }

  openPalette() {
    this.paletteOpen.set(true);
    this.query.set('');
    this.filteredNav.set(this.navItems);
  }

  go(route: string) {
    this.paletteOpen.set(false);
    this.userMenu.set(false);
    this.sidebarOpen.set(false);
    this.router.navigateByUrl(route);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.paletteOpen.update(v => !v);
      this.query.set('');
      this.filteredNav.set(this.navItems);
    }
    if (e.key === 'Escape') {
      this.paletteOpen.set(false);
      this.userMenu.set(false);
      this.sidebarOpen.set(false);
    }
  }

  @HostListener('document:click')
  closeMenus() {
    this.userMenu.set(false);
  }
}