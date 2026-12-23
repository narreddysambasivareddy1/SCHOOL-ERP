import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  roles?: string[];
  children?: NavItem[];
}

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

      <!-- Navigation -->
      <div class="nav-label" *ngIf="!collapsed">WORKSPACE</div>
      <nav class="nav">
        <ng-container *ngFor="let item of visibleNavItems">
          <a 
            class="nav-item" 
            [routerLink]="item.route"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{exact: true}"
            *ngIf="!collapsed"
          >
            <span class="nav-icon">{{ item.icon }}</span>
            <span>{{ item.label }}</span>
          </a>
          <a 
            class="nav-item collapsed" 
            [routerLink]="item.route"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{exact: true}"
            [title]="item.label"
            *ngIf="collapsed"
          >
            <span class="nav-icon">{{ item.icon }}</span>
          </a>
        </ng-container>
      </nav>

      <!-- System Navigation -->
      <div class="nav-label" *ngIf="!collapsed" style="margin-top: 17px">SYSTEM</div>
      <nav class="nav">
        <ng-container *ngFor="let item of visibleSystemItems">
          <a 
            class="nav-item" 
            [routerLink]="item.route"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{exact: true}"
            *ngIf="!collapsed"
          >
            <span class="nav-icon">{{ item.icon }}</span>
            <span>{{ item.label }}</span>
          </a>
          <a 
            class="nav-item collapsed" 
            [routerLink]="item.route"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{exact: true}"
            [title]="item.label"
            *ngIf="collapsed"
          >
            <span class="nav-icon">{{ item.icon }}</span>
          </a>
        </ng-container>
      </nav>

      <!-- Sidebar Bottom -->
      <div class="sidebar-bottom" *ngIf="!collapsed">
        <strong>✦ Your school workspace</strong>
        <p>Keep your school operations connected and running smoothly.</p>
        <div class="progress">
          <span [style.width.%]="progress"></span>
        </div>
      </div>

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
  `]
})
export class PremiumSidebarComponent {
  @Input() collapsed = false;
  @Output() collapsedChange = new EventEmitter<boolean>();

  progress = 72;

  constructor(private auth: AuthService) {}

  navItems: NavItem[] = [
    { label: 'Overview', icon: '▦', route: '/dashboard', roles: ['SchoolAdmin', 'OrganizationAdmin', 'CampusAdmin', 'PlatformSuperAdmin', 'Accountant', 'HRManager', 'AdmissionOfficer', 'TransportManager', 'FrontOffice'] },
    { label: 'Students', icon: '♙', route: '/students', roles: ['SchoolAdmin', 'OrganizationAdmin', 'CampusAdmin', 'PlatformSuperAdmin', 'AdmissionOfficer', 'FrontOffice', 'Teacher', 'AttendanceOfficer', 'Accountant'] },
    { label: 'Teachers & Staff', icon: '♟', route: '/staff', roles: ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'HRManager'] },
    { label: 'Admissions', icon: '✚', route: '/admissions', roles: ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'AdmissionOfficer', 'FrontOffice'] },
    { label: 'Attendance', icon: '◷', route: '/attendance', roles: ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'Teacher', 'AttendanceOfficer', 'Parent', 'Student'] },
    { label: 'Academics', icon: '▤', route: '/academics', roles: ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'Teacher', 'AttendanceOfficer', 'Parent', 'Student'] },
    { label: 'Fees & Finance', icon: '₹', route: '/fees', roles: ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'Accountant', 'Student', 'Parent'] },
    { label: 'Examinations', icon: '✎', route: '/examinations', roles: ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'Teacher', 'AttendanceOfficer', 'Parent', 'Student'] },
    { label: 'Transport', icon: '⌖', route: '/transport', roles: ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'TransportManager', 'Student', 'Parent'] },
    { label: 'Library', icon: '▤', route: '/library', roles: ['SchoolAdmin', 'OrganizationAdmin', 'CampusAdmin', 'PlatformSuperAdmin', 'Teacher'] },
    { label: 'Inventory', icon: '◫', route: '/inventory', roles: ['SchoolAdmin', 'OrganizationAdmin', 'CampusAdmin', 'PlatformSuperAdmin'] },
    { label: 'Reports & Analytics', icon: '▥', route: '/analytics', roles: ['SchoolAdmin', 'OrganizationAdmin', 'CampusAdmin', 'PlatformSuperAdmin'] },
  ];

  get visibleNavItems(): NavItem[] {
    return this.navItems.filter(item => this.canSee(item));
  }

  systemItems: NavItem[] = [
    { label: 'Settings', icon: '⚙', route: '/settings', roles: ['SchoolAdmin', 'OrganizationAdmin', 'CampusAdmin', 'PlatformSuperAdmin'] },
  ];

  get visibleSystemItems(): NavItem[] {
    return this.systemItems.filter(item => this.canSee(item));
  }

  private canSee(item: NavItem): boolean {
    const roles = this.auth.user()?.roles ?? [];
    return !item.roles?.length || item.roles.some(role => roles.includes(role));
  }

  toggleCollapse() {
    this.collapsed = !this.collapsed;
    this.collapsedChange.emit(this.collapsed);
  }
}