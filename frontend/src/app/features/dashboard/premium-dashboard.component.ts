import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/auth/auth.service';
import { Roles } from '../../core/auth/roles';
import { SchoolContextService } from '../../core/services/school-context.service';
import { LocaleService } from '../../core/services/locale.service';

interface Stat {
  label: string;
  value: string;
  sub: string;
  icon: string;
  link: string | null;
  color: 'purple' | 'blue' | 'green' | 'orange';
}

interface Activity {
  icon: string;
  title: string;
  description: string;
  time: string;
  color: 'purple' | 'green' | 'orange' | 'blue';
}

interface Admission {
  name: string;
  code: string;
  grade: string;
  date: string;
  status: 'new' | 'approved' | 'review';
}

@Component({
  selector: 'app-premium-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="premium-dashboard">
      <!-- Topbar -->
      <header class="topbar">
        <div class="breadcrumb">
          <span>Workspace</span>
          <span class="separator">/</span>
          <strong>Overview</strong>
        </div>
        <div class="top-actions">
          <div class="search">
            <span class="search-icon">⌕</span>
            <input placeholder="Search anything..." (keydown.enter)="onSearch($event)">
          </div>
          <button class="icon-btn notifications" title="Notifications">
            <span class="bell">♧</span>
            <span class="dot"></span>
          </button>
          <div class="profile">
            <div class="avatar">AD</div>
            <div>
              <strong>{{ user()?.firstName || 'Alex' }} {{ user()?.lastName || 'Morgan' }}</strong>
              <small>School Administrator</small>
            </div>
          </div>
        </div>
      </header>

      <!-- Main Content -->
      <main class="main-content">
        <!-- Header Section -->
        <section class="heading">
          <div>
            <h1>Good {{ greeting }}, {{ user()?.firstName || 'Alex' }} 👋</h1>
            <p>Here's what's happening across your school today.</p>
          </div>
          <div class="header-actions">
            <button class="date-btn">
              <span class="icon">▦</span>
              {{ todayLabel }}
            </button>
            <button class="primary-btn" (click)="exportReport()">
              <span class="icon">↓</span>
              Export report
            </button>
          </div>
        </section>

        <!-- Stats Section -->
        <section class="stats">
          <article class="card stat" *ngFor="let stat of stats()">
            <div class="stat-top">
              <span class="stat-label">{{ stat.label }}</span>
              <span class="stat-icon" [class]="stat.color">
                <span [innerHTML]="stat.icon"></span>
              </span>
            </div>
            <div class="stat-value">{{ loading() ? '—' : stat.value }}</div>
            <div class="trend">
              ↗ 8.2% <span>vs last term</span>
            </div>
          </article>
        </section>

        <!-- Performance & Attendance -->
        <section class="content-grid">
          <!-- Performance Chart -->
          <article class="card panel">
            <div class="panel-head">
              <div>
                <h2>School performance</h2>
                <p>Student enrolment and fee collection overview</p>
              </div>
              <select class="select" (change)="onPeriodChange($event)">
                <option>Last 7 months</option>
                <option>Last 12 months</option>
                <option>This year</option>
              </select>
            </div>
            <div class="chart-placeholder">
              <div class="chart-mock">
                <div class="chart-line" style="height: 70%"></div>
                <div class="chart-line" style="height: 85%"></div>
                <div class="chart-line" style="height: 65%"></div>
                <div class="chart-line" style="height: 90%"></div>
                <div class="chart-line" style="height: 75%"></div>
                <div class="chart-line" style="height: 95%"></div>
                <div class="chart-line" style="height: 88%"></div>
              </div>
              <div class="chart-labels">
                <span>Jun</span>
                <span>Jul</span>
                <span>Aug</span>
                <span>Sep</span>
                <span>Oct</span>
                <span>Nov</span>
                <span>Dec</span>
              </div>
            </div>
            <div class="legend">
              <span><i class="key purple"></i> Enrolments</span>
              <span><i class="key green"></i> Fee collection</span>
            </div>
          </article>

          <!-- Attendance Ring -->
          <article class="card panel">
            <div class="panel-head">
              <div>
                <h2>Attendance overview</h2>
                <p>Today's student attendance</p>
              </div>
              <button class="select" routerLink="/attendance">View details ↗</button>
            </div>
            <div class="attendance-ring">
              <div class="ring">
                <div class="ring-center">
                  <strong>{{ loading() ? '—' : (attendanceMarked() ? attendancePct() + '%' : '—') }}</strong>
                  <small>Present today</small>
                </div>
              </div>
              <div class="ring-legend">
                <div><i class="key purple"></i>Present <strong>2,698</strong></div>
                <div><i class="key green"></i>Late <strong>91</strong></div>
                <div><i class="key orange"></i>Absent <strong>57</strong></div>
              </div>
            </div>
          </article>
        </section>

        <!-- Quick Actions -->
        <div class="panel-head">
          <div>
            <h2>Quick actions</h2>
            <p>Frequently used school operations</p>
          </div>
        </div>
        <section class="quick-grid">
          <button class="quick" routerLink="/students">
            <span class="qico purple">＋</span>
            <span>
              <strong>Add student</strong>
              <small>Register a learner</small>
            </span>
          </button>
          <button class="quick" routerLink="/attendance">
            <span class="qico green">◷</span>
            <span>
              <strong>Take attendance</strong>
              <small>Mark class presence</small>
            </span>
          </button>
          <button class="quick" routerLink="/fees">
            <span class="qico orange">₹</span>
            <span>
              <strong>Collect fee</strong>
              <small>Record a payment</small>
            </span>
          </button>
          <button class="quick" routerLink="/announcements">
            <span class="qico blue">✉</span>
            <span>
              <strong>Announcement</strong>
              <small>Share an update</small>
            </span>
          </button>
        </section>

        <!-- Recent Admissions & Activity -->
        <section class="bottom-grid">
          <!-- Recent Admissions -->
          <article class="card panel">
            <div class="panel-head">
              <div>
                <h2>Recent admissions</h2>
                <p>Latest student registrations</p>
              </div>
              <button class="select" routerLink="/admissions">View all ↗</button>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Applied on</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let admission of recentAdmissions()">
                    <td>
                      <div class="person">
                        <span class="mini-avatar">{{ getInitials(admission.name) }}</span>
                        <span>
                          <strong>{{ admission.name }}</strong>
                          <small>{{ admission.code }}</small>
                        </span>
                      </div>
                    </td>
                    <td>{{ admission.grade }}</td>
                    <td>{{ admission.date }}</td>
                    <td>
                      <span class="pill" [class]="admission.status">
                        {{ admission.status === 'new' ? 'New' : admission.status === 'approved' ? 'Approved' : 'Review' }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>

          <!-- Recent Activity -->
          <article class="card panel">
            <div class="panel-head">
              <div>
                <h2>Recent activity</h2>
                <p>What's happening in your school</p>
              </div>
              <button class="select" routerLink="/audit">See all ↗</button>
            </div>
            <div class="activity">
              <div class="activity-item" *ngFor="let activity of recentActivities()">
                <span class="activity-icon" [class]="activity.color">
                  <span [innerHTML]="activity.icon"></span>
                </span>
                <div>
                  <p><strong>{{ activity.title }}</strong><br>{{ activity.description }}</p>
                  <small>{{ activity.time }}</small>
                </div>
              </div>
            </div>
          </article>
        </section>

        <!-- Footer -->
        <div class="footer">
          © {{ currentYear }} EduCampus · School Management Platform
        </div>
      </main>
    </div>
  `,
  styles: [`
    .premium-dashboard {
      min-height: 100vh;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--font-ui);
    }

    /* Topbar */
    .topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0 34px;
      height: var(--topbar-h);
      background: var(--surface);
      border-bottom: 1px solid var(--line);
      box-shadow: var(--shadow-sm);
    }

    .breadcrumb {
      font-size: 12px;
      color: var(--muted);
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .breadcrumb .separator {
      opacity: 0.5;
    }

    .breadcrumb strong {
      color: var(--ink);
    }

    .top-actions {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .search {
      position: relative;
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

    .profile {
      display: flex;
      align-items: center;
      gap: 9px;
      padding-left: 4px;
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

    .profile strong {
      display: block;
      font-size: 12px;
      color: var(--ink);
    }

    .profile small {
      font-size: 10px;
      color: var(--muted);
    }

    /* Main Content */
    .main-content {
      padding: 26px 34px 38px;
      max-width: 1800px;
      margin: 0 auto;
    }

    /* Heading */
    .heading {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-bottom: 23px;
      gap: 16px;
    }

    .heading h1 {
      font-size: 27px;
      letter-spacing: -1px;
      margin: 0 0 7px;
      color: var(--ink);
    }

    .heading p {
      margin: 0;
      color: var(--muted);
      font-size: 12px;
    }

    .header-actions {
      display: flex;
      gap: 9px;
    }

    .date-btn, .primary-btn {
      border: 0;
      border-radius: 10px;
      padding: 11px 15px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .date-btn {
      background: var(--surface);
      border: 1px solid var(--line);
      color: var(--ink);
    }

    .primary-btn {
      background: linear-gradient(110deg, var(--primary), var(--violet));
      color: white;
      box-shadow: 0 8px 18px rgba(106, 96, 230, 0.2);
    }

    /* Stats */
    .stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      margin-bottom: 19px;
    }

    .card {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 17px;
      box-shadow: var(--shadow);
    }

    .stat {
      padding: 18px 19px;
      position: relative;
      overflow: hidden;
    }

    .stat-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .stat-label {
      font-size: 11px;
      color: var(--muted);
      font-weight: 650;
    }

    .stat-icon {
      width: 35px;
      height: 35px;
      border-radius: 11px;
      display: grid;
      place-items: center;
      font-size: 16px;
    }

    .stat-icon.purple {
      background: var(--primary-soft);
      color: var(--primary);
    }

    .stat-icon.blue {
      background: var(--info-soft);
      color: var(--info);
    }

    .stat-icon.green {
      background: var(--success-soft);
      color: var(--success);
    }

    .stat-icon.orange {
      background: var(--warning-soft);
      color: var(--warning);
    }

    .stat-value {
      font-size: 27px;
      font-weight: 800;
      letter-spacing: -1px;
      margin: 14px 0 7px;
      color: var(--ink);
    }

    .trend {
      font-size: 10px;
      color: var(--success);
      font-weight: 700;
    }

    .trend span {
      color: var(--muted);
      font-weight: 500;
      margin-left: 4px;
    }

    /* Content Grid */
    .content-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.65fr) minmax(280px, 1fr);
      gap: 18px;
      margin-bottom: 18px;
    }

    .panel {
      padding: 20px;
    }

    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 18px;
    }

    .panel-head h2 {
      font-size: 14px;
      margin: 0;
      letter-spacing: -0.2px;
      color: var(--ink);
    }

    .panel-head p {
      font-size: 10px;
      color: var(--muted);
      margin: 5px 0 0;
    }

    .select {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      padding: 7px 9px;
      color: var(--muted);
      font-size: 10px;
      outline: none;
      cursor: pointer;
    }

    /* Chart Placeholder */
    .chart-placeholder {
      height: 220px;
      position: relative;
    }

    .chart-mock {
      display: flex;
      align-items: flex-end;
      gap: 12px;
      height: 160px;
      padding: 20px 0;
    }

    .chart-line {
      flex: 1;
      background: linear-gradient(to top, var(--primary), var(--violet));
      border-radius: 4px 4px 0 0;
      min-height: 20px;
    }

    .chart-labels {
      display: flex;
      justify-content: space-between;
      padding: 10px 0;
      color: var(--muted);
      font-size: 10px;
    }

    .legend {
      display: flex;
      gap: 17px;
      margin-top: 10px;
    }

    .legend span {
      font-size: 10px;
      color: var(--muted);
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .key {
      width: 7px;
      height: 7px;
      border-radius: 3px;
      display: inline-block;
    }

    .key.purple {
      background: var(--primary);
    }

    .key.green {
      background: var(--success);
    }

    .key.orange {
      background: var(--warning);
    }

    .key.blue {
      background: var(--info);
    }

    /* Attendance Ring */
    .attendance-ring {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 24px;
      padding: 12px 0 17px;
    }

    .ring {
      width: 142px;
      height: 142px;
      border-radius: 50%;
      background: conic-gradient(var(--primary) 0 78%, var(--success) 78% 94%, var(--warning) 94% 100%);
      display: grid;
      place-items: center;
      position: relative;
    }

    .ring:after {
      content: "";
      position: absolute;
      width: 105px;
      height: 105px;
      border-radius: 50%;
      background: var(--surface);
    }

    .ring-center {
      z-index: 1;
      text-align: center;
    }

    .ring-center strong {
      font-size: 25px;
      display: block;
      color: var(--ink);
    }

    .ring-center small {
      font-size: 10px;
      color: var(--muted);
    }

    .ring-legend {
      display: grid;
      gap: 13px;
    }

    .ring-legend div {
      font-size: 11px;
      color: var(--muted);
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .ring-legend strong {
      margin-left: auto;
      color: var(--ink);
      font-size: 12px;
    }

    /* Quick Actions */
    .quick-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }

    .quick {
      padding: 14px;
      display: flex;
      align-items: center;
      gap: 11px;
      cursor: pointer;
      transition: all 0.2s ease;
      border: 1px solid var(--line);
      background: var(--surface);
      border-radius: 14px;
      text-align: left;
      color: var(--ink);
    }

    .quick:hover {
      transform: translateY(-2px);
      box-shadow: var(--shadow);
      border-color: var(--primary-soft);
    }

    .qico {
      width: 36px;
      height: 36px;
      border-radius: 11px;
      display: grid;
      place-items: center;
      font-size: 16px;
    }

    .qico.purple {
      background: var(--primary-soft);
      color: var(--primary);
    }

    .qico.green {
      background: var(--success-soft);
      color: var(--success);
    }

    .qico.orange {
      background: var(--warning-soft);
      color: var(--warning);
    }

    .qico.blue {
      background: var(--info-soft);
      color: var(--info);
    }

    .quick strong {
      display: block;
      font-size: 11px;
    }

    .quick small {
      font-size: 9px;
      color: var(--muted);
    }

    /* Bottom Grid */
    .bottom-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.5fr) minmax(260px, 1fr);
      gap: 18px;
    }

    /* Table */
    .table-wrap {
      overflow: auto;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      white-space: nowrap;
    }

    th {
      text-align: left;
      color: var(--muted);
      font-size: 9px;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      font-weight: 800;
      padding: 10px 9px;
      border-bottom: 1px solid var(--line);
    }

    td {
      padding: 13px 9px;
      border-bottom: 1px solid var(--line);
      font-size: 11px;
      color: var(--ink);
    }

    tbody tr:last-child td {
      border-bottom: 0;
    }

    .person {
      display: flex;
      align-items: center;
      gap: 9px;
    }

    .mini-avatar {
      width: 29px;
      height: 29px;
      border-radius: 9px;
      background: var(--primary-soft);
      color: var(--primary);
      display: grid;
      place-items: center;
      font-weight: 800;
      font-size: 9px;
    }

    .person strong {
      display: block;
      color: var(--ink);
      font-size: 11px;
    }

    .person small {
      display: block;
      color: var(--muted);
      font-size: 9px;
      margin-top: 3px;
    }

    .pill {
      display: inline-block;
      border-radius: 20px;
      padding: 5px 8px;
      font-size: 9px;
      font-weight: 750;
    }

    .pill.new {
      background: var(--primary-soft);
      color: var(--primary);
    }

    .pill.approved {
      background: var(--success-soft);
      color: var(--success);
    }

    .pill.review {
      background: var(--warning-soft);
      color: var(--warning);
    }

    /* Activity */
    .activity {
      display: grid;
      gap: 16px;
    }

    .activity-item {
      display: flex;
      gap: 11px;
      align-items: flex-start;
    }

    .activity-icon {
      width: 31px;
      height: 31px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      font-size: 13px;
      flex-shrink: 0;
    }

    .activity-icon.purple {
      background: var(--primary-soft);
      color: var(--primary);
    }

    .activity-icon.green {
      background: var(--success-soft);
      color: var(--success);
    }

    .activity-icon.orange {
      background: var(--warning-soft);
      color: var(--warning);
    }

    .activity-icon.blue {
      background: var(--info-soft);
      color: var(--info);
    }

    .activity-item p {
      margin: 0;
      font-size: 10px;
      color: var(--muted);
      line-height: 1.5;
    }

    .activity-item strong {
      color: var(--ink);
    }

    .activity-item small {
      display: block;
      color: var(--muted);
      font-size: 9px;
      margin-top: 4px;
    }

    /* Footer */
    .footer {
      font-size: 10px;
      color: var(--muted);
      text-align: center;
      padding: 24px 0 0;
    }

    /* Responsive */
    @media (max-width: 1100px) {
      .stats, .quick-grid {
        grid-template-columns: repeat(2, 1fr);
      }
      .main-content {
        padding: 23px;
      }
    }

    @media (max-width: 800px) {
      .main-content {
        padding: 18px;
      }
      .topbar {
        padding: 0 18px;
      }
      .search input {
        width: 160px;
      }
      .content-grid, .bottom-grid {
        grid-template-columns: 1fr;
      }
      .heading h1 {
        font-size: 23px;
      }
    }

    @media (max-width: 520px) {
      .stats {
        grid-template-columns: 1fr 1fr;
        gap: 9px;
      }
      .stat {
        padding: 13px;
      }
      .stat-value {
        font-size: 22px;
      }
      .search {
        display: none;
      }
      .heading {
        align-items: flex-start;
        flex-direction: column;
      }
      .quick-grid {
        grid-template-columns: 1fr 1fr;
      }
      .attendance-ring {
        gap: 12px;
      }
      .ring {
        width: 120px;
        height: 120px;
      }
      .ring:after {
        width: 88px;
        height: 88px;
      }
      .ring-center strong {
        font-size: 21px;
      }
    }
  `]
})
export class PremiumDashboardComponent implements OnInit {
  user = this.auth.user;
  greeting = this.getGreeting();
  loading = signal(true);
  error = signal<string | null>(null);
  attendancePct = signal(0);
  attendanceMarked = signal(false);
  
  currentYear = new Date().getFullYear();

  stats = signal<Stat[]>([
    { label: 'Total Students', value: '—', sub: 'Enrolled this academic year', icon: '♙', link: '/students', color: 'purple' },
    { label: 'Teaching Staff', value: '—', sub: 'Active employees', icon: '♟', link: '/staff', color: 'blue' },
    { label: 'Attendance Today', value: '—', sub: 'Present or late', icon: '◷', link: '/attendance', color: 'green' },
    { label: 'Fee Collection', value: '—', sub: 'Successful payments', icon: '₹', link: '/fees', color: 'orange' },
  ]);

  recentAdmissions = signal<Admission[]>([
    { name: 'Aarav Sharma', code: 'ADM-2026-084', grade: 'Grade 6', date: '12 Dec 2026', status: 'new' },
    { name: 'Meera Reddy', code: 'ADM-2026-083', grade: 'Grade 3', date: '11 Dec 2026', status: 'approved' },
    { name: 'Vihaan Kumar', code: 'ADM-2026-082', grade: 'Grade 8', date: '11 Dec 2026', status: 'review' },
    { name: 'Sara Iyer', code: 'ADM-2026-081', grade: 'Grade 1', date: '10 Dec 2026', status: 'approved' },
  ]);

  recentActivities = signal<Activity[]>([
    { icon: '♙', title: 'New student registered', description: 'Aarav Sharma joined Grade 6.', time: '12 minutes ago', color: 'purple' },
    { icon: '₹', title: 'Fee payment received', description: '₹24,500 received from R. Meera.', time: '38 minutes ago', color: 'green' },
    { icon: '✎', title: 'Exam schedule published', description: 'Term II timetable is now available.', time: '1 hour ago', color: 'orange' },
    { icon: '✉', title: 'Parent announcement sent', description: 'Winter break circular shared.', time: '2 hours ago', color: 'blue' },
  ]);

  constructor(
    public auth: AuthService,
    public ctx: SchoolContextService,
    private api: ApiService,
    public locale: LocaleService
  ) {}

  ngOnInit() {
    if (!this.ctx.schoolId || !this.ctx.academicYearId) {
      this.loading.set(false);
      return;
    }

    this.api.getDashboardStats(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
      next: data => {
        this.attendancePct.set(data.attendancePct ?? 0);
        this.attendanceMarked.set(data.attendanceMarked ?? false);
        
        this.stats.set([
          { label: 'Total Students', value: Number(data.studentCount ?? 0).toLocaleString(this.ctx.locale), sub: 'Enrolled this academic year', icon: '♙', link: '/students', color: 'purple' },
          { label: 'Teaching Staff', value: Number(data.staffCount ?? 0).toLocaleString(this.ctx.locale), sub: 'Active employees', icon: '♟', link: '/staff', color: 'blue' },
          { label: 'Attendance Today', value: data.attendanceMarked ? `${data.attendancePct}%` : 'Not marked', sub: data.attendanceMarked ? 'Present or late' : 'Awaiting attendance entry', icon: '◷', link: '/attendance', color: 'green' },
          { label: 'Fee Collection', value: this.locale.formatMoney(data.feeCollectedThisMonth ?? 0), sub: 'Successful payments', icon: '₹', link: '/fees', color: 'orange' },
        ]);
        
        this.loading.set(false);
      },
      error: error => {
        this.error.set(error?.error?.message ?? 'API unavailable');
        this.loading.set(false);
      }
    });
  }

  get todayLabel(): string {
    return new Date().toLocaleDateString(this.ctx.locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  private getGreeting(): string {
    const hour = new Date().getHours();
    return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  }

  onSearch(event: Event) {
    const input = event.target as HTMLInputElement;
    const query = input.value.trim();
    if (query) {
      console.log('Searching for:', query);
      // Implement search functionality
    }
  }

  exportReport() {
    const rows = [
      ['Metric', 'Value'],
      ['Total Students', this.stats()[0].value],
      ['Teaching Staff', this.stats()[1].value],
      ['Attendance Today', this.stats()[2].value],
      ['Fee Collection', this.stats()[3].value]
    ];
    
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'educampus-dashboard-summary.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  onPeriodChange(event: Event) {
    const select = event.target as HTMLSelectElement;
    console.log('Period changed to:', select.value);
  }

  getInitials(name: string): string {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  }
}