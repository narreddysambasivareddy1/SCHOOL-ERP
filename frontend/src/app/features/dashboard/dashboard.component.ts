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
                <div class="metric-top"><span class="metric-icon" [class.students]="stat.label === 'Active students'" [class.staff]="stat.label === 'Staff strength'" [class.attendance]="stat.label === 'Attendance today'" [class.fees]="stat.label === 'Fees this month'"><i [class]="stat.icon"></i></span><i class="pi pi-arrow-up-right metric-link"></i></div>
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
    </div>
  `,
  styles: [`
    :host{display:block;color:#17233f}
    .dashboard{width:100%;max-width:1600px;margin:0 auto}
    .page-intro{display:flex;justify-content:space-between;align-items:flex-start;gap:28px;margin:0 0 30px;padding:0 0 24px;border-bottom:1px solid #e5eaf3}
    .intro-copy{min-width:0}
    .eyebrow,.section-label{display:block;color:#777f9a;font-size:10px;font-weight:800;letter-spacing:.14em}
    .eyebrow{display:flex;align-items:center;gap:9px;margin:2px 0 12px}
    .eyebrow-separator{color:#c0c7d5}
    .live-dot{width:7px;height:7px;flex:none;border-radius:50%;background:#16a078;box-shadow:0 0 0 3px #e2f5ee}
    .intro-copy h1{margin:0;color:#192844;font-size:clamp(27px,3vw,36px);font-weight:800;letter-spacing:-.045em;line-height:1.15}
    .intro-subtitle{margin:8px 0 12px;color:#71809a;font-size:14px}
    .intro-date{display:flex;align-items:center;gap:7px;color:#8792a7;font-size:12px}
    .intro-actions{display:flex;align-items:flex-end;flex-direction:column;gap:12px}
    .school-context{display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid #e7ebf3;border-radius:12px;background:#fff}
    .school-icon{display:grid;width:34px;height:34px;place-items:center;border-radius:10px;background:#efefff;color:#514bc8}
    .school-context strong,.school-context small{display:block}
    .school-context strong{color:#283653;font-size:12px;font-weight:750}
    .school-context small{margin-top:2px;color:#8a95a9;font-size:10px}
    .primary-action{display:inline-flex;min-height:40px;align-items:center;gap:8px;padding:0 14px;border:1px solid #4b43c4;border-radius:10px;background:#5149c9;color:#fff;font-size:12px;font-weight:750;text-decoration:none;box-shadow:0 4px 12px rgba(79,70,200,.14);transition:background .15s ease,transform .15s ease}
    .primary-action:hover{background:#4038b4;transform:translateY(-1px)}
    .error-banner{display:flex;align-items:center;gap:10px;margin:0 0 20px;padding:12px 14px;border:1px solid #f2d4d7;border-radius:11px;background:#fff5f5;color:#a23d4b;font-size:13px}
    .section-block{margin-bottom:30px}
    .section-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin:0 0 14px}
    .section-heading h2{margin:4px 0 0;color:#243451;font-size:19px;font-weight:800;letter-spacing:-.025em}
    .live-caption,.updated-caption{display:flex;align-items:center;gap:8px;color:#8792a7;font-size:11px}
    .live-caption .live-dot{width:6px;height:6px}
    .metric-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
    .metric-card{display:flex;min-width:0;min-height:158px;flex-direction:column;padding:17px 18px 16px;border:1px solid #e6ebf3;border-radius:15px;background:#fff;color:inherit;text-decoration:none;box-shadow:0 2px 8px rgba(25,42,78,.035);transition:border-color .16s ease,box-shadow .16s ease,transform .16s ease}
    a.metric-card:hover{border-color:#c7c7f0;box-shadow:0 10px 24px rgba(40,48,100,.08);transform:translateY(-2px)}
    .metric-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:13px}
    .metric-icon{display:grid;width:37px;height:37px;place-items:center;border-radius:11px;font-size:15px}
    .metric-icon.students{background:#eeefff;color:#5751c8}
    .metric-icon.staff{background:#eaf4ff;color:#3478c8}
    .metric-icon.attendance{background:#e8f7f1;color:#16866b}
    .metric-icon.fees{background:#fff4e5;color:#a66d1f}
    .metric-link{color:#a3acc0;font-size:11px}
    .metric-label{color:#77849b;font-size:11px;font-weight:700}
    .metric-value{display:block;overflow:hidden;margin:5px 0 4px;color:#1d2b49;font-size:clamp(21px,2vw,27px);font-weight:820;letter-spacing:-.04em;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
    .metric-sub{overflow:hidden;color:#9aa4b5;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
    .work-heading{margin-bottom:14px}
    .workspace-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(310px,.9fr);gap:16px;align-items:start}
    .primary-column,.secondary-column{display:grid;min-width:0;gap:16px}
    .surface-card{min-width:0;padding:20px;border:1px solid #e6ebf3;border-radius:16px;background:#fff;box-shadow:0 2px 8px rgba(25,42,78,.035)}
    .card-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
    .card-heading h3{margin:5px 0 0;color:#243451;font-size:16px;font-weight:800;letter-spacing:-.02em}
    .card-heading p,.card-description{margin:6px 0 0;color:#8994a8;font-size:11px;line-height:1.55}
    .text-link{display:inline-flex;flex:none;align-items:center;gap:7px;padding-top:4px;color:#514bc8;font-size:11px;font-weight:750;text-decoration:none}
    .text-link:hover{text-decoration:underline}
    .attendance-status{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:18px 0 10px;padding:13px 15px;border-radius:12px;background:#f6f7fc}
    .attendance-total{display:flex;align-items:baseline;gap:10px;min-width:0}
    .attendance-total strong{color:#1e2e4d;font-size:29px;font-weight:820;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
    .attendance-total span{color:#74819a;font-size:11px}
    .status-pill{display:inline-flex;align-items:center;gap:6px;flex:none;padding:6px 9px;border:1px solid #cfeadd;border-radius:999px;background:#eef9f3;color:#177c60;font-size:10px;font-weight:750}
    .status-pill.pending{border-color:#f1dfbf;background:#fff8eb;color:#98661e}
    .chart-area{display:grid;grid-template-columns:34px minmax(0,1fr);gap:10px;height:218px;margin-top:15px}
    .chart-y-axis{display:flex;flex-direction:column;justify-content:space-between;padding-bottom:35px;color:#a0aabc;font-size:9px}
    .chart-columns{display:grid;gap:10px;align-items:end;border-bottom:1px solid #e8edf4;background:repeating-linear-gradient(to top,transparent 0,transparent calc(25% - 1px),#f0f2f7 calc(25% - 1px),#f0f2f7 25%)}
    .chart-day{display:flex;min-width:0;height:100%;flex-direction:column;align-items:center;justify-content:flex-end;gap:5px}
    .bar-track{display:flex;width:100%;height:145px;align-items:flex-end;justify-content:center}
    .bar-track span{width:min(28px,68%);min-height:3px;border-radius:6px 6px 2px 2px;background:#8d91e8;transition:height .25s ease}
    .chart-day.latest .bar-track span{background:#514bc8}
    .chart-day strong{color:#53617b;font-size:10px;font-weight:750;font-variant-numeric:tabular-nums}
    .chart-day small{color:#8792a7;font-size:9px}
    .chart-day .chart-date{margin-top:-4px;color:#a4adbc}
    .chart-skeleton{display:grid;grid-template-columns:repeat(7,1fr);gap:12px;height:170px;align-items:end;padding:12px 5px}
    .chart-skeleton span{height:48%;border-radius:7px 7px 2px 2px;background:linear-gradient(180deg,#eff0fb,#f6f7fc)}
    .chart-skeleton span:nth-child(2n){height:78%}
    .chart-skeleton span:nth-child(3n){height:60%}
    .empty-state{display:grid;min-height:170px;place-content:center;justify-items:center;text-align:center}
    .empty-icon{display:grid;width:40px;height:40px;place-items:center;border-radius:12px;background:#f0f1ff;color:#615bd1}
    .empty-state strong{margin-top:9px;color:#34425f;font-size:12px}
    .empty-state p{margin:5px 0 0;color:#8994a8;font-size:10px}
    .card-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:13px;padding-top:12px;border-top:1px solid #edf0f5;color:#929db0;font-size:10px}
    .card-footer span,.card-footer a{display:flex;align-items:center;gap:6px}
    .card-footer a{color:#514bc8;font-weight:750;text-decoration:none}
    .attention-heading{align-items:center}
    .attention-count{display:grid;min-width:31px;height:31px;place-items:center;border-radius:10px;background:#efefff;color:#514bc8;font-size:13px;font-weight:800}
    .card-description{margin:7px 0 11px}
    .queue-list{display:grid}
    .queue-item{display:flex;min-width:0;min-height:62px;align-items:center;gap:10px;border-top:1px solid #edf0f5;color:inherit;text-decoration:none}
    .queue-item:hover .queue-copy strong{color:#514bc8}
    .queue-icon{display:grid;width:34px;height:34px;flex:none;place-items:center;border-radius:10px;font-size:13px}
    .queue-icon.enquiries{background:#eef0ff;color:#5b55cf}
    .queue-icon.finance{background:#eaf7f2;color:#16866b}
    .queue-icon.staffing{background:#edf5ff;color:#3979bf}
    .queue-icon.diary{background:#fff5e8;color:#a66d1f}
    .queue-copy{display:grid;min-width:0;gap:3px}
    .queue-copy strong{overflow:hidden;color:#34425e;font-size:11px;font-weight:750;text-overflow:ellipsis;white-space:nowrap}
    .queue-copy small{overflow:hidden;color:#929db0;font-size:9px;text-overflow:ellipsis;white-space:nowrap}
    .queue-item>b{margin-left:auto;color:#34425e;font-size:11px;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}
    .queue-item>b.money-value{font-size:10px}
    .queue-item>i{color:#b0b8c7;font-size:9px}
    .role-note{display:flex;align-items:center;gap:7px;margin-top:8px;padding-top:12px;border-top:1px solid #edf0f5;color:#9aa4b5;font-size:9px}
    .quick-links{display:grid;margin-top:10px}
    .quick-links a{display:flex;min-height:48px;align-items:center;gap:10px;border-top:1px solid #edf0f5;color:#44516b;font-size:11px;font-weight:700;text-decoration:none}
    .quick-links a:hover{color:#514bc8}
    .quick-icon{display:grid;width:29px;height:29px;place-items:center;border-radius:9px;background:#f0f1ff;color:#5953cb}
    .quick-links a>i:last-child{margin-left:auto;color:#a8b1c0;font-size:10px}
    .availability-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin-top:15px}
    .availability-item{display:grid;gap:6px;padding:12px;border:1px solid #edf0f5;border-radius:11px;background:#fafbfe}
    .period-label{color:#78849a;font-size:9px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
    .availability-item>strong{color:#263653;font-size:22px;font-weight:800;font-variant-numeric:tabular-nums}
    .availability-item>strong small{color:#8994a8;font-size:10px;font-weight:500}
    .teacher-names{overflow:hidden;color:#8a95a9;font-size:9px;text-overflow:ellipsis;white-space:nowrap}
    .inline-error{margin-top:9px;color:#a23d4b;font-size:10px}
    @media(max-width:1120px){.workspace-grid{grid-template-columns:minmax(0,1.2fr) minmax(285px,.9fr)}.metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:900px){.workspace-grid{grid-template-columns:1fr}.secondary-column{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:680px){.page-intro{flex-direction:column;gap:16px}.intro-actions{width:100%;align-items:stretch;flex-direction:row;justify-content:space-between;flex-wrap:wrap}.metric-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.metric-card{min-height:145px;padding:14px}.secondary-column{grid-template-columns:1fr}.section-heading{align-items:flex-start;flex-direction:column}.attendance-status,.attendance-total{align-items:flex-start;flex-direction:column}.card-footer{align-items:flex-start;flex-direction:column}.surface-card{padding:15px}.text-link{font-size:10px}}
    @media(max-width:390px){.metric-grid{grid-template-columns:1fr}.intro-copy h1{font-size:26px}}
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
    this.canSeeStudents = auth.hasRole('SchoolAdmin') || auth.hasRole('PlatformSuperAdmin') ||
      auth.hasRole('AdmissionOfficer') || auth.hasRole('Teacher') || auth.hasRole('AttendanceOfficer');
    this.canSeeStaff = auth.hasRole('SchoolAdmin') || auth.hasRole('PlatformSuperAdmin') || auth.hasRole('HRManager');
    this.canSeeTimetable = auth.hasRole('SchoolAdmin') || auth.hasRole('PlatformSuperAdmin') ||
      auth.hasRole('Teacher') || auth.hasRole('AttendanceOfficer') || auth.hasRole('Parent') || auth.hasRole('Student');
    this.canSeeAnalytics = auth.hasRole('SchoolAdmin') || auth.hasRole('PlatformSuperAdmin');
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
