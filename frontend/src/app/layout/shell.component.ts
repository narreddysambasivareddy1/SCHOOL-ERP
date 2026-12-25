import { Component, HostListener, OnInit, computed, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth/auth.service';
import { Roles } from '../core/auth/roles';
import { SchoolContextService } from '../core/services/school-context.service';
import { ApiService } from '../core/services/api.service';
import { EnquiryAlertService } from '../core/services/enquiry-alert.service';
import { ThemeService } from '../core/services/theme.service';
import { filter } from 'rxjs';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  roles?: string[];
  group: string;
}

const ALL_NAV: NavItem[] = [
  { label: 'Dashboard', icon: 'pi pi-th-large', route: '/dashboard', group: 'Workspace', roles: Roles.officeDashboard },
  { label: 'My dashboard', icon: 'pi pi-th-large', route: '/teacher/dashboard', group: 'Workspace', roles: Roles.teach },
  { label: 'My dashboard', icon: 'pi pi-th-large', route: '/student/dashboard', group: 'Workspace', roles: ['Student'] },
  { label: 'Family', icon: 'pi pi-home', route: '/parent/dashboard', group: 'Workspace', roles: ['Parent'] },
  { label: 'Calendar', icon: 'pi pi-calendar', route: '/calendar', group: 'Workspace', roles: Roles.academics },

  { label: 'Enquiry desk', icon: 'pi pi-inbox', route: '/enquiries', group: 'Admissions & People', roles: Roles.admissions },
  { label: 'Registrations', icon: 'pi pi-id-card', route: '/registrations', group: 'Admissions & People', roles: Roles.admissions },
  { label: 'Admissions', icon: 'pi pi-user-plus', route: '/admissions', group: 'Admissions & People', roles: Roles.admissions },
  { label: 'Students', icon: 'pi pi-users', route: '/students', group: 'Admissions & People', roles: Roles.students },
  { label: 'Staff & HR', icon: 'pi pi-id-card', route: '/staff', group: 'Admissions & People', roles: Roles.staff },
  { label: 'Leave', icon: 'pi pi-calendar-plus', route: '/leave', group: 'Admissions & People', roles: Roles.leave },

  { label: 'Classes & allocation', icon: 'pi pi-sitemap', route: '/academics', group: 'Academics', roles: Roles.academics },
  { label: 'Timetable', icon: 'pi pi-table', route: '/timetable', group: 'Academics', roles: Roles.academics },
  { label: 'Substitutions', icon: 'pi pi-users', route: '/substitutions', group: 'Academics', roles: Roles.substitutions },
  { label: 'Lesson plans', icon: 'pi pi-calendar', route: '/lesson-plans', group: 'Academics', roles: Roles.academics },
  { label: 'Class diary', icon: 'pi pi-book', route: '/diary', group: 'Academics', roles: Roles.academics },
  { label: 'Attendance', icon: 'pi pi-check-square', route: '/attendance', group: 'Academics', roles: Roles.academics },
  { label: 'Homework', icon: 'pi pi-book', route: '/homework', group: 'Academics', roles: Roles.academics },
  { label: 'Exams & results', icon: 'pi pi-file', route: '/examinations', group: 'Academics', roles: Roles.academics },

  { label: 'Fees', icon: 'pi pi-wallet', route: '/fees', group: 'Finance', roles: Roles.fees },
  { label: 'Accounting', icon: 'pi pi-book', route: '/accounting', group: 'Finance', roles: Roles.accounting },
  { label: 'Payroll', icon: 'pi pi-briefcase', route: '/payroll', group: 'Finance', roles: Roles.payroll },

  { label: 'Transport', icon: 'pi pi-map', route: '/transport', group: 'Operations', roles: Roles.transport },
  { label: 'Library', icon: 'pi pi-bookmark', route: '/library', group: 'Operations', roles: Roles.library },
  { label: 'Inventory', icon: 'pi pi-box', route: '/inventory', group: 'Operations', roles: Roles.inventory },
  { label: 'Messages', icon: 'pi pi-send', route: '/communications', group: 'Operations', roles: Roles.messages },
  { label: 'Announcements', icon: 'pi pi-megaphone', route: '/announcements', group: 'Operations', roles: Roles.announcements },
  { label: 'Website CMS', icon: 'pi pi-globe', route: '/cms', group: 'Operations', roles: Roles.leadership },

  { label: 'Analytics', icon: 'pi pi-chart-bar', route: '/analytics', group: 'Reports & Administration', roles: Roles.leadership },
  { label: 'Audit', icon: 'pi pi-history', route: '/audit', group: 'Reports & Administration', roles: Roles.schoolControl },
  { label: 'Organization & campuses', icon: 'pi pi-sitemap', route: '/organization', group: 'Reports & Administration', roles: Roles.leadership },
  { label: 'Settings', icon: 'pi pi-cog', route: '/settings', group: 'Reports & Administration', roles: Roles.leadership },
  { label: 'Integrations', icon: 'pi pi-link', route: '/integrations', group: 'Reports & Administration', roles: Roles.schoolControl },
];

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, CommonModule, FormsModule],
  template: `
    <div class="app-shell">
      <button class="sidebar-backdrop" type="button" [hidden]="!sidebarOpen()"
        aria-label="Close navigation" (click)="sidebarOpen.set(false)"></button>
      <div class="layout">
        <aside class="sidebar" id="primary-navigation" [class.open]="sidebarOpen()"
          [class.collapsed]="sidebarCollapsed()">
          <div class="sidebar-brand">
            @if (ctx.context()?.logoUrl) {
              <img [src]="ctx.context()!.logoUrl" alt="" class="logo-img" />
            } @else {
              <span class="logo">E</span>
            }
            <span class="sidebar-brand-copy"><strong [attr.title]="ctx.context()?.schoolName ?? 'EduCampus'">{{ ctx.context()?.schoolName ?? 'EduCampus' }}</strong><small>School management</small></span>
            <button type="button" class="collapse-btn" (click)="toggleSidebar()"
              [attr.aria-expanded]="!sidebarCollapsed()"
              [attr.aria-label]="sidebarCollapsed() ? 'Expand navigation' : 'Collapse navigation'"
              [title]="sidebarCollapsed() ? 'Expand navigation' : 'Collapse navigation'">
              <i [class]="sidebarCollapsed() ? 'pi pi-angle-double-right' : 'pi pi-angle-double-left'"></i>
            </button>
          </div>
          <nav aria-label="Main navigation">
            @for (group of navGroups(); track group.name) {
              <button type="button" class="nav-label" (click)="toggleGroup(group.name)" [attr.aria-expanded]="isOpen(group.name)">
                <span>{{ group.name }}</span><i [class]="isOpen(group.name) ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"></i>
              </button>
              @if (isOpen(group.name) || sidebarCollapsed()) {
              @for (item of group.items; track item.route) {
                <a [routerLink]="item.route" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }"
                  class="nav-item" [attr.title]="sidebarCollapsed() ? item.label : null"
                  [attr.aria-label]="sidebarCollapsed() ? item.label : null" (click)="sidebarOpen.set(false)">
                  <i class="nav-icon" [class]="item.icon" [style.color]="groupColor(item.group)"></i>
                  <span>{{ item.label }}</span>
                </a>
              }
              }
            }
          </nav>
          <div class="sidebar-footer">
            <strong>Your school workspace</strong>
            <p>Keep admissions, attendance, fees and people in one place.</p>
          </div>
        </aside>
      <header class="topbar">
        <button class="icon-btn mobile-menu-btn" (click)="sidebarOpen.set(!sidebarOpen())"
          [attr.aria-expanded]="sidebarOpen()" aria-controls="primary-navigation" aria-label="Toggle navigation">
          <i class="pi pi-bars"></i>
        </button>
        <button class="search-chip" type="button" (click)="openPalette()">
          <i class="pi pi-search"></i>
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
        @if (canOpenAnnouncements()) {
          <a class="notifications-btn" routerLink="/announcements" aria-label="Open school announcements" title="School announcements">
            <i class="pi pi-bell"></i>
          </a>
        }

        <nav class="route-context" aria-label="Breadcrumb">
          <span>{{ currentGroup() }}</span>
          <strong>{{ currentPage() }}</strong>
        </nav>

        <div class="topbar-right">
          @if (years().length) {
            <select class="year-select" [ngModel]="ctx.academicYearId" (ngModelChange)="onYearChange($event)" aria-label="Academic year">
              @for (y of years(); track y.id) {
                <option [value]="y.id">{{ y.name }}</option>
              }
            </select>
          }
          <div class="user-wrap">
            <button class="user-btn" type="button" (click)="$event.stopPropagation(); userMenu.set(!userMenu())" [attr.aria-expanded]="userMenu()">
              <span class="avatar">{{ initials() }}</span>
              <span class="user-meta">
                <span class="user-name">{{ auth.user()?.firstName }} {{ auth.user()?.lastName }}</span>
                <span class="role-badge" [class]="roleBadgeClass()">{{ primaryRole() }}</span>
              </span>
              <i class="pi pi-angle-down"></i>
            </button>
            @if (userMenu()) {
              <div class="menu">
                <div class="menu-meta">{{ auth.user()?.email }}</div>
                <div class="menu-meta">{{ ctx.locale }} · {{ ctx.currency }}</div>
                <div class="theme-block" (click)="$event.stopPropagation()">
                  <div class="menu-meta">Appearance</div>
                  <div class="mode-switch" role="group" aria-label="Appearance">
                    <button type="button" [class.on]="theme.mode() === 'light'" (click)="theme.setMode('light')">Light</button>
                    <button type="button" [class.on]="theme.mode() === 'dark'" (click)="theme.setMode('dark')">Dark</button>
                  </div>
                  <div class="menu-meta">Workspace colour</div>
                  <div class="swatches" role="listbox" aria-label="Workspace colour">
                    @for (preset of theme.presets; track preset.id) {
                      <button type="button" class="swatch" role="option" [class.on]="theme.active() === preset.hex"
                        [style.background]="preset.hex" [attr.aria-label]="preset.name" [attr.title]="preset.name"
                        [attr.aria-selected]="theme.active() === preset.hex" (click)="theme.choose(preset.hex)"></button>
                    }
                  </div>
                  <label class="custom-color">Custom
                    <input type="color" [value]="theme.active()" aria-label="Custom workspace colour"
                      (input)="theme.choose(colorValue($event))" />
                  </label>
                  <button type="button" class="menu-item" (click)="theme.resetToSchool(ctx.context()?.primaryColor)">
                    Use school colour
                  </button>
                </div>
                <button type="button" class="menu-item" (click)="auth.logout()">
                  <i class="pi pi-sign-out"></i> Sign out
                </button>
              </div>
            }
          </div>
        </div>
      </header>

        <main class="main-content">
          <router-outlet />
        </main>
      </div>
    </div>

    @if (paletteOpen()) {
      <div class="palette-back" (click)="paletteOpen.set(false)">
        <div class="palette" (click)="$event.stopPropagation()" role="dialog" aria-label="Jump to">
          <div class="palette-input">
            <i class="pi pi-search"></i>
            <input #cmdInput type="search" placeholder="Jump to a page…" [ngModel]="query()" (ngModelChange)="query.set($event)" />
          </div>
          <div class="palette-list">
            @for (item of filteredNav(); track item.route) {
              <button type="button" class="palette-item" (click)="go(item.route)">
                <i [class]="item.icon"></i>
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
  `,
  styles: [`
    :host { display:block; min-height:100vh; color:var(--edu-ink, var(--ink)); }
    .app-shell { display:flex; min-height:100vh; flex-direction:column; background:transparent; }
    .topbar { position:sticky; top:0; z-index:40; display:flex; flex:none; align-items:center; }
    .layout { display:flex; flex:1; min-height:0; align-items:stretch; }
    .sidebar { position:sticky; top:74px; display:flex; height:calc(100vh - 74px); flex:none; flex-direction:column; overflow-y:auto; }
    .sidebar nav { display:block; padding-bottom:12px; }
    .sidebar-brand { display:flex; align-items:center; gap:10px; flex:none; }
    .sidebar-brand-copy { display:grid; min-width:0; flex:1; gap:3px; }
    .sidebar-brand-copy strong { display:-webkit-box; overflow:hidden; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow-wrap:anywhere; }
    .sidebar-brand-copy small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .sidebar-brand .logo,.sidebar-brand .logo-img { flex:none; object-fit:cover; }
    .collapse-btn { display:grid; flex:none; place-items:center; cursor:pointer; }
    .nav-item { position:relative; display:flex; align-items:center; text-decoration:none; }
    .nav-icon { flex:none; text-align:center; }
    .sidebar-footer { margin-top:auto; }
    .main-content { flex:1; min-width:0; overflow:auto; background:transparent; }
    .main-content > router-outlet + * { display:block; width:100%; margin-inline:auto; }
    .topbar-right,.user-btn,.user-meta { display:flex; align-items:center; }
    .topbar-right { margin-left:auto; }
    .user-wrap { position:relative; }
    .user-meta { flex-direction:column; align-items:flex-start; }
    .menu { position:absolute; top:calc(100% + 10px); right:0; z-index:45; width:286px; max-height:min(75vh,620px); overflow:auto; padding:10px; border:1px solid var(--edu-line,#e5eaf3); border-radius:16px; background:var(--edu-surface,#fff); color:var(--edu-ink,#17233f); box-shadow:var(--edu-shadow-lg,0 24px 64px rgba(25,42,78,.12)); }
    .menu-meta { padding:5px 8px; color:var(--edu-muted,#71809a); font-size:11px; }
    .theme-block { margin:6px 0; padding-top:8px; border-top:1px solid var(--edu-line,#e5eaf3); }
    .mode-switch { display:grid; grid-template-columns:1fr 1fr; gap:6px; padding:4px 8px 8px; }
    .mode-switch button { min-height:34px; border:1px solid var(--edu-line,#e5eaf3); border-radius:9px; background:#f6f7fb; color:var(--edu-ink,#17233f); cursor:pointer; font-size:12px; font-weight:650; }
    .mode-switch button.on { border-color:var(--primary); background:var(--primary); color:#fff; }
    .swatches { display:flex; flex-wrap:wrap; gap:8px; padding:5px 8px 9px; }
    .swatch { width:28px; height:28px; border:2px solid transparent; border-radius:9px; cursor:pointer; }
    .swatch.on { outline:2px solid var(--primary); outline-offset:2px; }
    .custom-color { display:flex; align-items:center; justify-content:space-between; margin:0 8px 5px; color:var(--edu-muted,#71809a); font-size:12px; }
    .custom-color input { width:40px; height:28px; border:0; background:transparent; cursor:pointer; }
    .menu-item { display:flex; align-items:center; gap:8px; width:100%; padding:10px; border:0; border-radius:9px; background:transparent; color:var(--edu-ink,#17233f); cursor:pointer; font-size:12px; text-align:left; }
    .menu-item:hover { background:var(--edu-primary-soft,#efefff); color:var(--primary); }
    .palette-back { position:fixed; inset:0; z-index:60; display:grid; place-items:start center; padding-top:12vh; background:rgba(22,27,54,.38); backdrop-filter:blur(6px); }
    .palette { width:min(580px,calc(100% - 32px)); max-height:70vh; overflow:hidden; border:1px solid var(--edu-line,#e5eaf3); border-radius:18px; background:#fff; box-shadow:var(--edu-shadow-lg,0 24px 64px rgba(25,42,78,.12)); }
    .palette-input { display:flex; align-items:center; gap:10px; padding:16px 18px; border-bottom:1px solid var(--edu-line,#e5eaf3); }
    .palette-input input { flex:1; min-width:0; border:0; outline:none; background:transparent; color:var(--edu-ink,#17233f); font-size:14px; box-shadow:none; }
    .palette-list { max-height:52vh; overflow:auto; padding:7px; }
    .palette-item { display:flex; align-items:center; gap:11px; width:100%; min-height:43px; padding:10px 12px; border:0; border-radius:10px; background:transparent; color:#495670; cursor:pointer; font-size:12px; text-align:left; }
    .palette-item:hover { background:var(--edu-primary-soft,#efefff); color:var(--primary); }
    .palette-item small { margin-left:auto; color:#98a2b5; }
    .palette-empty { padding:24px; color:var(--edu-muted,#71809a); font-size:12px; text-align:center; }
    .sidebar-backdrop { display:none; }
    .mobile-menu-btn { display:none; }
    :host-context(html[data-theme='dark']) .menu,:host-context(html[data-theme='dark']) .palette { background:#182235; border-color:#314056; color:#f4f7fb; }
    :host-context(html[data-theme='dark']) .menu-meta,:host-context(html[data-theme='dark']) .custom-color { color:#c9d4e4; }
    :host-context(html[data-theme='dark']) .menu-item,:host-context(html[data-theme='dark']) .palette-input input,:host-context(html[data-theme='dark']) .palette-item { color:#f7fafc; }
    :host-context(html[data-theme='dark']) .menu-item:hover,:host-context(html[data-theme='dark']) .palette-item:hover { background:#2c3d58; color:#fff; }
    :host-context(html[data-theme='dark']) .palette-input { border-bottom-color:#314056; }
    @media(max-width:900px) { .sidebar { width:250px; } }
    @media(max-width:768px) {
      .topbar { min-height:64px; }
      .mobile-menu-btn { display:grid; }
      .layout { min-height:calc(100vh - 64px); }
      .sidebar { position:fixed; top:64px; bottom:0; left:0; z-index:35; display:none; width:min(292px,calc(100vw - 48px)); height:auto; }
      .sidebar.open { display:flex; }
      .sidebar-backdrop:not([hidden]) { position:fixed; inset:64px 0 0; z-index:30; display:block; width:100%; border:0; background:rgba(19,24,48,.35); }
      .main-content { padding:18px 14px 30px; }
      .user-meta { display:none; }
    }
    @media(prefers-reduced-motion:reduce) { *,*::before,*::after { scroll-behavior:auto!important; transition-duration:.01ms!important; animation-duration:.01ms!important; } }

    /* EdPulse light school workspace — clean, high-contrast navigation */
    .app-shell,.layout,.main-content { background:#f5f7f8!important; }
    .sidebar,.sidebar.open {
      background:#ffffff!important;
      background-image:none!important;
      color:#253449!important;
      border-right:1px solid #e7ecef!important;
      box-shadow:2px 0 14px rgba(20,38,63,.035)!important;
    }
    .sidebar-brand {
      background:#ffffff!important;
      border-bottom:1px solid #edf1f3!important;
    }
    .sidebar-brand-copy strong { color:#172b3d!important; }
    .sidebar-brand-copy small { color:#7d8b98!important; }
    .sidebar nav .nav-label {
      color:#87939e!important;
      font-size:10px!important;
      font-weight:800!important;
      letter-spacing:.12em!important;
    }
    .sidebar nav .nav-item {
      color:#536273!important;
      background:transparent!important;
      border:1px solid transparent!important;
      border-radius:9px!important;
      transition:background .18s ease,color .18s ease,border-color .18s ease!important;
    }
    .sidebar nav .nav-item .nav-icon { color:#8997a5!important; }
    .sidebar nav .nav-item:hover {
      color:#126f68!important;
      background:#f0f8f6!important;
      border-color:#e4f1ed!important;
    }
    .sidebar nav .nav-item:hover .nav-icon { color:#159b87!important; }
    .sidebar nav .nav-item.active {
      color:#116f67!important;
      background:#eaf6f2!important;
      border-color:#d8eee7!important;
      box-shadow:inset 3px 0 #159b87!important;
      font-weight:700!important;
    }
    .sidebar nav .nav-item.active .nav-icon { color:#159b87!important; }
    .sidebar .sidebar-footer {
      background:#f8fbfa!important;
      border:1px solid #e8efec!important;
      color:#536273!important;
      border-radius:12px!important;
    }
    .sidebar .sidebar-footer strong { color:#203449!important; }
    .sidebar .sidebar-footer p { color:#7d8b98!important; }
    .sidebar .collapse-btn {
      background:#ffffff!important;
      border:1px solid #e4eaed!important;
      color:#526273!important;
      box-shadow:0 1px 3px rgba(20,38,63,.05)!important;
    }
    .topbar {
      background:#ffffff!important;
      background-image:none!important;
      border-bottom:1px solid #e7ecef!important;
      box-shadow:0 1px 3px rgba(20,38,63,.035)!important;
      backdrop-filter:none!important;
    }
    @media(max-width:768px) {
      .sidebar,.sidebar.open { background:#ffffff!important;background-image:none!important; }
    }

    /* Premium school workspace shell palette aligned with the approved dashboard references. */
    .topbar{border-bottom:1px solid #e8e5dc;background:#fff}
    .logo{background:#167f72;color:#fff}
    .brand strong,.route-context strong{color:#1d2c35}
    .search-chip{border-color:#e7e8e1;background:#f8faf8;color:#687775;border-radius:12px}
    .search-chip:hover{border-color:#b8d7cf;background:#fff}
    .route-context{border-color:#e8e5dc}
    .year-select,.user-btn{border-color:#e8e5dc;border-radius:12px}
    .avatar{background:#edf6f3;color:#167f72}
    .sidebar{background:#fff;color:#34454a;border-right:1px solid #e9e6df}
    .sidebar-heading{color:#1d2c35}
    .collapse-btn{border-color:#e7e8e1;color:#6b7977}
    .collapse-btn:hover{background:#f1f6f3}
    .nav-label{color:#899391;font-size:10px;font-weight:750;letter-spacing:.12em;text-transform:uppercase}
    .nav-item{color:#63716f;border-radius:10px;font-size:13px}
    .nav-item:hover{background:#f3f7f4;color:#1d5f57}
    .nav-item.active{background:#edf6f3;color:#146f64;box-shadow:inset 3px 0 0 #c5a15b;font-weight:750}
    .nav-item.active .nav-icon{color:#167f72}
    .nav-icon{color:#82908c}
    .sidebar-footer{color:#98a19e}
    .main-content{background:#f7f8f6}
    .menu{border-color:#e9e6df}
    .mode-switch button.on{background:#167f72;border-color:#167f72}
    .swatch.on{border-color:#1d2c35}
    @media(max-width:768px){.sidebar{background:#fff;border-right:1px solid #e9e6df}}
    :host-context(html[data-theme="dark"]) .topbar{background:var(--topbar);border-bottom-color:var(--line)}
    :host-context(html[data-theme="dark"]) .sidebar{background:var(--sidebar);color:var(--sidebar-text);border-right:0}
    :host-context(html[data-theme="dark"]) .sidebar-heading{color:var(--sidebar-text)}
    :host-context(html[data-theme="dark"]) .nav-label{color:var(--sidebar-muted)}
    :host-context(html[data-theme="dark"]) .nav-item{color:var(--sidebar-muted)}
    :host-context(html[data-theme="dark"]) .nav-item:hover{background:rgba(255,255,255,.08);color:#fff}
    :host-context(html[data-theme="dark"]) .nav-item.active{background:rgba(255,255,255,.14);color:#fff;box-shadow:inset 3px 0 0 var(--gold)}
    :host-context(html[data-theme="dark"]) .nav-item.active .nav-icon{color:#fff}
    :host-context(html[data-theme="dark"]) .main-content{background:var(--canvas)}
    /* Colourful sidebar */
    .app-shell .layout .sidebar { background: linear-gradient(180deg, #1e1b4b, #312e81 55%, #4c1d95); color: #fff; border: 0; }
    .app-shell .layout .sidebar .sidebar-heading { color: #fff; }
    .app-shell .layout .sidebar .collapse-btn { color: #fff; border-color: rgba(255,255,255,.25); }
    .app-shell .layout .sidebar .nav-label { display: flex; width: 100%; justify-content: space-between; align-items: center; border: 0; background: transparent; color: #c7d2fe; cursor: pointer; text-align: left; }
    .app-shell .layout .sidebar .nav-item { color: #eef2ff; font-size: 14px; }
    .app-shell .layout .sidebar .nav-item:hover { background: rgba(255,255,255,.12); color: #fff; }
    .app-shell .layout .sidebar .nav-item.active { background: linear-gradient(90deg, #c2410c, #be185d); color: #fff; box-shadow: 0 6px 16px rgba(0,0,0,.25); }
    .app-shell .layout .sidebar .nav-item.active .nav-icon { color: #fff !important; }
    .app-shell .layout .sidebar .sidebar-footer { color: #c7d2fe; }
    @media (min-width: 769px) { .app-shell .layout .sidebar.collapsed .nav-label { display: none; } }
    .app-shell .topbar { border-bottom: 3px solid #4f46e5; }
    .app-shell .logo { background: linear-gradient(135deg, #4f46e5, #9333ea); }
  `]
})
export class ShellComponent implements OnInit {
  sidebarOpen = signal(false);
  userMenu = signal(false);
  paletteOpen = signal(false);
  sidebarCollapsed = signal(false);
  query = signal('');
  currentRoute = signal('');
  years = signal<{ id: string; name: string }[]>([]);

