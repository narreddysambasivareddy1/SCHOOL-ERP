import { CommonModule } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/auth/auth.service';
import { Roles } from '../../core/auth/roles';
import { SchoolContextService } from '../../core/services/school-context.service';
import { LocaleService } from '../../core/services/locale.service';

interface Stat {
  label: string;
  value: string;
  detail: string;
  icon: string;
  link: string | null;
  tone: string;
}

interface AttendanceBreakdown {
  present: number;
  late: number;
  absent: number;
  leave: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="dsh-dashboard">
      <header class="dsh-welcome">
        <div class="welcome-copy">
          <div class="dsh-eyebrow"><span class="dsh-live-dot"></span> SCHOOL OVERVIEW <span class="eyebrow-separator">/</span> {{ ctx.context()?.academicYearName || 'Academic year' }}</div>
          <h1>Good {{ greeting }}, {{ user()?.firstName || 'there' }}.</h1>
          <p>{{ ctx.context()?.schoolName || 'Your school' }} <span aria-hidden="true">·</span> A clear view of today across your school.</p>
          <span class="date-line"><i class="pi pi-calendar"></i>{{ todayLabel }}</span>
        </div>
        </header>

      <nav class="task-bar" aria-label="Daily tasks">
        @if (canCreateAdmission) { <a routerLink="/admissions"><i class="pi pi-user-plus"></i> New admission</a> }
        <a routerLink="/fees"><i class="pi pi-wallet"></i> Fees</a>
        <a routerLink="/attendance"><i class="pi pi-check-square"></i> Attendance</a>
        @if (canSeeAnnouncements) { <a routerLink="/communications"><i class="pi pi-send"></i> Send notice</a> }
      </nav>

      @if (error()) {
        <div class="error-banner" role="alert"><i class="pi pi-exclamation-circle"></i>{{ error() }}</div>
      }

      <section class="kpi-section" [attr.aria-busy]="loading()">
        <div class="dsh-section-heading">
          <div><span class="kicker">SCHOOL AT A GLANCE</span><h2>Key figures</h2></div>
          <span class="live-caption"><span class="dsh-live-dot"></span> Live school data</span>
        </div>
        <div class="kpi-grid">
          @for (stat of stats(); track stat.label) {
            @if (stat.link) {
              <a class="dsh-kpi-card" [routerLink]="stat.link" [attr.aria-label]="stat.label + ': ' + stat.value">
                <span class="kpi-icon" [class.dsh-teal]="stat.tone === 'teal'" [class.dsh-blue]="stat.tone === 'blue'" [class.gold]="stat.tone === 'gold'" [class.rose]="stat.tone === 'rose'"><i [class]="stat.icon"></i></span>
                <span class="dsh-kpi-label">{{ stat.label }}</span>
                <strong>{{ loading() ? '—' : stat.value }}</strong>
                <small>{{ stat.detail }}</small><i class="pi pi-arrow-up-right kpi-arrow" aria-hidden="true"></i>
              </a>
            } @else {
              <article class="dsh-kpi-card">
                <span class="kpi-icon" [class.dsh-teal]="stat.tone === 'teal'" [class.dsh-blue]="stat.tone === 'blue'" [class.gold]="stat.tone === 'gold'" [class.rose]="stat.tone === 'rose'"><i [class]="stat.icon"></i></span>
                <span class="dsh-kpi-label">{{ stat.label }}</span>
                <strong>{{ loading() ? '—' : stat.value }}</strong>
                <small>{{ stat.detail }}</small>
              </article>
            }
          }
        </div>
      </section>

      <div class="dsh-dashboard-grid">
        <main class="dsh-main-column">
          <div class="insights-grid">
            <section class="dsh-panel attendance-panel">
              <div class="dsh-panel-heading">
                <div><span class="kicker">STUDENT WELLBEING</span><h2>Attendance overview</h2><p>Submitted registers · Last 7 days</p></div>
                <a routerLink="/attendance" class="panel-link">View attendance <i class="pi pi-arrow-up-right"></i></a>
              </div>
              <div class="dsh-attendance-summary">
                <div><span>Today</span><strong>{{ loading() ? '—' : (attendanceMarked() ? attendancePct() + '%' : '—') }}</strong></div>
                @if (registers(); as r) {
                  <span class="dsh-status-pill" [class.dsh-pending]="r.marked < r.total">
                    <i [class]="r.total > 0 && r.marked >= r.total ? 'pi pi-check-circle' : 'pi pi-clock'"></i>
                    {{ r.marked }} of {{ r.total }} registers submitted
                  </span>
                } @else {
                  <span class="dsh-status-pill" [class.dsh-pending]="!attendanceMarked()">
                    <i [class]="attendanceMarked() ? 'pi pi-check-circle' : 'pi pi-clock'"></i>
                    {{ attendanceMarked() ? 'Register submitted' : 'Awaiting register' }}
                  </span>
                }
              </div>
              @if (loading()) {
                <div class="chart-skeleton" aria-label="Loading attendance trend"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
              } @else if (attendanceTrend().length) {
                <div class="attendance-chart" role="img" [attr.aria-label]="'Daily attendance percentage for ' + attendanceTrend().length + ' days'">
                  <div class="chart-y-axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div>
                  <div class="trend-grid" [style.grid-template-columns]="'repeat(' + attendanceTrend().length + ', minmax(0, 1fr))'">
                    @for (point of attendanceTrend(); track point.date; let last = $last) {
                      <div class="dsh-trend-day" [class.dsh-latest]="last">
                        <div class="trend-rail"><i [style.height.%]="point.pct"></i></div>
                        <b>{{ point.pct }}%</b><small>{{ point.date | date:'EEE' }}</small>
                      </div>
                    }
                  </div>
                </div>
              } @else {
                <div class="dsh-empty-state chart-empty"><span class="dsh-empty-icon"><i class="pi pi-chart-line"></i></span><b>No attendance trend yet</b><small>Submitted registers will appear here.</small></div>
              }
              @if (attendanceMarked() && attendanceBreakdownAvailable()) {
                <div class="attendance-breakdown" aria-label="Today's attendance breakdown">
                  <span><i class="dot dsh-teal"></i>Present <b>{{ attendanceBreakdown().present }}</b></span>
                  <span><i class="dot gold"></i>Late <b>{{ attendanceBreakdown().late }}</b></span>
                  <span><i class="dot rose"></i>Absent <b>{{ attendanceBreakdown().absent }}</b></span>
                  <span><i class="dot dsh-blue"></i>Leave <b>{{ attendanceBreakdown().leave }}</b></span>
                </div>
              }
              @if (registers(); as r) {
                @if (r.pending.length) {
                  <div class="pending-registers">
                    <span class="pr-title">Registers still to submit</span>
                    <div class="pr-chips">
                      @for (b of r.pending.slice(0, 8); track b.sectionId) {
                        <a routerLink="/attendance" class="pr-chip">{{ b.className }} · {{ b.sectionName }}</a>
                      }
                      @if (r.pending.length > 8) { <a routerLink="/attendance" class="pr-chip more">+{{ r.pending.length - 8 }} more</a> }
                    </div>
                  </div>
                }
              }
            </section>

