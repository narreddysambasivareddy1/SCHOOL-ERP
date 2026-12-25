import { Component, OnInit, signal } from '@angular/core';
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
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="dashboard">
      <header class="page-intro">
        <div class="intro-copy">
          <div class="eyebrow"><span class="live-dot"></span>{{ ctx.context()?.academicYearName || 'Academic year' }} <span class="eyebrow-separator">/</span> SCHOOL OVERVIEW</div>
          <h1>Good {{ greeting }}, {{ user()?.firstName || 'there' }}.</h1>
          <p class="intro-subtitle">Here’s what’s happening at {{ ctx.context()?.schoolName || 'your school' }} today.</p>
          <div class="intro-date"><i class="pi pi-calendar"></i>{{ todayLabel }}</div>
        </div>
        <div class="intro-actions">
          <div class="school-context">
            <span class="school-icon"><i class="pi pi-building"></i></span>
            <span><strong>{{ ctx.context()?.schoolName || 'Your school' }}</strong><small>School workspace</small></span>
          </div>
          @if (canCreateAdmission) {
            <a routerLink="/admissions" class="primary-action"><i class="pi pi-plus"></i> New admission</a>
          }
        </div>
      </header>

      @if (error()) {
        <div class="error-banner" role="alert"><i class="pi pi-exclamation-circle"></i><span>{{ error() }}</span></div>
      }

      <section class="section-block metrics-section" aria-label="School performance indicators" [attr.aria-busy]="loading()">
        <div class="section-heading">
          <div><span class="section-label">AT A GLANCE</span><h2>School performance</h2></div>
          <span class="live-caption"><span class="live-dot"></span> Live school data</span>
        </div>
        <div class="metric-grid">
          @for (stat of stats(); track stat.label) {
            @if (stat.link) {
              <a class="metric-card" [routerLink]="stat.link">
                <div class="metric-top"><span class="metric-icon" [class.students]="stat.label === 'Active students'" [class.staff]="stat.label === 'Staff strength'" [class.attendance]="stat.label === 'Attendance today'" [class.fees]="stat.label === 'Fees this month'" [class.classes]="stat.label === 'Classes & sections'"><i [class]="stat.icon"></i></span><i class="pi pi-arrow-up-right metric-link"></i></div>
                <span class="metric-label">{{ stat.label }}</span>
                <strong class="metric-value">{{ loading() ? '—' : stat.value }}</strong>
                <span class="metric-sub">{{ stat.sub }}</span>
              </a>
            } @else {
              <article class="metric-card">
                <div class="metric-top"><span class="metric-icon" [class.students]="stat.label === 'Active students'" [class.staff]="stat.label === 'Staff strength'" [class.attendance]="stat.label === 'Attendance today'" [class.fees]="stat.label === 'Fees this month'"><i [class]="stat.icon"></i></span></div>
                <span class="metric-label">{{ stat.label }}</span>
                <strong class="metric-value">{{ loading() ? '—' : stat.value }}</strong>
                <span class="metric-sub">{{ stat.sub }}</span>
              </article>
            }
          }
        </div>
      </section>

      <div class="section-heading work-heading">
        <div><span class="section-label">DAILY OPERATIONS</span><h2>Today at your school</h2></div>
        @if (peakDay(); as peak) {
          <span class="updated-caption">Best attendance · {{ peak.date | date:'EEE, d MMM' }} · {{ peak.pct }}%</span>
        }
      </div>

      <div class="workspace-grid">
        <main class="primary-column">
          <section class="surface-card attendance-card">
            <div class="card-heading">
              <div><span class="section-label">ATTENDANCE OVERVIEW</span><h3>Weekly attendance</h3><p>Attendance recorded across the latest available school days.</p></div>
              <a routerLink="/attendance" class="text-link">View attendance <i class="pi pi-arrow-up-right"></i></a>
            </div>
            <div class="attendance-status">
              <div class="attendance-total"><strong>{{ loading() ? '—' : (attendanceMarked() ? attendancePct() + '%' : '—') }}</strong><span>{{ attendanceMarked() ? 'Attendance recorded today' : 'Today’s register is awaiting submission' }}</span></div>
              <span class="status-pill" [class.pending]="!attendanceMarked()"><i [class]="attendanceMarked() ? 'pi pi-check-circle' : 'pi pi-clock'"></i>{{ attendanceMarked() ? 'Register complete' : 'Awaiting register' }}</span>
            </div>
            @if (loading()) {
              <div class="chart-skeleton" aria-label="Loading attendance trend"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
            } @else if (attendanceTrend().length) {
              <div class="chart-area" role="img" [attr.aria-label]="'Daily attendance trend across ' + attendanceTrend().length + ' available days'">
                <div class="chart-y-axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div>
                <div class="chart-columns" [style.grid-template-columns]="'repeat(' + attendanceTrend().length + ', minmax(0, 1fr))'">
                  @for (point of attendanceTrend(); track point.date; let last = $last) {
                    <div class="chart-day" [class.latest]="last" [attr.aria-label]="(point.date | date:'EEE, d MMM') + ': ' + point.pct + '%'">
                      <div class="bar-track"><span [style.height.%]="point.pct"></span></div>
                      <strong>{{ point.pct }}%</strong><small>{{ point.date | date:'EEE' }}</small><small class="chart-date">{{ point.date | date:'d MMM' }}</small>
                    </div>
                  }
                </div>
              </div>
            } @else {
              <div class="empty-state"><span class="empty-icon"><i class="pi pi-chart-line"></i></span><strong>Attendance trend will appear here</strong><p>Once attendance is submitted, the latest trend will be shown here.</p></div>
            }
            <footer class="card-footer"><span><i class="pi pi-info-circle"></i> Based on submitted attendance sessions</span><a routerLink="/attendance">Open register history <i class="pi pi-arrow-right"></i></a></footer>
          </section>

          @if (canSeeAcademicOps && ops()?.availability?.length) {
            <section class="surface-card staffing-card">
              <div class="card-heading"><div><span class="section-label">STAFF AVAILABILITY</span><h3>Cover and availability</h3><p>Teachers available to cover a period today.</p></div><a routerLink="/substitutions" class="text-link">Manage cover <i class="pi pi-arrow-up-right"></i></a></div>
              <div class="availability-grid">
                @for (period of ops()?.availability || []; track period.periodId) {
                  <article class="availability-item"><span class="period-label">{{ period.period }}</span><strong>{{ period.free }} <small>available</small></strong><span class="teacher-names">{{ teacherNames(period) || 'No teachers available' }}</span></article>
                }
              </div>
            </section>
          }
        </main>

        <aside class="secondary-column">
          <section class="surface-card attention-card">
            <div class="card-heading attention-heading"><div><span class="section-label">FOLLOW-UP QUEUE</span><h3>Needs attention</h3></div><span class="attention-count" [attr.aria-label]="'Action items: ' + ((enquiryNew() + (ops()?.openSubstitutions ?? 0) + diaryPending()) || 0)">{{ (enquiryNew() + (ops()?.openSubstitutions ?? 0) + diaryPending()) || 0 }}</span></div>
            <p class="card-description">Items your team may need to follow up today.</p>
            @if (loading()) {
              <div class="queue-skeleton"><span></span><span></span><span></span></div>
            } @else {
              <div class="queue-list">
                <a routerLink="/enquiries" class="queue-item"><span class="queue-icon enquiries"><i class="pi pi-inbox"></i></span><span class="queue-copy"><strong>New enquiries</strong><small>{{ enquiryOpen() }} still open</small></span><b>{{ enquiryNew() }}</b><i class="pi pi-chevron-right"></i></a>
                <a routerLink="/fees" class="queue-item"><span class="queue-icon finance"><i class="pi pi-wallet"></i></span><span class="queue-copy"><strong>Fees collected</strong><small>Successful payments this month</small></span><b class="money-value">{{ locale.formatMoney(feeTotal()) }}</b><i class="pi pi-chevron-right"></i></a>
                @if (canSeeAcademicOps) {
                  <a routerLink="/substitutions" class="queue-item"><span class="queue-icon staffing"><i class="pi pi-users"></i></span><span class="queue-copy"><strong>Periods to cover</strong><small>{{ ops()?.onLeave ?? '—' }} on leave · {{ ops()?.presentStaff ?? '—' }} present</small></span><b>{{ ops()?.openSubstitutions ?? '—' }}</b><i class="pi pi-chevron-right"></i></a>
                }
                @if (canSeeDiaryCompliance) {
                  <a routerLink="/diary" class="queue-item"><span class="queue-icon diary"><i class="pi pi-book"></i></span><span class="queue-copy"><strong>Class diary pending</strong><small>{{ diaryPending() }} awaiting · {{ diarySubmitted() }} submitted today</small></span><b>{{ diaryPending() }}</b><i class="pi pi-chevron-right"></i></a>
                }
              </div>
            }
            @if (opsError()) { <div class="inline-error" role="alert">{{ opsError() }}</div> }
            @if (diaryError()) { <div class="inline-error" role="alert">{{ diaryError() }}</div> }
            <div class="role-note"><i class="pi pi-shield"></i> Information shown according to your role</div>
          </section>

          <section class="surface-card shortcuts-card">
            <div class="card-heading"><div><span class="section-label">QUICK ACCESS</span><h3>Go to workspace</h3></div></div>
            <div class="quick-links">
              @if (canSeeStudents) { <a routerLink="/students"><span class="quick-icon"><i class="pi pi-users"></i></span><span>Student directory</span><i class="pi pi-arrow-up-right"></i></a> }
              @if (canSeeStaff) { <a routerLink="/staff"><span class="quick-icon"><i class="pi pi-id-card"></i></span><span>Staff & HR</span><i class="pi pi-arrow-up-right"></i></a> }
              <a routerLink="/timetable"><span class="quick-icon"><i class="pi pi-calendar"></i></span><span>Timetable</span><i class="pi pi-arrow-up-right"></i></a>
              @if (canSeeAnalytics) { <a routerLink="/analytics"><span class="quick-icon"><i class="pi pi-chart-bar"></i></span><span>School analytics</span><i class="pi pi-arrow-up-right"></i></a> }
            </div>
          </section>
        </aside>
      </div>

      @if (canCreateAdmission) {
        <section class="surface-card admissions-card">
          <div class="card-heading">
            <div><span class="section-label">ADMISSIONS</span><h3>Recent registrations</h3><p>Latest student applications recorded by the admissions team.</p></div>
            <a routerLink="/registrations" class="text-link">Open admissions <i class="pi pi-arrow-up-right"></i></a>
          </div>
          @if (admissionsLoading()) {
            <div class="queue-skeleton"><span></span><span></span><span></span></div>
          } @else if (recentAdmissions().length) {
            <div class="admission-list">
              @for (row of recentAdmissions(); track row.id) {
                <article class="admission-row">
                  <span class="admission-avatar">{{ admissionInitials(row) }}</span>
                  <span class="overview-copy"><strong>{{ row.firstName }} {{ row.lastName }}</strong><small>{{ row.registrationNumber }} · Guardian: {{ row.guardianName || 'Not provided' }}</small></span>
                  <span class="admission-status" [class.confirmed]="row.status === 'Confirmed'" [class.rejected]="row.status === 'Rejected'">{{ row.status || "Registered" }}</span>
                </article>
              }
            </div>
          } @else {
            <div class="empty-state compact-empty"><span class="empty-icon"><i class="pi pi-user-plus"></i></span><strong>No registrations yet</strong><p>New admissions will appear here when recorded.</p></div>
          }
          @if (admissionsError()) { <div class="inline-error" role="alert">{{ admissionsError() }}</div> }
        </section>
      }

      <div class="overview-grid">
        @if (canSeeAnnouncements) {
          <section class="surface-card overview-card">
            <div class="card-heading"><div><span class="section-label">SCHOOL COMMUNICATION</span><h3>Latest announcements</h3><p>Recently published school updates.</p></div><a routerLink="/communications" class="text-link">Open communications <i class="pi pi-arrow-up-right"></i></a></div>
            @if (announcementsLoading()) { <div class="queue-skeleton"><span></span><span></span></div> }
            @else if (announcements().length) {
              <div class="overview-list">
                @for (item of announcements().slice(0, 4); track item.id) {
                  <article class="overview-list-item"><span class="overview-exam-icon"><i class="pi pi-megaphone"></i></span><span class="overview-copy"><strong>{{ item.title }}</strong><small>{{ item.publishedAt | date:'d MMM yyyy, h:mm a' }} · {{ item.audience }}</small></span></article>
                }
              </div>
            } @else { <div class="empty-state compact-empty"><strong>No announcements published</strong><p>Published school announcements will appear here.</p></div> }
            @if (announcementsError()) { <div class="inline-error" role="alert">{{ announcementsError() }}</div> }
          </section>
        }
        @if (canSeeAudit) {
          <section class="surface-card overview-card">
            <div class="card-heading"><div><span class="section-label">SCHOOL RECORD</span><h3>Recent activity</h3><p>Latest recorded actions in this tenant.</p></div></div>
            @if (activityLoading()) { <div class="queue-skeleton"><span></span><span></span></div> }
            @else if (recentActivity().length) {
              <div class="overview-list">
                @for (item of recentActivity().slice(0, 5); track item.id) {
                  <article class="overview-list-item"><span class="overview-exam-icon"><i class="pi pi-history"></i></span><span class="overview-copy"><strong>{{ item.action }} · {{ item.entityType }}</strong><small>{{ item.actor }} · {{ item.occurredAt | date:'d MMM, h:mm a' }}</small></span></article>
                }
              </div>
            } @else { <div class="empty-state compact-empty"><strong>No recent activity recorded</strong><p>New audited actions will appear here.</p></div> }
            @if (activityError()) { <div class="inline-error" role="alert">{{ activityError() }}</div> }
          </section>
        }
      </div>

      <div class="overview-grid">
        @if (canSeeAnalytics) {
          <section class="surface-card overview-card">
            <div class="card-heading"><div><span class="section-label">STUDENT DISTRIBUTION</span><h3>Students by class</h3><p>Current academic-year enrollments, grouped by class.</p></div><a routerLink="/students" class="text-link">Student directory <i class="pi pi-arrow-up-right"></i></a></div>
            @if (distributionLoading()) { <div class="queue-skeleton"><span></span><span></span><span></span></div> }
            @else if (classDistribution().length) {
              <div class="distribution-list">
                @for (item of classDistribution(); track item.className) {
                  <div class="distribution-row"><span class="distribution-name">{{ item.className }}</span><span class="distribution-track"><span [style.width.%]="distributionWidth(item.studentCount)"></span></span><strong>{{ item.studentCount }}</strong></div>
                }
              </div>
            } @else { <div class="empty-state compact-empty"><strong>No active class enrollments</strong><p>Current-year class distribution will appear after students are enrolled.</p></div> }
            @if (distributionError()) { <div class="inline-error" role="alert">{{ distributionError() }}</div> }
          </section>
        }
        <section class="surface-card overview-card">
          <div class="card-heading">
            <div><span class="section-label">ACADEMIC PLANNING</span><h3>Examinations</h3><p>Latest examinations created for this academic year.</p></div>
            <a routerLink="/examinations" class="text-link">View exams <i class="pi pi-arrow-up-right"></i></a>
          </div>
          @if (examLoading()) {
            <div class="queue-skeleton"><span></span><span></span><span></span></div>
          } @else if (examinations().length) {
            <div class="overview-list">
              @for (exam of examinations().slice(0, 4); track exam.id) {
                <article class="overview-list-item">
                  <span class="overview-exam-icon"><i class="pi pi-file-edit"></i></span>
                  <span class="overview-copy"><strong>{{ exam.name }}</strong><small>{{ exam.term || 'Academic assessment' }}</small></span>
                  <span class="publish-state" [class.unpublished]="!exam.isPublished">{{ exam.isPublished ? 'Published' : 'Draft' }}</span>
                </article>
              }
            </div>
          } @else {
            <div class="empty-state compact-empty"><span class="empty-icon"><i class="pi pi-file-edit"></i></span><strong>No examinations yet</strong><p>Examinations created for this academic year will appear here.</p></div>
          }
          @if (examError()) { <div class="inline-error" role="alert">{{ examError() }}</div> }
        </section>
      </div>
    </div>
  `,
  styles: [`
    :host{display:block;color:#20313a}
    .dashboard{width:100%;max-width:1680px;margin:0 auto;color:#20313a;font-family:Inter,"Segoe UI",sans-serif}
    .page-intro{display:flex;justify-content:space-between;align-items:flex-start;gap:28px;margin:0 0 30px;padding:4px 0 25px;border-bottom:1px solid #e8e8e1}
    .intro-copy{min-width:0}.eyebrow,.section-label{display:block;color:#7b8986;font-size:12px;font-weight:800;letter-spacing:.14em}
    .eyebrow{display:flex;align-items:center;gap:9px;margin:2px 0 13px}.eyebrow-separator{color:#c6ccc6}
    .live-dot{width:7px;height:7px;flex:none;border-radius:50%;background:#188879}
    .intro-copy h1{margin:0;color:#1d3038;font-size:clamp(28px,3vw,38px);font-weight:730;letter-spacing:-.045em;line-height:1.15}
    .intro-subtitle{margin:9px 0 12px;color:#70807f;font-size:15px}.intro-date{display:flex;align-items:center;gap:7px;color:#82908d;font-size:13px}
    .intro-actions{display:flex;align-items:center;gap:12px}.school-context{display:flex;align-items:center;gap:11px;padding:10px 14px;border:1px solid #e9e7df;border-radius:13px;background:#fff;box-shadow:0 4px 15px rgba(32,49,58,.035)}
    .school-icon{display:grid;width:37px;height:37px;place-items:center;border-radius:11px;background:#edf6f3;color:#167f72}
    .school-context strong,.school-context small{display:block}.school-context strong{max-width:190px;overflow:hidden;color:#34464a;font-size:13px;text-overflow:ellipsis;white-space:nowrap}.school-context small{margin-top:3px;color:#8b9692;font-size:12px}
    .primary-action{display:inline-flex;align-items:center;gap:8px;padding:11px 15px;border:1px solid #167f72;border-radius:10px;background:#167f72;color:white;font-size:13px;font-weight:700;text-decoration:none;box-shadow:0 5px 12px rgba(22,127,114,.13);transition:.18s}
    .primary-action:hover{background:#116b61;transform:translateY(-1px)}
    .error-banner{display:flex;align-items:center;gap:9px;margin-bottom:20px;padding:12px 14px;border:1px solid #f1d9d3;border-radius:10px;background:#fff8f5;color:#b42318;font-size:13px}
    .section-block{margin-bottom:32px}.section-heading{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:16px}
    .section-heading h2{margin:5px 0 0;color:#20333a;font-size:23px;font-weight:730;letter-spacing:-.035em}
    .live-caption,.updated-caption{display:flex;align-items:center;gap:7px;color:#778581;font-size:12px}.live-caption .live-dot{width:6px;height:6px}
    .metric-grid{display:grid;width:100%;grid-template-columns:repeat(5,minmax(0,1fr));gap:15px}
    .metric-card{display:flex;min-width:0;min-height:166px;flex-direction:column;align-items:flex-start;padding:20px;border:1px solid #e9e7df;border-radius:15px;background:#fff;box-shadow:0 4px 16px rgba(32,49,58,.035);text-decoration:none;transition:border-color .18s,box-shadow .18s,transform .18s}
    a.metric-card:hover{border-color:#b8d8cf;box-shadow:0 11px 25px rgba(32,49,58,.075);transform:translateY(-2px)}
    .metric-top{display:flex;width:100%;align-items:center;justify-content:space-between;margin-bottom:18px}
    .metric-icon{display:grid;width:40px;height:40px;place-items:center;border-radius:12px;background:#edf6f3;color:#167f72;font-size:16px}
    .metric-icon.students,.metric-icon.attendance{background:#edf6f3;color:#167f72}.metric-icon.staff,.metric-icon.fees{background:#f8f3e8;color:#a47b37}.metric-icon.classes{background:#eff2f1;color:#647a78}
    .metric-link{color:#b2bdb8;font-size:13px}.metric-label{color:#71807d;font-size:13px;font-weight:650}
    .metric-value{display:block;margin-top:6px;color:#1d3038;font-size:29px;font-weight:760;letter-spacing:-.045em;line-height:1.15}
    .metric-sub{display:block;margin-top:7px;color:#929d98;font-size:12px;line-height:1.35}
    .work-heading{margin:0 0 16px}.workspace-grid{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(300px,.9fr);gap:18px;align-items:start}
    .primary-column,.secondary-column{display:grid;min-width:0;gap:18px}.secondary-column{grid-template-columns:1fr}
    .surface-card{min-width:0;padding:23px;border:1px solid #e9e7df;border-radius:16px;background:#fff;box-shadow:0 4px 16px rgba(32,49,58,.035)}
    .card-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:14px}.card-heading h3{margin:5px 0 0;color:#20333a;font-size:19px;font-weight:730;letter-spacing:-.025em}
    .card-heading p,.card-description{margin:6px 0 0;color:#7a8985;font-size:13px;line-height:1.5}
    .text-link{display:inline-flex;align-items:center;gap:6px;flex:none;margin-top:5px;color:#167f72;font-size:12px;font-weight:700;text-decoration:none}.text-link:hover{color:#105f57}
    .attendance-status{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:18px 0 15px;padding:14px 16px;border:1px solid #e7ece8;border-radius:12px;background:#f7faf8}
    .attendance-total strong,.attendance-total span{display:block}.attendance-total strong{color:#1d3038;font-size:29px;font-weight:760;letter-spacing:-.04em}.attendance-total span{margin-top:3px;color:#75837f;font-size:12px}
    .status-pill{display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border-radius:20px;background:#eaf5ef;color:#267653;font-size:11px;font-weight:700;white-space:nowrap}.status-pill.pending{background:#fbf3e5;color:#98702f}
    .chart-area{display:grid;grid-template-columns:34px minmax(0,1fr);gap:9px;min-height:190px;margin-top:12px}
    .chart-y-axis{display:flex;flex-direction:column;justify-content:space-between;padding:0 0 36px;color:#9aa49f;font-size:11px;text-align:right}
    .chart-columns{display:grid;min-width:0;align-items:end;gap:12px}
    .chart-day{display:flex;min-width:0;flex-direction:column;align-items:center;gap:6px}
    .bar-track{display:flex;width:100%;height:130px;align-items:flex-end;overflow:hidden;border-radius:8px 8px 0 0;background:repeating-linear-gradient(to bottom,#fff 0,#fff 31px,#edf1ed 32px,#fff 33px)}
    .bar-track span{display:block;width:100%;min-height:2px;border-radius:7px 7px 0 0;background:linear-gradient(180deg,#55ad9e,#167f72);transition:height .3s}
    .chart-day.latest .bar-track span{background:linear-gradient(180deg,#d1b477,#a47b37)}
    .chart-day strong{color:#40534f;font-size:12px}.chart-day small{color:#7e8b86;font-size:11px}.chart-day .chart-date{color:#a1aaa5;font-size:10px}
    .card-footer{display:flex;justify-content:space-between;gap:12px;margin-top:16px;padding-top:13px;border-top:1px solid #eceee9;color:#87938e;font-size:11px}
    .card-footer a{color:#167f72;font-weight:700;text-decoration:none}
    .empty-state{display:flex;min-height:150px;align-items:center;justify-content:center;flex-direction:column;text-align:center}
    .empty-state strong{margin-top:10px;color:#40504c;font-size:13px}.empty-state p{max-width:280px;margin:5px 0 0;color:#84918c;font-size:12px;line-height:1.5}
    .empty-icon{display:grid;width:38px;height:38px;place-items:center;border-radius:11px;background:#f0f5f2;color:#718780}
    .chart-skeleton{display:grid;height:170px;grid-template-columns:repeat(7,1fr);align-items:end;gap:10px;padding:10px 0}.chart-skeleton span{height:45%;border-radius:5px 5px 0 0;background:#edf1ed}.chart-skeleton span:nth-child(2n){height:70%}
    .availability-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:17px}
    .availability-item{min-width:0;padding:14px;border:1px solid #e9e7df;border-radius:12px;background:#fff}.period-label,.teacher-names{display:block;color:#7e8b86;font-size:11px}
    .availability-item strong{display:block;margin:8px 0;color:#20333a;font-size:20px}.availability-item strong small{color:#82908b;font-size:11px;font-weight:500}
    .teacher-names{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .attention-heading{align-items:center}.attention-count{display:grid;min-width:29px;height:29px;place-items:center;padding:0 7px;border-radius:9px;background:#fbf3e5;color:#98702f;font-size:13px;font-weight:750}
    .queue-list{margin-top:13px}.queue-item{display:flex;min-width:0;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #eceee9;color:inherit;text-decoration:none}.queue-item:last-child{border-bottom:0}
    .queue-icon{display:grid;width:34px;height:34px;flex:none;place-items:center;border-radius:10px;background:#edf6f3;color:#167f72}.queue-icon.finance{background:#f8f3e8;color:#a47b37}.queue-icon.staffing{background:#edf4f5;color:#547b82}.queue-icon.diary{background:#f5f2e9;color:#9a7b48}
    .queue-copy{display:block;min-width:0;flex:1}.queue-copy strong,.queue-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.queue-copy strong{color:#40504c;font-size:12px;font-weight:700}.queue-copy small{margin-top:3px;color:#89948f;font-size:11px}
    .queue-item>b{color:#20333a;font-size:12px;font-weight:750}.queue-item>b.money-value{font-size:11px}.queue-item>.pi-chevron-right{color:#a1aaa5;font-size:10px}
    .role-note{display:flex;align-items:center;gap:7px;margin-top:12px;padding-top:12px;border-top:1px solid #eceee9;color:#87938e;font-size:11px}
    .shortcuts-card .quick-links{display:grid;gap:3px;margin-top:12px}.quick-links a{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid #eff0eb;color:#40504c;font-size:12px;font-weight:650;text-decoration:none}.quick-links a:last-child{border-bottom:0}.quick-links a>span:nth-child(2){flex:1}.quick-links a>.pi-arrow-up-right{color:#a1aaa5;font-size:11px}
    .quick-icon{display:grid;width:29px;height:29px;place-items:center;border-radius:9px;background:#f0f5f2;color:#477c71}
    .admissions-card{margin-top:18px}.admission-list{display:grid;margin-top:14px}.admission-row{display:flex;align-items:center;gap:11px;padding:11px 0;border-bottom:1px solid #eff0eb}.admission-row:last-child{border-bottom:0}
    .admission-avatar{display:grid;width:34px;height:34px;flex:none;place-items:center;border-radius:50%;background:#edf6f3;color:#167f72;font-size:12px;font-weight:750}
    .overview-copy{display:block;min-width:0;flex:1}.overview-copy strong,.overview-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.overview-copy strong{color:#40504c;font-size:12px;font-weight:700}.overview-copy small{margin-top:4px;color:#89948f;font-size:11px}
    .admission-status,.publish-state{flex:none;padding:5px 8px;border-radius:20px;background:#f1f4f1;color:#687772;font-size:11px;font-weight:700}.admission-status.confirmed,.publish-state{background:#eaf5ef;color:#267653}.admission-status.rejected,.publish-state.unpublished{background:#fff1ed;color:#b54736}
    .overview-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-top:18px}.overview-card{min-width:0}
    .overview-list{display:grid;margin-top:14px}.overview-list-item{display:flex;min-width:0;align-items:center;gap:11px;padding:11px 0;border-bottom:1px solid #eff0eb}.overview-list-item:last-child{border-bottom:0}
    .overview-exam-icon{display:grid;width:33px;height:33px;flex:none;place-items:center;border-radius:10px;background:#edf6f3;color:#167f72}
    .distribution-list{display:grid;gap:13px;margin-top:19px}.distribution-row{display:grid;grid-template-columns:minmax(80px,.8fr) minmax(0,2fr) 28px;align-items:center;gap:11px}
    .distribution-name{overflow:hidden;color:#657570;font-size:12px;text-overflow:ellipsis;white-space:nowrap}.distribution-track{height:8px;overflow:hidden;border-radius:20px;background:#edf1ed}.distribution-track span{display:block;height:100%;border-radius:20px;background:linear-gradient(90deg,#167f72,#65b5a5)}
    .distribution-row strong{color:#40504c;font-size:12px;text-align:right}
    .compact-empty{min-height:115px}.inline-error{margin-top:10px;color:#b42318;font-size:12px}
    .queue-skeleton{display:grid;gap:13px;margin-top:18px}.queue-skeleton span{height:34px;border-radius:8px;background:#f0f3f0}
    @media(max-width:1250px){.metric-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.workspace-grid{grid-template-columns:minmax(0,1.45fr) minmax(280px,.9fr)}}
    @media(max-width:980px){.metric-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.workspace-grid{grid-template-columns:1fr}.secondary-column{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:700px){.page-intro{flex-direction:column;gap:16px}.intro-actions{width:100%;align-items:stretch;flex-direction:row;justify-content:space-between;flex-wrap:wrap}.school-context{flex:1}.metric-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.metric-card{min-height:148px;padding:15px}.metric-value{font-size:25px}.section-heading{align-items:flex-start;flex-direction:column}.secondary-column,.overview-grid{grid-template-columns:1fr}.surface-card{padding:17px}.card-footer{align-items:flex-start;flex-direction:column}.overview-grid{gap:12px}}
    @media(max-width:430px){.metric-grid{gap:8px}.metric-card{min-height:140px;padding:13px}.metric-value{font-size:22px}.metric-sub{white-space:normal}.chart-area{grid-template-columns:27px minmax(0,1fr);gap:5px}.chart-columns{gap:5px}.chart-day small{font-size:10px}.attendance-status{align-items:flex-start;flex-direction:column}.availability-grid{grid-template-columns:1fr 1fr}.card-heading{gap:8px}.text-link{font-size:11px}}
    @media(max-width:340px){.metric-grid{grid-template-columns:1fr}.intro-copy h1{font-size:25px}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;scroll-behavior:auto!important}}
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
  attendanceTrend = signal<{ date: string; pct: number }[]>([]);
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
    { label: 'Active students', value: '—', sub: 'Enrolled this academic year', icon: 'pi pi-users', link: null },
    { label: 'Staff strength', value: '—', sub: 'Active employees', icon: 'pi pi-id-card', link: null },
    { label: 'Attendance today', value: '—', sub: 'Present or late', icon: 'pi pi-check-square', link: '/attendance' },
    { label: 'Fees this month', value: '—', sub: 'Successful payments', icon: 'pi pi-wallet', link: '/fees' },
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
    this.canSeeStudents = auth.hasRole('SchoolAdmin') || auth.hasRole('PlatformSuperAdmin') || auth.hasRole('AdmissionOfficer') || auth.hasRole('Teacher') || auth.hasRole('AttendanceOfficer');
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

  ngOnInit() {
    if (!this.ctx.schoolId || !this.ctx.academicYearId) {
      this.loading.set(false);
      this.opsLoading.set(false);
      this.diaryLoading.set(false);
      return;
    }
    this.api.getDashboardStats(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
      next: data => {
        this.enquiryNew.set(data.enquiryNew ?? 0);
        this.enquiryOpen.set(data.enquiryOpen ?? 0);
        this.feeTotal.set(data.feeCollectedThisMonth ?? 0);
        this.attendancePct.set(data.attendancePct ?? 0);
        this.attendanceMarked.set(data.attendanceMarked ?? false);
        this.attendanceTrend.set(data.attendanceTrend ?? []);
        this.stats.set([
          { label: 'Active students', value: Number(data.studentCount ?? 0).toLocaleString(this.ctx.locale), sub: 'Enrolled this academic year', icon: 'pi pi-users', link: this.canSeeStudents ? '/students' : null },
          { label: 'Staff strength', value: Number(data.staffCount ?? 0).toLocaleString(this.ctx.locale), sub: 'Active employees', icon: 'pi pi-id-card', link: this.canSeeStaff ? '/staff' : null },
          { label: 'Attendance today', value: data.attendanceMarked ? `${data.attendancePct}%` : 'Not marked', sub: data.attendanceMarked ? 'Present or late' : 'Awaiting attendance entry', icon: 'pi pi-check-square', link: '/attendance' },
          { label: 'Fees this month', value: this.locale.formatMoney(data.feeCollectedThisMonth ?? 0), sub: 'Successful payments', icon: 'pi pi-wallet', link: '/fees' },
        ]);
        this.loading.set(false);
      },
      error: error => {
        this.error.set(error?.error?.message ?? 'API unavailable');
        this.loading.set(false);
      }
    });
    if (this.canCreateAdmission) {
      this.api.getRegistrations(this.ctx.schoolId).subscribe({
        next: rows => { this.recentAdmissions.set((rows ?? []).slice(0, 5)); this.admissionsLoading.set(false); },
        error: () => { this.admissionsError.set("Could not load recent registrations."); this.admissionsLoading.set(false); }
      });
    } else {
      this.admissionsLoading.set(false);
    }
    if (this.canSeeAnnouncements) {
      this.api.getAnnouncements(this.ctx.schoolId).subscribe({
        next: rows => { this.announcements.set((rows ?? []).slice(0, 5)); this.announcementsLoading.set(false); },
        error: () => { this.announcementsError.set('Could not load school announcements.'); this.announcementsLoading.set(false); }
      });
    } else { this.announcementsLoading.set(false); }
    if (this.canSeeAudit) {
      this.api.getAuditLog(1, 5).subscribe({
        next: result => { this.recentActivity.set(result?.items ?? []); this.activityLoading.set(false); },
        error: () => { this.activityError.set('Could not load recent activity.'); this.activityLoading.set(false); }
      });
    } else { this.activityLoading.set(false); }
    this.api.getExaminations(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
      next: exams => { this.examinations.set(exams ?? []); this.examLoading.set(false); },
      error: () => { this.examError.set('Could not load examinations.'); this.examLoading.set(false); }
    });
    if (this.canSeeAnalytics) {
      this.api.getClassDistribution(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
        next: rows => { this.classDistribution.set(rows ?? []); this.distributionLoading.set(false); },
        error: () => { this.distributionError.set('Could not load student distribution.'); this.distributionLoading.set(false); }
      });
    }
    // Load the fifth KPI for school operations roles as well as analytics roles.
    // This uses the existing classes API; it does not derive figures from a partial student page.
    if (this.canSeeAcademicOps || this.canSeeAnalytics) {
      this.api.getClasses(this.ctx.schoolId).subscribe({
        next: classes => {
          const sectionCount = (classes ?? []).reduce((total: number, item: any) => total + (item.sections?.length ?? 0), 0);
          const current = this.stats().filter(item => item.label !== 'Classes & sections');
          current.push({
            label: 'Classes & sections',
            value: String(classes?.length ?? 0),
            sub: `${sectionCount} configured sections`,
            icon: 'pi pi-sitemap',
            link: '/academics'
          });
          this.stats.set(current);
        },
        error: () => {
          const current = this.stats().filter(item => item.label !== 'Classes & sections');
          current.push({ label: 'Classes & sections', value: '—', sub: 'Class data unavailable', icon: 'pi pi-sitemap', link: '/academics' });
          this.stats.set(current);
        }
      });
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
    const first = (row.firstName || "").trim().charAt(0);
    const last = (row.lastName || "").trim().charAt(0);
    return `${first}${last}`.toUpperCase() || "—";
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