  visibleNav = computed(() => {
    const roles = this.auth.user()?.roles ?? [];
    return ALL_NAV.filter(item => !item.roles || item.roles.some(r => roles.includes(r)));
  });
  canOpenAnnouncements = computed(() => this.visibleNav().some(item => item.route === '/announcements'));

  navGroups = computed(() => {
    const items = this.visibleNav();
    const groups: { name: string; items: NavItem[] }[] = [];
    for (const item of items) {
      const last = groups[groups.length - 1];
      if (!last || last.name !== item.group) groups.push({ name: item.group, items: [item] });
      else last.items.push(item);
    }
    return groups;
  });

  filteredNav = computed(() => {
    const q = this.query().trim().toLowerCase();
    const items = this.visibleNav();
    if (!q) return items;
    return items.filter(i => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q));
  });

  currentNavItem = computed(() =>
    this.visibleNav().find(item => item.route === this.currentRoute()) ??
    this.visibleNav().find(item => this.currentRoute().startsWith(`${item.route}/`))
  );
  currentPage = computed(() => this.currentNavItem()?.label ?? 'Workspace');
  currentGroup = computed(() => this.currentNavItem()?.group ?? 'School ERP');

  primaryRole = computed(() => {
    const roles = this.auth.user()?.roles ?? [];
    if (roles.includes('SchoolAdmin') || roles.includes('PlatformSuperAdmin')) return 'Admin';
    if (roles.includes('Parent')) return 'Parent';
    if (roles.includes('Teacher') || roles.includes('AttendanceOfficer')) return 'Teacher';
    if (roles.includes('Student')) return 'Student';
    if (roles.includes('FrontOffice') || roles.includes('AdmissionOfficer')) return 'Front office';
    return roles[0] ?? 'User';
  });

  roleBadgeClass = computed(() => this.primaryRole().toLowerCase());

  initials = computed(() => {
    const u = this.auth.user();
    return `${u?.firstName?.[0] ?? ''}${u?.lastName?.[0] ?? ''}`.toUpperCase() || 'U';
  });

  constructor(
    public auth: AuthService,
    public ctx: SchoolContextService,
    private api: ApiService,
    private router: Router,
    private enquiryAlerts: EnquiryAlertService,
    public theme: ThemeService
  ) {}

  colorValue(event: Event) {
    return (event.target as HTMLInputElement).value;
  }

  ngOnInit() {
    this.currentRoute.set(this.router.url.split('?')[0]);
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => this.currentRoute.set(event.urlAfterRedirects.split('?')[0]));
    this.enquiryAlerts.start();
    if (!this.ctx.schoolId) return;
    this.api.getAcademicYears(this.ctx.schoolId).subscribe({
      next: (list) => this.years.set((list ?? []).map((y: any) => ({ id: y.id ?? y.Id, name: y.name ?? y.Name }))),
      error: () => this.years.set([])
    });
  }

  onYearChange(id: string) {
    const year = this.years().find(y => y.id === id);
    if (year) this.ctx.setAcademicYear(year.id, year.name);
  }

  groupState = signal<Record<string, boolean>>({});

  isOpen(name: string): boolean {
    return this.groupState()[name] ?? (name === 'Workspace' || name === 'Admissions & People' || name === this.currentGroup());
  }

  toggleGroup(name: string) {
    const open = this.isOpen(name);
    this.groupState.update(state => ({ ...state, [name]: !open }));
  }

  groupColor(name: string): string {
    const colors: Record<string, string> = {
      'Workspace': '#fbbf24', 'Admissions & People': '#22d3ee', 'Academics': '#34d399',
      'Finance': '#fb923c', 'Operations': '#a3e635', 'Reports & Administration': '#c4b5fd'
    };
    return colors[name] ?? '#c7d2fe';
  }

  toggleSidebar() {
    this.sidebarCollapsed.update(value => !value);
  }

  openPalette() {
    this.paletteOpen.set(true);
    this.query.set('');
  }

  go(route: string) {
    this.paletteOpen.set(false);
    this.userMenu.set(false);
    this.router.navigateByUrl(route);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.paletteOpen.update(v => !v);
      this.query.set('');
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