            @if (canSeeAnalytics) {
              <section class="dsh-panel distribution-panel">
                <div class="dsh-panel-heading">
                  <div><span class="kicker">ENROLMENT</span><h2>Students by class</h2><p>Active enrolments · {{ ctx.context()?.academicYearName || 'Selected year' }}</p></div>
                  <a routerLink="/students" class="panel-link">Directory <i class="pi pi-arrow-up-right"></i></a>
                </div>
                @if (distributionLoading()) {
                  <div class="skeleton-lines"><span></span><span></span><span></span><span></span></div>
                } @else if (classDistribution().length) {
                  <div class="distribution-total"><strong>{{ distributionTotal() | number }}</strong><span>active enrolments</span></div>
                  <div class="distribution-list">
                    @for (item of classDistribution(); track item.className) {
                      <div class="distribution-row">
                        <span class="class-name" [title]="item.className">{{ item.className }}</span>
                        <div class="distribution-track"><i [style.width.%]="distributionWidth(item.studentCount)"></i></div>
                        <b>{{ item.studentCount | number }}</b>
                      </div>
                    }
                  </div>
                } @else {
                  <div class="dsh-empty-state compact"><span class="dsh-empty-icon"><i class="pi pi-users"></i></span><b>No active class enrolments</b><small>Class totals appear when enrolments are recorded.</small></div>
                }
                @if (distributionError()) { <div class="dsh-inline-error" role="alert">{{ distributionError() }}</div> }
              </section>
            }
          </div>

          <div class="records-grid">
            @if (canCreateAdmission) {
              <section class="dsh-panel">
                <div class="dsh-panel-heading">
                  <div><span class="kicker">PEOPLE & ADMISSIONS</span><h2>Recent registrations</h2><p>Latest applications recorded by admissions.</p></div>
                  <a routerLink="/registrations" class="panel-link">Open admissions <i class="pi pi-arrow-up-right"></i></a>
                </div>
                @if (admissionsLoading()) {
                  <div class="skeleton-lines"><span></span><span></span><span></span></div>
                } @else if (recentAdmissions().length) {
                  <div class="records">
                    @for (row of recentAdmissions(); track row.id) {
                      <article class="record">
                        <span class="person-avatar">{{ admissionInitials(row) }}</span>
                        <span class="record-copy"><b>{{ row.firstName }} {{ row.lastName }}</b><small>{{ row.registrationNumber }} · Guardian: {{ row.guardianName || 'Not provided' }}</small></span>
                        <span class="record-status" [class.confirmed]="row.status === 'Confirmed'" [class.rejected]="row.status === 'Rejected'">{{ row.status || 'Registered' }}</span>
                      </article>
                    }
                  </div>
                } @else {
                  <div class="dsh-empty-state compact"><span class="dsh-empty-icon"><i class="pi pi-id-card"></i></span><b>No recent registrations</b><small>New applications will appear here.</small></div>
                }
                @if (admissionsError()) { <div class="dsh-inline-error" role="alert">{{ admissionsError() }}</div> }
              </section>
            }

            <section class="dsh-panel">
              <div class="dsh-panel-heading">
                <div><span class="kicker">ACADEMIC PLANNING</span><h2>Examinations</h2><p>Created for the selected academic year.</p></div>
                <a routerLink="/examinations" class="panel-link">View exams <i class="pi pi-arrow-up-right"></i></a>
              </div>
              @if (examLoading()) {
                <div class="skeleton-lines"><span></span><span></span><span></span></div>
              } @else if (examinations().length) {
                <div class="records">
                  @for (exam of examinations().slice(0, 4); track exam.id) {
                    <article class="record">
                      <span class="mini-icon gold"><i class="pi pi-file-edit"></i></span>
                      <span class="record-copy"><b>{{ exam.name }}</b><small>{{ exam.term || 'Academic assessment' }}</small></span>
                      <span class="record-status" [class.confirmed]="exam.isPublished" [class.draft]="!exam.isPublished">{{ exam.isPublished ? 'Published' : 'Draft' }}</span>
                    </article>
                  }
                </div>
              } @else {
                <div class="dsh-empty-state compact"><span class="dsh-empty-icon"><i class="pi pi-file-edit"></i></span><b>No examinations created</b><small>Created examinations will appear here.</small></div>
              }
              @if (examError()) { <div class="dsh-inline-error" role="alert">{{ examError() }}</div> }
            </section>

            @if (canSeeAnnouncements) {
              <section class="dsh-panel">
                <div class="dsh-panel-heading">
                  <div><span class="kicker">COMMUNICATION</span><h2>Announcements</h2><p>Latest published school updates.</p></div>
                  <a routerLink="/communications" class="panel-link">View all <i class="pi pi-arrow-up-right"></i></a>
                </div>
                @if (announcementsLoading()) {
                  <div class="skeleton-lines"><span></span><span></span><span></span></div>
                } @else if (announcements().length) {
                  <div class="records">
                    @for (item of announcements().slice(0, 4); track item.id) {
                      <article class="record">
                        <span class="mini-icon"><i class="pi pi-megaphone"></i></span>
                        <span class="record-copy"><b>{{ item.title }}</b><small>{{ item.publishedAt | date:'d MMM yyyy, h:mm a' }} · {{ item.audience }}</small></span>
                      </article>
                    }
                  </div>
                } @else {
                  <div class="dsh-empty-state compact"><span class="dsh-empty-icon"><i class="pi pi-megaphone"></i></span><b>No published announcements</b></div>
                }
                @if (announcementsError()) { <div class="dsh-inline-error" role="alert">{{ announcementsError() }}</div> }
              </section>
            }
          </div>

