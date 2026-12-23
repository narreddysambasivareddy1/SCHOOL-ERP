import { Component, OnInit, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/auth/auth.service';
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
      <main class="main-content">
        <!-- Header Section -->
        <section class="heading">
          <div>
            <h1>Good {{ greeting }}, {{ user()?.firstName || 'there' }} 👋</h1>
            <p>{{ ctx.context()?.schoolName || 'Your school' }} · {{ todayLabel }}</p>
            <span class="academic-year">Academic year {{ ctx.context()?.academicYearName || ctx.academicYearId || '—' }}</span>
          </div>
          <div class="header-actions">
            <button class="date-btn" type="button" (click)="loadDashboard()" [disabled]="loading()" title="Refresh dashboard">
              <span class="icon">↻</span>
              Refresh
            </button>
            <button class="primary-btn" (click)="exportReport()">
              <span class="icon">↓</span>
              Export report
            </button>
          </div>
        </section>

        @if (error()) {
          <div class="dashboard-error" role="alert">
            <span>{{ error() }}</span>
            <button type="button" (click)="loadDashboard()">Try again</button>
          </div>
        }

        <!-- Stats Section -->
        <section class="stats">
          <article class="card stat" *ngFor="let stat of stats()" [attr.aria-busy]="loading()">
            <div class="stat-top">
              <span class="stat-label">{{ stat.label }}</span>
              <span class="stat-icon" [class]="stat.color">
                <span [innerHTML]="stat.icon"></span>
              </span>
            </div>
            <div class="stat-value">{{ loading() ? '—' : stat.value }}</div>
            <div class="trend">{{ stat.sub }}</div>
          </article>
        </section>

        <!-- Performance & Attendance -->
        <section class="content-grid">
          <!-- Performance Chart -->
          <article class="card panel">
            <div class="panel-head">
              <div>
                <h2>Attendance trend</h2>
                <p>Daily attendance percentage for the last seven days</p>
              </div>
            </div>
            @if (attendanceTrend().length) {
              <div class="chart-placeholder" role="img" [attr.aria-label]="'Daily attendance trend for ' + attendanceTrend().length + ' days'">
                <div class="chart-y-axis" aria-hidden="true">
                  <span>100%</span>
                  <span>75%</span>
                  <span>50%</span>
                  <span>25%</span>
                  <span>0%</span>
                </div>
                <div class="chart-plot">
                  <div class="chart-grid" aria-hidden="true"></div>
                  <div class="chart-mock">
                    @for (point of attendanceTrend(); track point.date) {
                      <div class="chart-day"
                        [attr.aria-label]="(point.date | date:'EEE, d MMM') + ': ' + point.pct + '%'"
                        [attr.title]="(point.date | date:'EEE, d MMM') + ': ' + point.pct + '%'">
                        <span class="chart-value">{{ point.pct }}%</span>
                        <div class="chart-line" [style.height.%]="point.pct"></div>
                        <span class="chart-label">{{ point.date | date:'EEE' }}</span>
                      </div>
                    }
                  </div>
                </div>
              </div>
            } @else {
              <div class="chart-empty">No attendance trend is available for this period.</div>
            }
            <div class="legend">
              <span><i class="key purple"></i> Daily attendance percentage</span>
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
              <div class="ring" [style.background]="attendanceRingBackground()">
                <div class="ring-center">
                  <strong>{{ loading() ? '—' : (attendanceMarked() ? attendancePct() + '%' : '—') }}</strong>
                  <small>Present today</small>
                </div>
              </div>
              <div class="ring-legend">
                <div><i class="key green"></i><span>Present</span><strong>{{ presentCount() }}</strong></div>
                <div><i class="key orange"></i><span>Late</span><strong>{{ lateCount() }}</strong></div>
                <div><i class="key blue"></i><span>Absent</span><strong>{{ absentCount() }}</strong></div>
                <div><i class="key neutral"></i><span>Not marked</span><strong>{{ notMarkedCount() }}</strong></div>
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
                  <tr *ngIf="recentAdmissions().length === 0">
                    <td colspan="4" class="empty-state">No recent admissions are available.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>

          <!-- Real follow-up queue -->
          <article class="card panel">
            <div class="panel-head">
              <div>
                <h2>Needs attention</h2>
                <p>Admissions enquiries requiring follow-up</p>
              </div>
              <button class="select" routerLink="/enquiries">View enquiries ↗</button>
            </div>
            <div class="attention-grid">
              <a routerLink="/enquiries" class="attention-item">
                <span>New enquiries</span>
                <strong>{{ loading() ? '—' : enquiryNew() }}</strong>
              </a>
              <a routerLink="/enquiries" class="attention-item">
                <span>Open enquiries</span>
                <strong>{{ loading() ? '—' : enquiryOpen() }}</strong>
              </a>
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

    .academic-year {
      display: inline-block;
      margin-top: 7px;
      color: var(--primary);
      font-size: 10px;
      font-weight: 750;
    }

    .dashboard-error {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
      padding: 11px 13px;
      border: 1px solid #f2cfcd;
      border-radius: 10px;
      background: #fff7f6;
      color: #9f3434;
      font-size: 12px;
    }

    .dashboard-error button {
      border: 0;
      background: transparent;
      color: inherit;
      cursor: pointer;
      font-weight: 750;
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
      height: 224px;
      position: relative;
      display: grid;
      grid-template-columns: 38px minmax(0, 1fr);
      gap: 10px;
    }

    .chart-y-axis {
      height: 184px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 2px 0 18px;
      color: var(--muted);
      font-size: 9px;
      text-align: right;
    }

    .chart-plot {
      height: 184px;
      position: relative;
    }

    .chart-grid {
      position: absolute;
      inset: 0 0 18px;
      background: repeating-linear-gradient(
        to bottom,
        transparent 0,
        transparent calc(25% - 1px),
        var(--line) calc(25% - 1px),
        var(--line) 25%
      );
      pointer-events: none;
    }

    .chart-mock {
      display: flex;
      align-items: flex-end;
      gap: 10px;
      height: 184px;
      position: relative;
      z-index: 1;
    }

    .chart-day {
      flex: 1;
      min-width: 0;
      height: 184px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      position: relative;
    }

    .chart-value {
      height: 18px;
      margin-bottom: 3px;
      color: var(--ink);
      font-size: 9px;
      font-weight: 750;
      opacity: 0;
      transition: opacity 0.15s ease;
    }

    .chart-day:hover .chart-value {
      opacity: 1;
    }

    .chart-line {
      width: min(34px, 68%);
      background: linear-gradient(180deg, rgba(127, 111, 226, 0.92), rgba(75, 105, 202, 0.72));
      border-radius: 6px 6px 2px 2px;
      min-height: 4px;
      margin-bottom: 18px;
      box-shadow: 0 8px 18px rgba(106, 96, 230, 0.12);
    }

    .chart-label {
      position: absolute;
      bottom: 0;
      color: var(--muted);
      font-size: 9px;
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

    .key.neutral {
      background: var(--line);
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

    .bottom-grid > * {
      min-width: 0;
    }

    /* Table */
    .table-wrap {
      overflow: auto;
      max-width: 100%;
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
    .attention-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    .attention-item {
      min-height: 82px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 14px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      text-decoration: none;
    }

    .attention-item:hover {
      border-color: var(--primary);
      box-shadow: 0 8px 18px rgba(106, 96, 230, 0.10);
    }

    .attention-item span {
      color: var(--muted);
      font-size: 10px;
      font-weight: 700;
    }

    .attention-item strong {
      font-size: 24px;
      letter-spacing: -0.5px;
      font-variant-numeric: tabular-nums;
    }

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
      .bottom-grid {
        grid-template-columns: minmax(0, 1fr);
      }
      table th:nth-child(2),
      table td:nth-child(2),
      table th:nth-child(3),
      table td:nth-child(3) {
        display: none;
      }
      .attention-grid {
        grid-template-columns: 1fr 1fr;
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
  attendanceTrend = signal<Array<{ date: string; pct: number }>>([]);
  presentCount = signal(0);
  lateCount = signal(0);
  absentCount = signal(0);
  notMarkedCount = signal(0);
  
  currentYear = new Date().getFullYear();

  stats = signal<Stat[]>([
    { label: 'Total Students', value: '—', sub: 'Enrolled this academic year', icon: '♙', link: '/students', color: 'purple' },
    { label: 'Teaching Staff', value: '—', sub: 'Active employees', icon: '♟', link: '/staff', color: 'blue' },
    { label: 'Attendance Today', value: '—', sub: 'Present or late', icon: '◷', link: '/attendance', color: 'green' },
    { label: 'Fee Collection', value: '—', sub: 'Successful payments', icon: '₹', link: '/fees', color: 'orange' },
  ]);

  recentAdmissions = signal<Admission[]>([]);
  recentActivities = signal<Activity[]>([]);
  enquiryNew = signal(0);
  enquiryOpen = signal(0);

  constructor(
    public auth: AuthService,
    public ctx: SchoolContextService,
    private api: ApiService,
    public locale: LocaleService
  ) {
    effect(() => {
      const context = this.ctx.context();
      if (context?.schoolId && context.academicYearId) {
        queueMicrotask(() => this.loadDashboard());
      }
    });
  }

  ngOnInit() {
    // The context effect loads the dashboard and reloads it when the selected year changes.
  }

  loadDashboard() {
    if (!this.ctx.schoolId || !this.ctx.academicYearId) {
      this.loading.set(false);
      this.error.set('School context is unavailable.');
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.api.getDashboardStats(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
      next: data => {
        this.attendancePct.set(data.attendancePct ?? 0);
        this.attendanceMarked.set(data.attendanceMarked ?? false);
        this.presentCount.set(Number(data.presentCount ?? 0));
        this.lateCount.set(Number(data.lateCount ?? 0));
        this.absentCount.set(Number(data.absentCount ?? 0));
        this.notMarkedCount.set(Number(data.notMarkedCount ?? 0));
        this.enquiryNew.set(Number(data.enquiryNew ?? 0));
        this.enquiryOpen.set(Number(data.enquiryOpen ?? 0));
        this.attendanceTrend.set((data.attendanceTrend ?? []).map((point: any) => ({
          date: point.date,
          pct: Number(point.pct ?? 0)
        })));
        
        this.stats.set([
          { label: 'Total Students', value: Number(data.studentCount ?? 0).toLocaleString(this.ctx.locale), sub: 'Enrolled this academic year', icon: '♙', link: '/students', color: 'purple' },
          { label: 'Teaching Staff', value: Number(data.staffCount ?? 0).toLocaleString(this.ctx.locale), sub: 'Active employees', icon: '♟', link: '/staff', color: 'blue' },
          { label: 'Attendance Today', value: data.attendanceMarked ? `${data.attendancePct}%` : 'Not marked', sub: data.attendanceMarked ? 'Present or late' : 'Awaiting attendance entry', icon: '◷', link: '/attendance', color: 'green' },
          { label: 'Fee Collection', value: this.locale.formatMoney(data.feeCollectedThisMonth ?? 0), sub: 'Successful payments', icon: '₹', link: '/fees', color: 'orange' },
        ]);
        
        this.loading.set(false);
        this.loadRecentAdmissions();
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

  loadRecentAdmissions() {
    if (!this.ctx.schoolId) return;
    this.api.getRegistrations(this.ctx.schoolId, {
      academicYearId: this.ctx.academicYearId,
      page: 1,
      pageSize: 5
    }).subscribe({
      next: result => {
        this.recentAdmissions.set((result.items ?? []).slice(0, 5).map((row: any) => ({
          name: `${row.firstName ?? ''} ${row.lastName ?? ''}`.trim() || row.guardianName || 'Registered student',
          code: row.registrationNumber ?? '—',
          grade: row.preferredClassName || row.preferredClassId || '—',
          date: row.createdAt ? new Date(row.createdAt).toLocaleDateString(this.ctx.locale, { day: 'numeric', month: 'short' }) : '—',
          status: row.status === 'Confirmed' ? 'approved' : row.status === 'Rejected' ? 'review' : 'new'
        })));
      },
      error: () => this.recentAdmissions.set([])
    });
  }

  private getGreeting(): string {
    const hour = new Date().getHours();
    return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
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

  attendanceRingBackground(): string {
    if (!this.attendanceMarked() && this.presentCount() + this.lateCount() + this.absentCount() + this.notMarkedCount() === 0) {
      return 'conic-gradient(var(--line) 0 100%)';
    }

    const total = this.presentCount() + this.lateCount() + this.absentCount() + this.notMarkedCount();
    if (total <= 0) return 'conic-gradient(var(--line) 0 100%)';

    const presentEnd = (this.presentCount() / total) * 100;
    const lateEnd = presentEnd + (this.lateCount() / total) * 100;
    const absentEnd = lateEnd + (this.absentCount() / total) * 100;
    return `conic-gradient(var(--success) 0 ${presentEnd}%, var(--warning) ${presentEnd}% ${lateEnd}%, var(--info) ${lateEnd}% ${absentEnd}%, var(--line) ${absentEnd}% 100%)`;
  }

  getInitials(name: string): string {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  }
}