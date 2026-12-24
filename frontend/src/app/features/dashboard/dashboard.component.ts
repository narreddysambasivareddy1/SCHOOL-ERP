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
    :host{display:block;color:#172033}
    .dashboard{width:100%;max-width:1600px;margin:0 auto}
    .page-intro{display:flex;justify-content:space-between;align-items:flex-start;gap:28px;margin:0 0 28px;padding:0 0 24px;border-bottom:1px solid #e4e8ef}
    .intro-copy{min-width:0}
    .eyebrow,.section-label{display:block;color:#667085;font-size:10px;font-weight:800;letter-spacing:.12em}
    .eyebrow{display:flex;align-items:center;gap:9px;margin:2px 0 12px}
    .eyebrow-separator{color:#c0c7d2}
    .live-dot{width:7px;height:7px;flex:none;border-radius:50%;background:#15966c}
    .intro-copy h1{margin:0;color:#172033;font-size:clamp(27px,3vw,36px);font-weight:750;letter-spacing:-.04em;line-height:1.15}
    .intro-subtitle{margin:8px 0 12px;color:#667085;font-size:14px}
    .intro-date{display:flex;align-items:center;gap:7px;color:#667085;font-size:12px}
    .intro-actions{display:flex;align-items:flex-end;flex-direction:column;gap:12px}
    .school-context{display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid #e4e7ec;border-radius:10px;background:#fff}
    .school-icon{display:grid;width:34px;height:34px;place-items:center;border-radius:9px;background:#eef2ff;color:#4338ca}
    .school-context strong,.school-context small{display:block}
    .school-context strong{color:#172033;font-size:12px;font-weight:750}
    .school-context small{margin-top:2px;color:#667085;font-size:10px}
    .primary-action{display:inline-flex;min-height:40px;align-items:center;gap:8px;padding:0 15px;border:1px solid #4338ca;border-radius:9px;background:#4338ca;color:#fff;font-size:12px;font-weight:700;text-decoration:none;transition:background .15s ease}
    .primary-action:hover{background:#3730a3}
    .error-banner{display:flex;align-items:center;gap:10px;margin:0 0 20px;padding:12px 14px;border:1px solid #fecdca;border-radius:9px;background:#fff5f4;color:#b42318;font-size:13px}
    .section-block{margin-bottom:28px}
    .section-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin:0 0 14px}
    .section-heading h2{margin:4px 0 0;color:#172033;font-size:19px;font-weight:750;letter-spacing:-.025em}
    .live-caption,.updated-caption{display:flex;align-items:center;gap:8px;color:#667085;font-size:11px}
    .live-caption .live-dot{width:6px;height:6px}
    .metric-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:14px}
    .metric-card{display:flex;min-width:0;min-height:158px;flex-direction:column;padding:18px;border:1px solid #e4e7ec;border-radius:11px;background:#fff;color:inherit;text-decoration:none;box-shadow:0 1px 2px rgba(16,24,40,.04);transition:border-color .15s ease,box-shadow .15s ease,transform .15s ease}
    a.metric-card:hover{border-color:#a5b4fc;box-shadow:0 5px 16px rgba(16,24,40,.08);transform:translateY(-1px)}
    .metric-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:13px}
    .metric-icon{display:grid;width:36px;height:36px;place-items:center;border-radius:9px;font-size:15px}
    .metric-icon.students{background:#eef2ff;color:#4338ca}
    .metric-icon.staff{background:#eff6ff;color:#2563eb}
    .metric-icon.attendance{background:#ecfdf3;color:#039855}
    .metric-icon.fees{background:#fffaeb;color:#b54708}
    .metric-link{color:#98a2b3;font-size:11px}
    .metric-label{color:#475467;font-size:11px;font-weight:650}
    .metric-value{display:block;overflow:hidden;margin:6px 0 4px;color:#101828;font-size:clamp(21px,2vw,28px);font-weight:780;letter-spacing:-.035em;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
    .metric-sub{overflow:hidden;color:#667085;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
    .work-heading{margin-bottom:14px}
    .workspace-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(300px,.9fr);gap:16px;align-items:start}
    .overview-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:16px}
    .admissions-card{margin-top:16px}
    .admission-list{display:grid;margin-top:12px}
    .admission-row{display:flex;min-width:0;align-items:center;gap:11px;padding:11px 0;border-bottom:1px solid #eaecf0}
    .admission-row:last-child{border-bottom:0}
    .admission-avatar{display:grid;width:34px;height:34px;flex:none;place-items:center;border-radius:50%;background:#eaf7f2;color:#08785b;font-size:11px;font-weight:800}
    .admission-status{padding:5px 8px;border-radius:20px;background:#fffaeb;color:#b54708;font-size:9px;font-weight:750;white-space:nowrap}
    .admission-status.confirmed{background:#ecfdf3;color:#027a48}
    .admission-status.rejected{background:#fef3f2;color:#b42318}
    .overview-list{display:grid;margin-top:14px}
    .distribution-list{display:grid;gap:13px;margin-top:20px}
    .distribution-row{display:grid;grid-template-columns:minmax(65px,.55fr) minmax(80px,1fr) 32px;align-items:center;gap:10px}
    .distribution-name{overflow:hidden;color:#475467;font-size:11px;text-overflow:ellipsis;white-space:nowrap}
    .distribution-track{height:9px;overflow:hidden;border-radius:20px;background:#f2f4f7}
    .distribution-track span{display:block;height:100%;min-width:2px;border-radius:20px;background:linear-gradient(90deg,#0f9f82,#36b79c)}
    .distribution-row strong{color:#344054;font-size:11px;text-align:right;font-variant-numeric:tabular-nums}
    .overview-list-item{display:flex;min-width:0;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #eaecf0}
    .overview-list-item:last-child{border-bottom:0}
    .overview-date{display:flex;width:42px;height:46px;flex:none;align-items:center;justify-content:center;flex-direction:column;border:1px solid #e4e7ec;border-radius:9px;background:#f8fafc}
    .overview-date strong{color:#172033;font-size:17px;line-height:1.1}
    .overview-date small{margin-top:3px;color:#667085;font-size:9px;font-weight:750;text-transform:uppercase}
    .overview-copy{display:block;min-width:0;flex:1}
    .overview-copy strong,.overview-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .overview-copy strong{color:#344054;font-size:12px;font-weight:700}
    .overview-copy small{margin-top:4px;color:#667085;font-size:10px}
    .overview-arrow,.overview-exam-icon{display:grid;width:34px;height:34px;flex:none;place-items:center;border-radius:9px;background:#eef2ff;color:#4338ca}
    .overview-exam-icon{background:#f4f3ff;color:#6938ef}
    .publish-state{padding:5px 8px;border-radius:20px;background:#ecfdf3;color:#027a48;font-size:9px;font-weight:750;white-space:nowrap}
    .publish-state.unpublished{background:#fffaeb;color:#b54708}
    .compact-empty{min-height:145px}
    .primary-column,.secondary-column{display:grid;min-width:0;gap:16px}
    .surface-card{min-width:0;padding:20px;border:1px solid #e4e7ec;border-radius:11px;background:#fff;box-shadow:0 1px 2px rgba(16,24,40,.04)}
    .card-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
    .card-heading h3{margin:5px 0 0;color:#172033;font-size:16px;font-weight:750;letter-spacing:-.02em}
    .card-heading p,.card-description{margin:6px 0 0;color:#667085;font-size:11px;line-height:1.55}
    .text-link{display:inline-flex;flex:none;align-items:center;gap:6px;color:#4338ca;font-size:11px;font-weight:700;text-decoration:none}
    .text-link:hover{text-decoration:underline}
    .attendance-status{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:20px 0 12px;padding:13px 14px;border:1px solid #eaecf0;border-radius:9px;background:#f9fafb}
    .attendance-total strong{display:block;color:#101828;font-size:24px;font-weight:780;letter-spacing:-.035em}
    .attendance-total span{display:block;margin-top:3px;color:#667085;font-size:10px}
    .status-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 9px;border-radius:20px;background:#ecfdf3;color:#027a48;font-size:10px;font-weight:700}
    .status-pill.pending{background:#fffaeb;color:#b54708}
    .chart-area{display:grid;grid-template-columns:35px minmax(0,1fr);gap:9px;min-height:210px;margin-top:12px}
    .chart-y-axis{display:flex;flex-direction:column;justify-content:space-between;padding:0 0 44px;color:#98a2b3;font-size:9px;text-align:right}
    .chart-columns{display:grid;gap:9px;min-width:0}
    .chart-day{display:flex;min-width:0;align-items:center;flex-direction:column;gap:5px}
    .bar-track{display:flex;width:100%;height:145px;align-items:flex-end;overflow:hidden;border-bottom:1px solid #d0d5dd;border-radius:5px 5px 0 0;background:repeating-linear-gradient(to bottom,#fff 0,#fff 35px,#f2f4f7 36px,#fff 37px)}
    .bar-track span{display:block;width:100%;min-height:2px;border-radius:5px 5px 0 0;background:#6366f1}
    .chart-day.latest .bar-track span{background:#4338ca}
    .chart-day strong{color:#344054;font-size:10px;font-weight:700}
    .chart-day small{color:#667085;font-size:9px}
    .chart-day .chart-date{color:#98a2b3}
    .card-footer{display:flex;justify-content:space-between;gap:12px;margin-top:16px;padding-top:13px;border-top:1px solid #eaecf0;color:#667085;font-size:10px}
    .card-footer a{color:#4338ca;font-weight:650;text-decoration:none}
    .empty-state{display:flex;min-height:160px;align-items:center;justify-content:center;flex-direction:column;text-align:center}
    .empty-state strong{margin-top:10px;color:#344054;font-size:12px}
    .empty-state p{max-width:270px;margin:5px 0 0;color:#667085;font-size:10px;line-height:1.5}
    .empty-icon{display:grid;width:38px;height:38px;place-items:center;border-radius:10px;background:#f2f4f7;color:#667085}
    .chart-skeleton{display:grid;height:170px;grid-template-columns:repeat(7,1fr);align-items:end;gap:10px;padding:10px 0}
    .chart-skeleton span{height:45%;border-radius:5px 5px 0 0;background:#f2f4f7}
    .chart-skeleton span:nth-child(2n){height:70%}
    .availability-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:17px}
    .availability-item{min-width:0;padding:12px;border:1px solid #eaecf0;border-radius:9px;background:#fff}
    .period-label,.teacher-names{display:block;color:#667085;font-size:10px}
    .availability-item strong{display:block;margin:8px 0;color:#101828;font-size:20px}
    .availability-item strong small{color:#667085;font-size:10px;font-weight:500}
    .teacher-names{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .attention-heading{align-items:center}
    .attention-count{display:grid;min-width:28px;height:28px;place-items:center;padding:0 7px;border-radius:8px;background:#fff4ed;color:#c4320a;font-size:12px;font-weight:750}
    .queue-list{margin-top:13px}
    .queue-item{display:flex;min-width:0;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #eaecf0;color:inherit;text-decoration:none}
    .queue-item:last-child{border-bottom:0}
    .queue-icon{display:grid;width:34px;height:34px;flex:none;place-items:center;border-radius:9px;background:#eef2ff;color:#4338ca}
    .queue-icon.finance{background:#fffaeb;color:#b54708}
    .queue-icon.staffing{background:#eff8ff;color:#1570ef}
    .queue-icon.diary{background:#f4f3ff;color:#6938ef}
    .queue-copy{display:block;min-width:0;flex:1}
    .queue-copy strong,.queue-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .queue-copy strong{color:#344054;font-size:11px;font-weight:700}
    .queue-copy small{margin-top:3px;color:#667085;font-size:10px}
    .queue-item>b{color:#101828;font-size:11px;font-weight:750}
    .queue-item>b.money-value{font-size:10px}
    .queue-item>.pi-chevron-right{color:#98a2b3;font-size:9px}
    .role-note{display:flex;align-items:center;gap:7px;margin-top:12px;padding-top:12px;border-top:1px solid #eaecf0;color:#667085;font-size:10px}
    .shortcuts-card .quick-links{display:grid;gap:3px;margin-top:12px}
    .quick-links a{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid #f2f4f7;color:#344054;font-size:11px;font-weight:650;text-decoration:none}
    .quick-links a:last-child{border-bottom:0}
    .quick-links a>span:nth-child(2){flex:1}
    .quick-links a>.pi-arrow-up-right{color:#98a2b3;font-size:10px}
    .quick-icon{display:grid;width:29px;height:29px;place-items:center;border-radius:8px;background:#f2f4f7;color:#475467}
    .inline-error{margin-top:10px;color:#b42318;font-size:10px}
    .queue-skeleton{display:grid;gap:15px;margin-top:20px}
    .queue-skeleton span{height:34px;border-radius:7px;background:#f2f4f7}
    @media(max-width:1100px){.metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.workspace-grid{grid-template-columns:minmax(0,1fr)}.secondary-column{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:700px){.overview-grid{grid-template-columns:1fr}.page-intro{flex-direction:column;gap:16px}.intro-actions{width:100%;align-items:stretch;flex-direction:row;justify-content:space-between;flex-wrap:wrap}.school-context{flex:1}.section-heading{align-items:flex-start;flex-direction:column}.updated-caption{font-size:10px}.secondary-column{grid-template-columns:1fr}.surface-card{padding:16px}.card-footer{align-items:flex-start;flex-direction:column}}
    @media(max-width:430px){.metric-grid{grid-template-columns:1fr 1fr;gap:9px}.metric-card{min-height:142px;padding:13px}.metric-value{font-size:22px}.metric-sub{white-space:normal}.chart-area{grid-template-columns:27px minmax(0,1fr);gap:5px}.chart-columns{gap:5px}.chart-day small{font-size:8px}.attendance-status{align-items:flex-start;flex-direction:column}.availability-grid{grid-template-columns:1fr 1fr}}
    @media(max-width:340px){.metric-grid{grid-template-columns:1fr}.intro-copy h1{font-size:25px}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;scroll-behavior:auto!important}}

    /* Approved Soma-inspired visual system: warm white, deep ink, teal and restrained gold. */
    .dashboard{max-width:1720px;color:#202d38;font-family:Inter,"Segoe UI",sans-serif}
    .page-intro{padding-bottom:28px;border-bottom:1px solid #e8e5dc}
    .eyebrow,.section-label{color:#77817f;letter-spacing:.14em}
    .live-dot{background:#168b7b}
    .intro-copy h1{color:#1d2c35;font-weight:720;letter-spacing:-.045em}
    .intro-subtitle{color:#667477}
    .school-context{border:1px solid #e9e5dc;border-radius:14px;background:#fff;box-shadow:0 5px 18px rgba(31,48,54,.045)}
    .school-icon{background:#edf6f3;color:#167f72}
    .primary-action{border-color:#167f72;background:#167f72;border-radius:10px;box-shadow:0 5px 12px rgba(22,127,114,.14)}
    .primary-action:hover{background:#116c62}
    .section-heading h2{color:#1d2c35;font-weight:720;letter-spacing:-.035em}
    .metric-grid{grid-template-columns:repeat(5,minmax(0,1fr));gap:16px}
    .metric-card{min-height:164px;padding:20px;border:1px solid #e9e6df;border-radius:15px;background:#fff;box-shadow:0 5px 18px rgba(31,48,54,.045)}
    a.metric-card:hover{border-color:#b8d7cf;box-shadow:0 12px 28px rgba(31,48,54,.085);transform:translateY(-2px)}
    .metric-icon{width:40px;height:40px;border-radius:12px}
    .metric-icon.students{background:#edf6f3;color:#167f72}
    .metric-icon.staff{background:#f8f3e8;color:#a47b37}
    .metric-icon.attendance{background:#edf6f3;color:#167f72}
    .metric-icon.fees{background:#f8f3e8;color:#a47b37}
    .metric-icon.classes{background:#f1f3f8;color:#64748b}
    .metric-grid{width:100%;grid-template-columns:repeat(5,minmax(0,1fr));gap:18px}
    .metric-card{min-height:170px;padding:22px;border-radius:16px}
    .metrics-section{margin-bottom:34px}
    .workspace-grid{grid-template-columns:minmax(0,1.7fr) minmax(320px,.9fr);gap:20px}
    .surface-card{padding:25px;border-radius:17px}
    .section-heading{margin-bottom:17px}
    .work-heading{margin-top:4px}
    @media(max-width:1250px){.metric-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.workspace-grid{grid-template-columns:minmax(0,1.5fr) minmax(290px,.9fr)}}
    @media(max-width:900px){.metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.workspace-grid{grid-template-columns:1fr}}

    .metric-label{color:#697779;font-size:12px}
    .metric-value{color:#1d2c35;font-size:30px;font-weight:760;letter-spacing:-.04em}
    .metric-sub{color:#899393}
    .metric-link{color:#a9b3ae}
    .surface-card{padding:23px;border:1px solid #e9e6df;border-radius:16px;background:#fff;box-shadow:0 5px 18px rgba(31,48,54,.045)}
    .card-heading h3{color:#1d2c35;font-size:18px;font-weight:720;letter-spacing:-.025em}
    .card-heading p,.card-description{color:#718080;font-size:13px}
    .text-link{color:#167f72;font-size:12px}
    .text-link:hover{color:#105f57}
    .attendance-status{border-color:#e7ece8;border-radius:12px;background:#f7faf8}
    .attendance-total strong{color:#1d2c35}
    .status-pill{background:#eaf5ef;color:#267653}
    .bar-track{border-radius:8px 8px 0 0;background:repeating-linear-gradient(to bottom,#fff 0,#fff 35px,#eef2ef 36px,#fff 37px)}
    .bar-track span{border-radius:8px 8px 0 0;background:linear-gradient(180deg,#4ba99a,#167f72)}
    .chart-day.latest .bar-track span{background:linear-gradient(180deg,#c8a765,#a47b37)}
    .chart-day strong{color:#34454a}
    .card-footer{border-color:#e9ece7;color:#84908e}
    .card-footer a{color:#167f72}
    .availability-item{padding:15px;border-color:#e9e6df;border-radius:12px;background:#fff}
    .availability-item strong{color:#1d2c35}
    .attention-count{background:#fbf3e5;color:#98702f}
    .queue-item{border-color:#eceee9}
    .queue-icon{background:#edf6f3;color:#167f72}
    .queue-icon.finance{background:#f8f3e8;color:#a47b37}
    .queue-icon.staffing{background:#edf4f5;color:#547b82}
    .queue-icon.diary{background:#f5f2e9;color:#9a7b48}
    .queue-copy strong,.quick-links a{color:#34454a}
    .role-note{border-color:#eceee9}
    .quick-links a{border-color:#eceee9}
    .quick-icon{background:#f1f6f3;color:#477c71}
    .admission-avatar{background:#edf6f3;color:#167f72}
    .overview-list-item{border-color:#eceee9}
    .overview-exam-icon{background:#edf6f3;color:#167f72}
    .publish-state{background:#eaf5ef;color:#267653}
    .distribution-track{background:#edf1ed}
    .distribution-track span{background:linear-gradient(90deg,#167f72,#58ad9d)}
    .distribution-row strong{color:#34454a}
    .empty-icon{background:#f1f5f2;color:#718780}
    .error-banner{border-color:#f1d9d3;background:#fff8f5}
    @media(max-width:1100px){.metric-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
    @media(max-width:700px){.metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.surface-card{padding:17px}}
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