          @if (canSeeAudit) {
            <section class="dsh-panel audit-panel">
              <div class="dsh-panel-heading"><div><span class="kicker">GOVERNANCE</span><h2>Recent school activity</h2><p>Latest recorded audit events.</p></div><a routerLink="/audit" class="panel-link">Audit log <i class="pi pi-arrow-up-right"></i></a></div>
              @if (activityLoading()) {
                <div class="skeleton-lines"><span></span><span></span><span></span></div>
              } @else if (recentActivity().length) {
                <div class="records">
                  @for (item of recentActivity().slice(0, 5); track item.id) {
                    <article class="record">
                      <span class="mini-icon"><i class="pi pi-history"></i></span>
                      <span class="record-copy"><b>{{ item.action }} · {{ item.entityType }}</b><small>{{ item.actor }} · {{ item.occurredAt | date:'d MMM, h:mm a' }}</small></span>
                    </article>
                  }
                </div>
              } @else {
                <div class="dsh-empty-state compact"><span class="dsh-empty-icon"><i class="pi pi-history"></i></span><b>No recent activity recorded</b></div>
              }
              @if (activityError()) { <div class="dsh-inline-error" role="alert">{{ activityError() }}</div> }
            </section>
          }
        </main>

        <aside class="dsh-side-column">
          

          @if (canCreateAdmission || canSeeAcademicOps || canSeeDiaryCompliance) {
            <section class="dsh-panel">
              <div class="dsh-panel-heading"><div><span class="kicker">FOLLOW-UP QUEUE</span><h2>Needs attention</h2><p>Open items from available workflows.</p></div></div>
              <div class="queue">
                @if (canCreateAdmission) {
                  <a routerLink="/enquiries"><i class="pi pi-inbox"></i><span><b>New enquiries</b><small>{{ enquiryOpen() }} still open</small></span><strong>{{ loading() ? '—' : enquiryNew() }}</strong></a>
                }
                @if (canSeeAcademicOps) {
                  <a routerLink="/substitutions"><i class="pi pi-users"></i><span><b>Periods to cover</b><small>{{ opsLoading() ? 'Loading staff cover' : (ops()?.onLeave ?? 0) + ' on leave · ' + (ops()?.presentStaff ?? 0) + ' present' }}</small></span><strong>{{ opsLoading() ? '—' : (ops()?.openSubstitutions ?? 0) }}</strong></a>
                }
                @if (canSeeDiaryCompliance) {
                  <a routerLink="/diary"><i class="pi pi-book"></i><span><b>Class diary pending</b><small>{{ diaryLoading() ? 'Loading compliance' : diarySubmitted() + ' submitted today' }}</small></span><strong>{{ diaryLoading() ? '—' : diaryPending() }}</strong></a>
                }
              </div>
              @if (opsError()) { <div class="dsh-inline-error" role="alert">{{ opsError() }}</div> }
              @if (diaryError()) { <div class="dsh-inline-error" role="alert">{{ diaryError() }}</div> }
              <div class="role-note"><i class="pi pi-shield"></i> Items shown according to your assigned role.</div>
            </section>
          }

          
        </aside>
      </div>
    </div>
  `,
  styles: [`
    :host {
      --dash-ink: #26363a;
      --dash-muted: #788681;
      --dash-subtle: #929d97;
      --dash-line: #e8e8e1;
      --dash-surface: #fff;
      --dash-soft: #f7f8f6;
      --dash-teal: #4f46e5;
      --dash-gold: #a47b37;
      display: block;
      color: var(--dash-ink);
    }
    .dsh-dashboard { width: 100%; max-width: 1600px; margin: 0 auto; }
    .dsh-welcome {
      display: flex; position: relative; justify-content: space-between; gap: 20px; min-height: 152px;
      overflow: hidden; margin-bottom: 22px; padding: 23px 26px; border: 1px solid var(--dash-line);
      border-radius: 16px; background: linear-gradient(105deg, var(--dash-surface) 0%, var(--dash-surface) 69%, #eff5f0 100%);
      box-shadow: 0 4px 16px rgba(37, 54, 48, .045);
    }
    .dsh-welcome:after { content: ""; position: absolute; right: -56px; bottom: -96px; width: 360px; height: 125px; border-radius: 50%; background: #d7b56e; transform: rotate(-8deg); opacity: .44; }
    .welcome-copy, .welcome-actions { position: relative; z-index: 1; }
    .welcome-copy { min-width: 0; }
    .dsh-eyebrow, .kicker { color: var(--dash-muted); font-size: 10px; font-weight: 800; letter-spacing: .13em; }
    .dsh-eyebrow { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 9px; color: var(--dash-teal); }
    .eyebrow-separator { color: #c5ccc6; }
    .dsh-live-dot { display: inline-block; width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--dash-teal); }
    .dsh-welcome h1 { margin: 0; color: var(--dash-ink); font-size: clamp(26px, 2.4vw, 34px); font-weight: 760; letter-spacing: -.04em; line-height: 1.14; }
    .dsh-welcome p { margin: 7px 0 11px; color: var(--dash-muted); font-size: 13px; }
    .date-line { display: flex; align-items: center; gap: 7px; color: var(--dash-subtle); font-size: 11px; }
    .date-line i { color: var(--dash-teal); }
    .welcome-actions { display: flex; align-items: flex-start; gap: 9px; flex: none; }
    .year-chip, .dsh-primary-action { display: inline-flex; align-items: center; gap: 7px; min-height: 38px; padding: 0 12px; border-radius: 10px; font-size: 11px; font-weight: 700; text-decoration: none; white-space: nowrap; }
    .year-chip { border: 1px solid var(--dash-line); background: var(--dash-surface); color: var(--dash-muted); }
    .dsh-primary-action { background: var(--dash-teal); color: #fff; }
    .dsh-primary-action:hover { background: #4338ca; }
    .error-banner { display: flex; gap: 8px; margin-bottom: 16px; padding: 12px; border: 1px solid #f1d9d3; border-radius: 10px; background: #fff8f5; color: #b42318; font-size: 12px; }
    .kpi-section { margin-bottom: 20px; }
    .dsh-section-heading { display: flex; justify-content: space-between; align-items: end; gap: 12px; margin-bottom: 11px; }
    .dsh-section-heading h2 { margin: 4px 0 0; font-size: 19px; letter-spacing: -.025em; }
    .live-caption { display: flex; align-items: center; gap: 7px; color: var(--dash-muted); font-size: 10px; }
    .live-caption .dsh-live-dot { width: 6px; height: 6px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
    .dsh-kpi-card { display: flex; position: relative; min-width: 0; min-height: 132px; flex-direction: column; align-items: flex-start; padding: 14px 15px; border: 1px solid var(--dash-line); border-radius: 13px; background: var(--dash-surface); box-shadow: 0 3px 12px rgba(35, 55, 47, .04); text-decoration: none; transition: transform 140ms ease, border-color 140ms ease, box-shadow 140ms ease; }
    a.kpi-card:hover { transform: translateY(-1px); border-color: #c7d2fe; box-shadow: 0 8px 20px rgba(35, 55, 47, .08); }
    .kpi-icon, .mini-icon, .dsh-empty-icon, .finance-icon { display: grid; flex: none; place-items: center; border-radius: 10px; }
    .kpi-icon { width: 32px; height: 32px; margin-bottom: 9px; background: #eef0ff; color: var(--dash-teal); }
    .kpi-icon.gold { background: #f8f3e8; color: var(--dash-gold); }
    .kpi-icon.blue { background: #edf3f8; color: #397293; }
    .kpi-icon.rose { background: #fbefec; color: #ad6559; }
    .dsh-kpi-label { color: var(--dash-muted); font-size: 11px; font-weight: 650; }
    .dsh-kpi-card > strong { max-width: 100%; overflow: hidden; margin-top: 3px; color: var(--dash-ink); font-size: clamp(19px, 1.8vw, 24px); font-weight: 800; letter-spacing: -.035em; text-overflow: ellipsis; white-space: nowrap; }
    .dsh-kpi-card > small { margin-top: 5px; color: var(--dash-subtle); font-size: 10px; }
    .kpi-arrow { position: absolute; top: 17px; right: 15px; color: #b4beb8; font-size: 11px; }
    .dsh-dashboard-grid { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(270px, .82fr); gap: 16px; align-items: start; }
    .dsh-main-column, .dsh-side-column { display: grid; min-width: 0; gap: 16px; }
    .insights-grid { display: grid; grid-template-columns: minmax(0, 1.22fr) minmax(260px, .9fr); gap: 14px; align-items: stretch; }
    .records-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: stretch; }
    .dsh-panel { min-width: 0; padding: 18px; border: 1px solid var(--dash-line); border-radius: 14px; background: var(--dash-surface); box-shadow: 0 3px 12px rgba(35, 55, 47, .04); }
    .dsh-panel-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .dsh-panel-heading h2 { margin: 4px 0 0; color: var(--dash-ink); font-size: 16px; font-weight: 750; letter-spacing: -.02em; }
    .dsh-panel-heading p { margin: 5px 0 0; color: var(--dash-muted); font-size: 11px; line-height: 1.45; }
    .panel-link { display: inline-flex; align-items: center; gap: 5px; flex: none; margin-top: 3px; color: var(--dash-teal); font-size: 10px; font-weight: 750; text-decoration: none; }
    .panel-link:hover, .finance-link:hover { text-decoration: underline; }
    .dsh-attendance-summary { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: 15px 0 10px; padding: 11px 13px; border-radius: 11px; background: var(--dash-soft); }
    .dsh-attendance-summary > div { display: grid; grid-template-columns: auto auto; align-items: baseline; gap: 3px 10px; }
    .dsh-attendance-summary > div > span { color: var(--dash-muted); font-size: 10px; }
    .dsh-attendance-summary strong { grid-row: span 2; color: var(--dash-ink); font-size: 26px; font-weight: 800; letter-spacing: -.04em; }
    .dsh-status-pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 9px; border-radius: 20px; background: #eaf5ef; color: #267653; font-size: 10px; font-weight: 750; white-space: nowrap; }
    .dsh-status-pill.pending { background: #fbf3e5; color: #98702f; }
    .attendance-chart { display: grid; grid-template-columns: 31px minmax(0, 1fr); min-height: 156px; gap: 8px; }
    .chart-y-axis { display: flex; justify-content: space-between; flex-direction: column; padding: 0 0 22px; color: var(--dash-subtle); font-size: 9px; text-align: right; }
    .trend-grid { display: grid; align-items: end; gap: 9px; }
    .dsh-trend-day { display: flex; min-width: 0; align-items: center; flex-direction: column; gap: 5px; }
    .trend-rail { display: flex; width: 100%; height: 111px; align-items: flex-end; overflow: hidden; border-radius: 6px 6px 0 0; background: repeating-linear-gradient(to bottom, transparent 0, transparent 26px, rgba(134, 151, 142, .14) 27px, transparent 28px); }
    .trend-rail i { display: block; width: 100%; min-height: 2px; border-radius: 5px 5px 0 0; background: #6366f1; }
    .dsh-trend-day.latest .trend-rail i { background: #bd9851; }
    .dsh-trend-day b { color: var(--dash-ink); font-size: 10px; }
    .dsh-trend-day small { color: var(--dash-muted); font-size: 9px; }
    .attendance-breakdown { display: flex; flex-wrap: wrap; gap: 8px 14px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--dash-line); }
    .attendance-breakdown span { display: inline-flex; align-items: center; gap: 5px; color: var(--dash-muted); font-size: 10px; }
    .attendance-breakdown b { color: var(--dash-ink); font-size: 10px; }
    .dot { width: 7px; height: 7px; border-radius: 50%; }
    .dot.teal { background: #4f46e5; }.dot.gold { background: #bd9851; }.dot.rose { background: #c97568; }.dot.blue { background: #6098b5; }
    .distribution-total { display: flex; align-items: baseline; gap: 7px; margin: 15px 0 10px; }
    .distribution-total strong { color: var(--dash-ink); font-size: 23px; letter-spacing: -.04em; }
    .distribution-total span { color: var(--dash-muted); font-size: 10px; }
    .distribution-list { display: grid; gap: 12px; max-height: 250px; overflow-y: auto; padding: 3px 2px 3px 0; }
    .distribution-row { display: grid; grid-template-columns: minmax(58px, .82fr) minmax(0, 1.6fr) 35px; align-items: center; gap: 9px; }
    .class-name { overflow: hidden; color: var(--dash-muted); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
    .distribution-track { height: 8px; overflow: hidden; border-radius: 20px; background: #edf1ed; }
    .distribution-track i { display: block; height: 100%; min-width: 2px; border-radius: inherit; background: linear-gradient(90deg, #4f46e5, #a855f7); }
    .distribution-row > b { color: var(--dash-ink); font-size: 10px; text-align: right; }
    .records { display: grid; margin-top: 9px; }
    .record { display: flex; min-width: 0; align-items: center; gap: 9px; padding: 10px 0; border-bottom: 1px solid rgba(140, 153, 145, .15); }
    .record:last-child { border-bottom: 0; }
    .person-avatar { display: grid; width: 32px; height: 32px; flex: none; place-items: center; border-radius: 50%; background: #eef0ff; color: var(--dash-teal); font-size: 10px; font-weight: 800; }
    .mini-icon { width: 30px; height: 30px; background: #eef0ff; color: var(--dash-teal); }
    .mini-icon.gold { background: #f8f3e8; color: var(--dash-gold); }
    .record-copy { display: block; min-width: 0; flex: 1; }
    .record-copy b, .record-copy small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .record-copy b { color: var(--dash-ink); font-size: 11px; font-weight: 700; }
    .record-copy small { margin-top: 3px; color: var(--dash-muted); font-size: 10px; }
    .record-status { flex: none; padding: 5px 7px; border-radius: 20px; background: #f1f4f1; color: #687772; font-size: 9px; font-weight: 750; }
    .record-status.confirmed { background: #eaf5ef; color: #267653; }
    .record-status.rejected { background: #fff1ed; color: #b54736; }
    .record-status.draft { background: #fbf3e5; color: #98702f; }
    .finance-panel { background: linear-gradient(150deg, var(--dash-surface), #fbfaf6); }
    .finance-icon { width: 34px; height: 34px; background: #f8f3e8; color: var(--dash-gold); }
    .finance-total { display: block; overflow: hidden; margin: 18px 0 5px; color: var(--dash-ink); font-size: clamp(24px, 2.4vw, 32px); font-weight: 800; letter-spacing: -.045em; text-overflow: ellipsis; }
    .finance-caption { display: flex; align-items: center; gap: 6px; color: var(--dash-muted); font-size: 10px; }
    .finance-caption .dsh-live-dot { width: 6px; height: 6px; }
    .finance-link { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 16px; padding: 10px 11px; border-radius: 9px; background: #eef0ff; color: var(--dash-teal); font-size: 11px; font-weight: 750; text-decoration: none; }
    .finance-note { display: flex; gap: 6px; margin: 10px 0 0; color: var(--dash-subtle); font-size: 9px; line-height: 1.45; }
    .queue { margin-top: 8px; }
    .queue > a { display: flex; align-items: center; gap: 9px; padding: 10px 0; border-bottom: 1px solid rgba(140, 153, 145, .15); color: inherit; text-decoration: none; }
    .queue > a:last-child { border: 0; }
    .queue > a > i { display: grid; width: 30px; height: 30px; flex: none; place-items: center; border-radius: 9px; background: #eef0ff; color: var(--dash-teal); }
    .queue > a > span { display: block; min-width: 0; flex: 1; }
    .queue b, .queue small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .queue b { color: var(--dash-ink); font-size: 11px; }
    .queue small { margin-top: 3px; color: var(--dash-muted); font-size: 10px; }
    .queue > a > strong { color: var(--dash-ink); font-size: 12px; }
    .role-note { display: flex; align-items: center; gap: 6px; margin-top: 8px; padding-top: 10px; border-top: 1px solid rgba(140, 153, 145, .15); color: var(--dash-subtle); font-size: 10px; }
    .availability { display: grid; margin-top: 8px; }
    .availability > div { display: grid; grid-template-columns: 1fr auto; gap: 4px; padding: 9px 0; border-bottom: 1px solid rgba(140, 153, 145, .15); }
    .availability > div:last-child { border: 0; }
    .availability span { color: var(--dash-muted); font-size: 11px; }
    .availability b { color: #267653; font-size: 11px; }
    .availability small { grid-column: 1 / -1; overflow: hidden; color: var(--dash-subtle); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
    .quick-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
    .quick-grid a { display: flex; min-height: 66px; align-items: center; justify-content: center; flex-direction: column; gap: 5px; border: 1px solid var(--dash-line); border-radius: 10px; background: var(--dash-surface); color: var(--dash-ink); font-size: 10px; font-weight: 650; text-decoration: none; transition: border-color 140ms ease, background 140ms ease; }
    .quick-grid a:hover { border-color: #c7d2fe; background: #f7faf8; }
    .quick-grid a i { color: var(--dash-teal); font-size: 15px; }
    .dsh-empty-state { display: flex; min-height: 122px; align-items: center; justify-content: center; flex-direction: column; text-align: center; color: var(--dash-muted); }
    .dsh-empty-icon { width: 34px; height: 34px; background: #f0f5f2; color: #82938c; }
    .dsh-empty-state b { margin-top: 8px; color: var(--dash-ink); font-size: 11px; }
    .dsh-empty-state small { margin-top: 3px; color: var(--dash-muted); font-size: 10px; }
    .dsh-empty-state.compact { min-height: 82px; }
    .chart-empty { min-height: 156px; }
    .chart-skeleton, .skeleton-lines { display: grid; gap: 9px; }
    .chart-skeleton { height: 150px; grid-template-columns: repeat(7, 1fr); align-items: end; padding: 10px 0; }
    .chart-skeleton span { height: 45%; border-radius: 5px 5px 0 0; background: #edf1ed; }
    .chart-skeleton span:nth-child(2n) { height: 70%; }
    .skeleton-lines { margin-top: 14px; }
    .skeleton-lines span { height: 27px; border-radius: 7px; background: #f0f3f0; }
    .dsh-inline-error { margin-top: 8px; color: #b42318; font-size: 11px; }
    a:focus-visible { outline: 3px solid rgba(40, 127, 186, .35); outline-offset: 2px; }
    @media (max-width: 1200px) {
      .dsh-dashboard-grid { grid-template-columns: minmax(0, 1fr); }
      .dsh-side-column { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
      .quick-panel { grid-column: span 2; }
      .kpi-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    }
    @media (max-width: 900px) {
      .kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .insights-grid { grid-template-columns: minmax(0, 1.1fr) minmax(230px, .9fr); }
    }
    @media (max-width: 680px) {
      .dsh-welcome { min-height: 0; padding: 19px; }
      .dsh-welcome:after { right: -190px; opacity: .2; }
      .welcome-actions { display: none; }
      .dsh-welcome h1 { font-size: 27px; }
      .dsh-welcome p { max-width: 34ch; font-size: 12px; }
      .dsh-section-heading { align-items: flex-start; flex-direction: column; }
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .dsh-kpi-card { min-height: 125px; padding: 12px; }
      .dsh-kpi-card > strong { font-size: 20px; }
      .insights-grid, .records-grid, .dsh-side-column { grid-template-columns: minmax(0, 1fr); }
      .quick-panel { grid-column: auto; }
      .dsh-panel { padding: 15px; }
      .dsh-dashboard-grid, .dsh-main-column, .dsh-side-column { gap: 12px; }
      .attendance-breakdown { gap: 8px 12px; }
    }
    @media (max-width: 380px) {
      .dsh-welcome { padding: 16px; }
      .dsh-welcome h1 { font-size: 24px; }
      .kpi-grid { grid-template-columns: minmax(0, 1fr); }
      .dsh-kpi-card { min-height: 112px; }
      .dsh-panel-heading { flex-wrap: wrap; }
      .trend-grid { gap: 5px; }
      .dsh-trend-day small { font-size: 8px; }
    }
    :host-context(html[data-theme="dark"]) {
      --dash-ink: #e4e9e7;
      --dash-muted: #aab6b1;
      --dash-subtle: #8c9a94;
      --dash-line: #303d3b;
      --dash-surface: #1d2928;
      --dash-soft: #24312f;
    }
    :host-context(html[data-theme="dark"]) .dsh-welcome { background: linear-gradient(105deg, var(--dash-surface) 0%, var(--dash-surface) 69%, #263733 100%); }
    :host-context(html[data-theme="dark"]) .year-chip { background: var(--dash-surface); }
    :host-context(html[data-theme="dark"]) .distribution-track { background: #35413e; }
    :host-context(html[data-theme="dark"]) .quick-grid a:hover { background: #263733; }
    :host-context(html[data-theme="dark"]) .finance-panel { background: linear-gradient(150deg, var(--dash-surface), #282a25); }
    :host-context(html[data-theme="dark"]) .finance-link { background: #263b37; }
    :host-context(html[data-theme="dark"]) .dsh-empty-icon { background: #283734; }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; scroll-behavior: auto !important; } }
    .task-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .task-bar a { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 16px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font-size: 13px; font-weight: 700; text-decoration: none; box-shadow: var(--shadow-sm); }
    .task-bar a i { color: var(--primary); }
    .task-bar a:hover { border-color: var(--primary); background: var(--primary-soft); }
    .dsh-welcome, :host-context(html[data-theme="dark"]) .dsh-welcome { min-height: 0; padding: 18px 22px; border: 1px solid var(--line); border-left: 5px solid var(--primary); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow-sm); }
    .dsh-welcome:after { display: none; }
    .dsh-welcome h1 { color: var(--navy); }
    .dsh-welcome p, .dsh-welcome .dsh-eyebrow, .dsh-welcome .date-line, .dsh-welcome .date-line i { color: var(--muted); }
    .dsh-welcome .dsh-live-dot { background: var(--success); }
    .kpi-grid > .dsh-kpi-card { --c: var(--primary); display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto auto; gap: 1px 12px; align-items: center; align-content: center; min-height: 0; padding: 14px 16px; border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; background: var(--surface); color: var(--ink); box-shadow: var(--shadow-sm); }
    .kpi-grid > a.dsh-kpi-card:hover { background: color-mix(in srgb, var(--c) 6%, var(--surface)); }
    .kpi-grid > .dsh-kpi-card:nth-child(1) { --c: #2563eb; }
    .kpi-grid > .dsh-kpi-card:nth-child(2) { --c: #7c3aed; }
    .kpi-grid > .dsh-kpi-card:nth-child(3) { --c: #059669; }
    .kpi-grid > .dsh-kpi-card:nth-child(4) { --c: #d97706; }
    .kpi-grid > .dsh-kpi-card:nth-child(5) { --c: #db2777; }
    .kpi-grid > .dsh-kpi-card .kpi-icon { grid-row: 1 / span 3; width: 42px; height: 42px; margin: 0; border-radius: 12px; background: color-mix(in srgb, var(--c) 14%, transparent); color: var(--c); font-size: 18px; }
    .kpi-grid > .dsh-kpi-card .dsh-kpi-label { color: var(--muted); font-size: 12px; font-weight: 700; }
    .kpi-grid > .dsh-kpi-card > strong { margin: 0; color: var(--navy); font-size: 24px; }
    .kpi-grid > .dsh-kpi-card > small { margin: 0; color: var(--muted); font-size: 11px; }
    .kpi-grid > .dsh-kpi-card .kpi-arrow { position: absolute; top: 12px; right: 12px; color: var(--muted); font-size: 11px; }
    .kicker, .dsh-panel-heading p, .dsh-section-heading, .role-note { display: none; }
    .kpi-grid { grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); }
    .dsh-kpi-card { min-height: 0; }
    .dsh-dashboard-grid { grid-template-columns: minmax(0, 1fr); gap: 20px; }
    .dsh-main-column, .dsh-side-column { gap: 20px; }
    .dsh-side-column { order: -1; grid-template-columns: minmax(0, 1fr); }
    .insights-grid, .records-grid { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; }
    .queue { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); column-gap: 24px; }
    .pending-registers { margin-top: 14px; padding-top: 12px; border-top: 1px dashed var(--line); }
    .pr-title { display: block; margin-bottom: 8px; font-size: 11px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
    .pr-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .pr-chip { padding: 4px 10px; border-radius: 999px; background: #fef3c7; color: #92400e; font-size: 12px; font-weight: 700; text-decoration: none; }
    .pr-chip:hover { background: #fde68a; } .pr-chip.more { background: var(--primary-soft, #e6f4f1); color: var(--primary); }
    .kpi-grid, .kpi-grid { grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)) !important; }
    .kpi-grid > .dsh-kpi-card { position: relative; }
    .kpi-grid > .dsh-kpi-card .dsh-kpi-label { padding-right: 18px; }
    .kpi-grid > .dsh-kpi-card > strong { white-space: normal; overflow: visible; text-overflow: clip; font-size: clamp(18px, 1.6vw, 24px); }
    .kpi-grid > .dsh-kpi-card > small { line-height: 1.3; }
  `]
})

export class DashboardComponent implements OnInit {
  user = this.auth.user;
  greeting = this.getGreeting();
  loading = signal(true);
  opsLoading = signal(true);
  diaryLoading = signal(true);
  error = signal<string | null>(null);
  opsError = signal<string | null>(null);
  diaryError = signal<string | null>(null);
  enquiryNew = signal(0);
  enquiryOpen = signal(0);
  feeTotal = signal(0);
  attendancePct = signal(0);
  attendanceMarked = signal(false);
  registers = signal<{ total: number; marked: number; pending: any[] } | null>(null);
  attendanceTrend = signal<{ date: string; pct: number }[]>([]);
  attendanceBreakdown = signal<AttendanceBreakdown>({ present: 0, late: 0, absent: 0, leave: 0 });
  attendanceBreakdownAvailable = signal(false);
  ops = signal<any>(null);
  diaryPending = signal(0);
  diarySubmitted = signal(0);
  admissionsLoading = signal(true);
  admissionsError = signal<string | null>(null);
  recentAdmissions = signal<any[]>([]);
  examLoading = signal(true);
  examError = signal<string | null>(null);
  examinations = signal<any[]>([]);
  canSeeAnnouncements = false;
  canSeeAudit = false;
  announcementsLoading = signal(true);
  announcementsError = signal<string | null>(null);
  announcements = signal<any[]>([]);
  activityLoading = signal(true);
  activityError = signal<string | null>(null);
  recentActivity = signal<any[]>([]);
  distributionLoading = signal(true);
  distributionError = signal<string | null>(null);
  classDistribution = signal<any[]>([]);
  canSeeAcademicOps = false;
  canSeeDiaryCompliance = false;
  canCreateAdmission = false;
  canSeeStudents = false;
  canSeeStaff = false;
  canSeeTimetable = false;
  canSeeAnalytics = false;
  stats = signal<Stat[]>([
    { label: 'Active students', value: '—', detail: 'Enrolled this academic year', icon: 'pi pi-users', link: null, tone: 'teal' },
    { label: 'Staff strength', value: '—', detail: 'Active employees', icon: 'pi pi-id-card', link: null, tone: 'blue' },
    { label: 'Attendance today', value: '—', detail: 'Present or late', icon: 'pi pi-check-square', link: '/attendance', tone: 'gold' },
    { label: 'Fee collection', value: '—', detail: 'Successful payments this month', icon: 'pi pi-wallet', link: '/fees', tone: 'gold' },
    { label: 'Open enquiries', value: '—', detail: 'New enquiries needing follow-up', icon: 'pi pi-inbox', link: null, tone: 'rose' }
  ]);

  constructor(
    public auth: AuthService,
    public ctx: SchoolContextService,
    private api: ApiService,
    public locale: LocaleService
  ) {
    this.canSeeAcademicOps = auth.hasRole('SchoolAdmin') || auth.hasRole('HRManager');
    this.canSeeDiaryCompliance = auth.hasRole('SchoolAdmin');
    this.canCreateAdmission = auth.hasRole('SchoolAdmin') || auth.hasRole('PlatformSuperAdmin') ||
      auth.hasRole('AdmissionOfficer') || auth.hasRole('FrontOffice');
    this.canSeeStudents = Roles.students.some(role => auth.hasRole(role));
    this.canSeeStaff = auth.hasRole('SchoolAdmin') || auth.hasRole('PlatformSuperAdmin') || auth.hasRole('HRManager');
    this.canSeeTimetable = auth.hasRole('SchoolAdmin') || auth.hasRole('PlatformSuperAdmin') ||
      auth.hasRole('Teacher') || auth.hasRole('AttendanceOfficer') || auth.hasRole('Parent') || auth.hasRole('Student');
    this.canSeeAnalytics = auth.hasRole('SchoolAdmin') || auth.hasRole('PlatformSuperAdmin');
    this.canSeeAnnouncements = auth.hasRole('SchoolAdmin') || auth.hasRole('Teacher');
    this.canSeeAudit = auth.hasRole('SchoolAdmin');
  }

  get todayLabel(): string {
    return new Date().toLocaleDateString(this.ctx.locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  distributionTotal(): number {
    return this.classDistribution().reduce((total, row) => total + (Number(row.studentCount) || 0), 0);
  }

  ngOnInit(): void {
    if (!this.ctx.schoolId || !this.ctx.academicYearId) {
      this.loading.set(false);
      this.opsLoading.set(false);
      this.diaryLoading.set(false);
      this.admissionsLoading.set(false);
      this.examLoading.set(false);
      this.announcementsLoading.set(false);
      this.activityLoading.set(false);
      this.distributionLoading.set(false);
      return;
    }

    // Which class registers are still open today. Roles without attendance access get a 403 and keep the simple pill.
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    this.api.getAttendanceOverview(this.ctx.schoolId, this.ctx.academicYearId, today).subscribe({
      next: rows => {
        const all = rows ?? [];
        this.registers.set({ total: all.length, marked: all.filter((x: any) => x.marked).length, pending: all.filter((x: any) => !x.marked) });
      },
      error: () => this.registers.set(null)
    });

    this.api.getDashboardStats(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
      next: data => {
        this.enquiryNew.set(data.enquiryNew ?? 0);
        this.enquiryOpen.set(data.enquiryOpen ?? 0);
        this.feeTotal.set(data.feeCollectedThisMonth ?? 0);
        this.attendancePct.set(data.attendancePct ?? 0);
        this.attendanceMarked.set(data.attendanceMarked ?? false);
        this.attendanceTrend.set(data.attendanceTrend ?? []);
        this.attendanceBreakdownAvailable.set(data.attendanceBreakdown != null);
        this.attendanceBreakdown.set({
          present: data.attendanceBreakdown?.present ?? 0,
          late: data.attendanceBreakdown?.late ?? 0,
          absent: data.attendanceBreakdown?.absent ?? 0,
          leave: data.attendanceBreakdown?.leave ?? 0
        });
        this.stats.set([
          { label: 'Active students', value: Number(data.studentCount ?? 0).toLocaleString(this.ctx.locale), detail: 'Enrolled this academic year', icon: 'pi pi-users', link: this.canSeeStudents ? '/students' : null, tone: 'teal' },
          { label: 'Staff strength', value: Number(data.staffCount ?? 0).toLocaleString(this.ctx.locale), detail: 'Active employees', icon: 'pi pi-id-card', link: this.canSeeStaff ? '/staff' : null, tone: 'blue' },
          { label: 'Attendance today', value: data.attendanceMarked ? `${data.attendancePct}%` : 'Not marked', detail: data.attendanceMarked ? 'Present or late' : 'Awaiting attendance entry', icon: 'pi pi-check-square', link: '/attendance', tone: 'gold' },
          { label: 'Fee collection', value: this.locale.formatMoney(data.feeCollectedThisMonth ?? 0), detail: 'Successful payments this month', icon: 'pi pi-wallet', link: '/fees', tone: 'gold' },
          { label: 'Open enquiries', value: Number(data.enquiryOpen ?? 0).toLocaleString(this.ctx.locale), detail: `${Number(data.enquiryNew ?? 0).toLocaleString(this.ctx.locale)} new enquiries`, icon: 'pi pi-inbox', link: this.canCreateAdmission ? '/enquiries' : null, tone: 'rose' }
        ]);
        this.loading.set(false);
      },
      error: error => {
        this.error.set(error?.error?.message ?? 'Could not load school dashboard data.');
        this.loading.set(false);
      }
    });

    if (this.canCreateAdmission) {
      this.api.getRegistrations(this.ctx.schoolId).subscribe({
        next: rows => { this.recentAdmissions.set((Array.isArray(rows) ? rows : (rows?.items ?? [])).slice(0, 5)); this.admissionsLoading.set(false); },
        error: () => { this.admissionsError.set('Could not load recent registrations.'); this.admissionsLoading.set(false); }
      });
    } else {
      this.admissionsLoading.set(false);
    }

    if (this.canSeeAnnouncements) {
      this.api.getAnnouncements(this.ctx.schoolId).subscribe({
        next: rows => { this.announcements.set((rows ?? []).slice(0, 5)); this.announcementsLoading.set(false); },
        error: () => { this.announcementsError.set('Could not load school announcements.'); this.announcementsLoading.set(false); }
      });
    } else {
      this.announcementsLoading.set(false);
    }

    if (this.canSeeAudit) {
      this.api.getAuditLog(1, 5).subscribe({
        next: result => { this.recentActivity.set(result?.items ?? []); this.activityLoading.set(false); },
        error: () => { this.activityError.set('Could not load recent activity.'); this.activityLoading.set(false); }
      });
    } else {
      this.activityLoading.set(false);
    }

    this.api.getExaminations(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
      next: exams => { this.examinations.set(exams ?? []); this.examLoading.set(false); },
      error: () => { this.examError.set('Could not load examinations.'); this.examLoading.set(false); }
    });

    if (this.canSeeAnalytics) {
      this.api.getClassDistribution(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
        next: rows => { this.classDistribution.set(rows ?? []); this.distributionLoading.set(false); },
        error: () => { this.distributionError.set('Could not load student distribution.'); this.distributionLoading.set(false); }
      });
    } else {
      this.distributionLoading.set(false);
    }

    if (this.canSeeAcademicOps) {
      this.api.getOpsToday(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
        next: data => { this.ops.set(data); this.opsLoading.set(false); },
        error: () => { this.opsError.set('Could not load today’s staff cover.'); this.opsLoading.set(false); }
      });
    } else {
      this.opsLoading.set(false);
    }

    if (this.canSeeDiaryCompliance) {
      this.api.getDiaryCompliance(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
        next: data => {
          this.diaryPending.set(data.pending ?? 0);
          this.diarySubmitted.set(data.submitted ?? 0);
          this.diaryLoading.set(false);
        },
        error: () => { this.diaryError.set('Could not load diary compliance.'); this.diaryLoading.set(false); }
      });
    } else {
      this.diaryLoading.set(false);
    }
  }

  distributionWidth(count: number): number {
    const maximum = Math.max(1, ...this.classDistribution().map(row => Number(row.studentCount) || 0));
    return Math.max(2, (Number(count) / maximum) * 100);
  }

  admissionInitials(row: any): string {
    const first = (row.firstName || '').trim().charAt(0);
    const last = (row.lastName || '').trim().charAt(0);
    return `${first}${last}`.toUpperCase() || '—';
  }

  private getGreeting(): string {
    const hour = new Date().getHours();
    return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  }

  peakDay(): { date: string; pct: number } | null {
    const rows = this.attendanceTrend();
    if (!rows.length) return null;
    return rows.reduce((best, row) => row.pct > best.pct ? row : best);
  }

  teacherNames(period: any): string {
    const teachers = (period.freeTeachers || []).map((teacher: any) => teacher.name);
    if (teachers.length <= 2) return teachers.join(', ');
    return `${teachers.slice(0, 2).join(', ')} +${teachers.length - 2}`;
  }
}
