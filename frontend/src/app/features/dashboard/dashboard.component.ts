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
      <header class="hero">
        <div><div class="eyebrow"><span class="live-dot"></span>{{ ctx.context()?.academicYearName || 'Academic year' }} <span>/</span> SCHOOL OVERVIEW</div><h1>Good {{ greeting }}, {{ user()?.firstName || 'there' }}.</h1><p>Here’s the latest picture of {{ ctx.context()?.schoolName || 'your school' }}.</p><div class="hero-meta"><span><i class="pi pi-calendar"></i>{{ todayLabel }}</span><span><i class="pi pi-building"></i>{{ ctx.context()?.schoolName || 'School workspace' }}</span></div></div>
        <div class="hero-actions"><span class="year-chip"><i class="pi pi-bookmark"></i>{{ ctx.context()?.academicYearName || 'Current academic year' }}</span>@if (canCreateAdmission) { <a routerLink="/admissions" class="primary-action"><i class="pi pi-plus"></i> New admission</a> }</div>
      </header>
      @if (error()) { <div class="error-banner" role="alert"><i class="pi pi-exclamation-circle"></i>{{ error() }}</div> }
      <section class="kpi-section" [attr.aria-busy]="loading()"><div class="section-heading"><div><span class="kicker">SCHOOL AT A GLANCE</span><h2>Key figures</h2></div><span class="live-caption"><span class="live-dot"></span> Live school data</span></div>
        <div class="kpi-grid">@for (stat of stats(); track stat.label) {
          @if (stat.link) { <a class="kpi-card" [routerLink]="stat.link"><span class="kpi-icon" [class.students]="stat.label === 'Active students'" [class.staff]="stat.label === 'Staff strength'" [class.attendance]="stat.label === 'Attendance today'" [class.fees]="stat.label === 'Fees this month'" [class.classes]="stat.label === 'Classes & sections'"><i [class]="stat.icon"></i></span><span class="kpi-label">{{ stat.label }}</span><strong>{{ loading() ? '—' : stat.value }}</strong><small>{{ stat.sub }}</small><i class="pi pi-arrow-up-right kpi-arrow"></i></a> }
          @else { <article class="kpi-card"><span class="kpi-icon"><i [class]="stat.icon"></i></span><span class="kpi-label">{{ stat.label }}</span><strong>{{ loading() ? '—' : stat.value }}</strong><small>{{ stat.sub }}</small></article> }
        }</div>
      </section>
      <div class="content-grid"><main class="main-column">
        <section class="panel"><div class="panel-heading"><div><span class="kicker">STUDENT WELLBEING</span><h3>Attendance overview</h3><p>Daily attendance from submitted registers.</p></div><a routerLink="/attendance" class="panel-link">View register <i class="pi pi-arrow-up-right"></i></a></div>
          <div class="attendance-highlight"><div><span>Today’s attendance</span><strong>{{ loading() ? '—' : (attendanceMarked() ? attendancePct() + '%' : '—') }}</strong><small>{{ attendanceMarked() ? 'Present or late' : 'No attendance submitted today' }}</small></div><span class="status-pill" [class.pending]="!attendanceMarked()"><i [class]="attendanceMarked() ? 'pi pi-check-circle' : 'pi pi-clock'"></i>{{ attendanceMarked() ? 'Register submitted' : 'Awaiting register' }}</span></div>
          @if (loading()) { <div class="chart-skeleton"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div> }
          @else if (attendanceTrend().length) { <div class="chart" role="img" [attr.aria-label]="'Attendance trend across ' + attendanceTrend().length + ' available days'"><div class="axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div><div class="bars" [style.grid-template-columns]="'repeat(' + attendanceTrend().length + ',minmax(0,1fr))'">@for (point of attendanceTrend(); track point.date; let last = $last) { <div class="bar-day" [class.latest]="last"><div class="rail"><i [style.height.%]="point.pct"></i></div><b>{{ point.pct }}%</b><small>{{ point.date | date:'EEE' }}</small><small>{{ point.date | date:'d MMM' }}</small></div> }</div></div> }
          @else { <div class="empty"><i class="pi pi-chart-line"></i><b>Attendance trend will appear here</b><small>Submit registers to build the weekly view.</small></div> }
          <div class="panel-foot"><span><i class="pi pi-info-circle"></i> Submitted attendance only</span><a routerLink="/attendance">Attendance history <i class="pi pi-arrow-right"></i></a></div>
        </section>
        @if (canSeeAnalytics) { <section class="panel"><div class="panel-heading"><div><span class="kicker">ENROLMENT</span><h3>Students by class</h3><p>Active enrolments in the selected academic year.</p></div><a routerLink="/students" class="panel-link">Directory <i class="pi pi-arrow-up-right"></i></a></div>
          @if (distributionLoading()) { <div class="skeleton-lines"><span></span><span></span><span></span></div> } @else if (classDistribution().length) { <div class="distribution">@for (item of classDistribution(); track item.className) { <div class="distribution-row"><span>{{ item.className }}</span><div><i [style.width.%]="distributionWidth(item.studentCount)"></i></div><b>{{ item.studentCount }}</b></div> }</div> } @else { <div class="empty compact"><b>No active class enrolments</b><small>Class totals appear when enrolments are recorded.</small></div> } @if (distributionError()) { <div class="inline-error">{{ distributionError() }}</div> }
        </section> }
        @if (canCreateAdmission) { <section class="panel"><div class="panel-heading"><div><span class="kicker">ADMISSIONS</span><h3>Recent registrations</h3><p>Latest applications recorded by admissions.</p></div><a routerLink="/registrations" class="panel-link">Open admissions</a></div>
          @if (admissionsLoading()) { <div class="skeleton-lines"><span></span><span></span><span></span></div> } @else if (recentAdmissions().length) { <div class="records">@for (row of recentAdmissions(); track row.id) { <article class="record"><span class="avatar">{{ admissionInitials(row) }}</span><span class="record-copy"><b>{{ row.firstName }} {{ row.lastName }}</b><small>{{ row.registrationNumber }} · Guardian: {{ row.guardianName || 'Not provided' }}</small></span><span class="record-status" [class.confirmed]="row.status === 'Confirmed'" [class.rejected]="row.status === 'Rejected'">{{ row.status || 'Registered' }}</span></article> }</div> } @else { <div class="empty compact"><b>No registrations yet</b></div> } @if (admissionsError()) { <div class="inline-error">{{ admissionsError() }}</div> }
        </section> }
        <div class="lower-grid">
          @if (canSeeAnnouncements) { <section class="panel"><div class="panel-heading"><div><span class="kicker">COMMUNICATION</span><h3>Announcements</h3></div><a routerLink="/communications" class="panel-link">View all</a></div>@if (announcementsLoading()) { <div class="skeleton-lines"><span></span><span></span></div> } @else if (announcements().length) { <div class="records">@for (item of announcements().slice(0,4); track item.id) { <article class="record"><span class="mini-icon"><i class="pi pi-megaphone"></i></span><span class="record-copy"><b>{{ item.title }}</b><small>{{ item.publishedAt | date:'d MMM yyyy, h:mm a' }} · {{ item.audience }}</small></span></article> }</div> } @else { <div class="empty compact"><b>No published announcements</b></div> } @if (announcementsError()) { <div class="inline-error">{{ announcementsError() }}</div> }</section> }
          <section class="panel"><div class="panel-heading"><div><span class="kicker">ACADEMIC PLANNING</span><h3>Examinations</h3><p>Exams created for this academic year.</p></div><a routerLink="/examinations" class="panel-link">View exams</a></div>@if (examLoading()) { <div class="skeleton-lines"><span></span><span></span><span></span></div> } @else if (examinations().length) { <div class="records">@for (exam of examinations().slice(0,4); track exam.id) { <article class="record"><span class="mini-icon gold"><i class="pi pi-file-edit"></i></span><span class="record-copy"><b>{{ exam.name }}</b><small>{{ exam.term || 'Academic assessment' }}</small></span><span class="record-status" [class.rejected]="!exam.isPublished">{{ exam.isPublished ? 'Published' : 'Draft' }}</span></article> }</div> } @else { <div class="empty compact"><b>No examinations created</b></div> } @if (examError()) { <div class="inline-error">{{ examError() }}</div> }</section>
        </div>
        @if (canSeeAudit) { <section class="panel"><div class="panel-heading"><div><span class="kicker">AUDIT TRAIL</span><h3>Recent school activity</h3></div></div>@if (activityLoading()) { <div class="skeleton-lines"><span></span><span></span></div> } @else if (recentActivity().length) { <div class="records">@for (item of recentActivity().slice(0,5); track item.id) { <article class="record"><span class="mini-icon"><i class="pi pi-history"></i></span><span class="record-copy"><b>{{ item.action }} · {{ item.entityType }}</b><small>{{ item.actor }} · {{ item.occurredAt | date:'d MMM, h:mm a' }}</small></span></article> }</div> } @else { <div class="empty compact"><b>No recent activity recorded</b></div> } @if (activityError()) { <div class="inline-error">{{ activityError() }}</div> }</section> }
      </main>
      <aside class="side-column">
        <section class="panel finance"><div class="panel-heading"><div><span class="kicker">SCHOOL FINANCE</span><h3>Fee collection</h3><p>Successful payments received this month.</p></div><span class="finance-icon"><i class="pi pi-wallet"></i></span></div><strong>{{ loading() ? '—' : locale.formatMoney(feeTotal()) }}</strong><small class="finance-caption"><span class="live-dot"></span> Recorded payment transactions</small><a routerLink="/fees" class="finance-link">Open fee management <i class="pi pi-arrow-up-right"></i></a><div class="finance-note"><i class="pi pi-info-circle"></i> This is collected-payment data, not an outstanding balance or defaulter count.</div></section>
        <section class="panel"><div class="panel-heading"><div><span class="kicker">FOLLOW-UP QUEUE</span><h3>Needs attention</h3><p>Open items from available workflows.</p></div><span class="attention-count">{{ enquiryNew() + (ops()?.openSubstitutions ?? 0) + diaryPending() }}</span></div><div class="queue">
          <a routerLink="/enquiries"><i class="pi pi-inbox"></i><span><b>New enquiries</b><small>{{ enquiryOpen() }} still open</small></span><strong>{{ enquiryNew() }}</strong></a>
          @if (canSeeAcademicOps) { <a routerLink="/substitutions"><i class="pi pi-users"></i><span><b>Periods to cover</b><small>{{ ops()?.onLeave ?? '—' }} on leave · {{ ops()?.presentStaff ?? '—' }} present</small></span><strong>{{ ops()?.openSubstitutions ?? '—' }}</strong></a> }
          @if (canSeeDiaryCompliance) { <a routerLink="/diary"><i class="pi pi-book"></i><span><b>Class diary pending</b><small>{{ diarySubmitted() }} submitted today</small></span><strong>{{ diaryPending() }}</strong></a> }
        </div>@if (opsError()) { <div class="inline-error">{{ opsError() }}</div> } @if (diaryError()) { <div class="inline-error">{{ diaryError() }}</div> }<div class="role-note"><i class="pi pi-shield"></i> Information depends on your assigned role.</div></section>
        @if (canSeeAcademicOps && ops()?.availability?.length) { <section class="panel"><div class="panel-heading"><div><span class="kicker">STAFFING</span><h3>Cover availability</h3><p>Teachers available by period today.</p></div><a routerLink="/substitutions" class="panel-link">Manage</a></div><div class="availability">@for (period of ops()?.availability || []; track period.periodId) { <div><span>{{ period.period }}</span><b>{{ period.free }} available</b><small>{{ teacherNames(period) || 'No teachers available' }}</small></div> }</div></section> }
        <section class="panel"><div class="panel-heading"><div><span class="kicker">SHORTCUTS</span><h3>Quick access</h3></div></div><div class="shortcuts">
          @if (canSeeStudents) { <a routerLink="/students"><i class="pi pi-users"></i> Student directory <i class="pi pi-arrow-up-right"></i></a> }
          @if (canSeeStaff) { <a routerLink="/staff"><i class="pi pi-id-card"></i> Staff & HR <i class="pi pi-arrow-up-right"></i></a> }
          @if (canSeeTimetable) { <a routerLink="/timetable"><i class="pi pi-calendar"></i> Timetable <i class="pi pi-arrow-up-right"></i></a> }
          @if (canSeeAnalytics) { <a routerLink="/analytics"><i class="pi pi-chart-bar"></i> School analytics <i class="pi pi-arrow-up-right"></i></a> }
        </div></section>
      </aside></div>
    </div>
`,
  styles: [`
    :host{display:block;color:#26363a}.dashboard{width:100%;max-width:1600px;margin:0 auto;font-family:Inter,"Segoe UI",Arial,sans-serif}
    .hero{display:flex;justify-content:space-between;gap:22px;padding:5px 0 22px;margin-bottom:23px;border-bottom:1px solid #e8e8e1}.eyebrow,.kicker{color:#87918d;font-size:10px;font-weight:800;letter-spacing:.15em}.eyebrow{display:flex;gap:9px;align-items:center;margin:2px 0 12px}.eyebrow>span:last-child{color:#c5ccc6}.live-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#188879}.hero h1{margin:0;color:#1d3038;font-size:clamp(27px,2.8vw,36px);font-weight:760;letter-spacing:-.045em}.hero p{margin:8px 0 12px;color:#77847f;font-size:14px}.hero-meta{display:flex;gap:15px;flex-wrap:wrap;color:#89938e;font-size:11px}.hero-meta span{display:flex;align-items:center;gap:6px}.hero-actions{display:flex;gap:9px;align-items:flex-start;flex-wrap:wrap}.year-chip{padding:10px 12px;border:1px solid #e8e8e1;border-radius:10px;background:#fff;color:#697771;font-size:11px}.primary-action{display:flex;gap:7px;align-items:center;padding:11px 14px;border-radius:10px;background:#167f72;color:white;font-size:12px;font-weight:750;text-decoration:none}.error-banner{display:flex;gap:8px;margin-bottom:16px;padding:12px;border:1px solid #f1d9d3;border-radius:10px;background:#fff8f5;color:#b42318;font-size:12px}
    .kpi-section{margin-bottom:23px}.section-heading{display:flex;justify-content:space-between;align-items:end;margin-bottom:12px}.section-heading h2{margin:5px 0 0;color:#26363a;font-size:20px;letter-spacing:-.03em}.live-caption{display:flex;gap:7px;align-items:center;color:#87918d;font-size:10px}.live-caption .live-dot{width:6px;height:6px}.kpi-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}.kpi-card{position:relative;display:flex;min-width:0;min-height:140px;flex-direction:column;align-items:flex-start;padding:16px;border:1px solid #e8e8e1;border-radius:13px;background:#fff;box-shadow:0 3px 13px #23372f08;text-decoration:none}.kpi-card:hover{border-color:#b9d8cf;box-shadow:0 8px 20px #23372f10}.kpi-icon{display:grid;width:34px;height:34px;place-items:center;margin-bottom:11px;border-radius:10px;background:#edf6f3;color:#167f72}.kpi-icon.staff,.kpi-icon.fees{background:#f8f3e8;color:#a47b37}.kpi-icon.classes{background:#eff2f1;color:#647a78}.kpi-label{color:#77847f;font-size:11px;font-weight:650}.kpi-card>strong{margin-top:5px;color:#1d3038;font-size:24px;font-weight:800;letter-spacing:-.04em}.kpi-card>small{margin-top:5px;color:#929c96;font-size:10px}.kpi-arrow{position:absolute;right:16px;top:18px;color:#b4beb8;font-size:11px}
    .content-grid{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(280px,.82fr);gap:16px;align-items:start}.main-column,.side-column{display:grid;gap:16px;min-width:0}.panel{min-width:0;padding:19px;border:1px solid #e8e8e1;border-radius:14px;background:#fff;box-shadow:0 3px 13px #23372f08}.panel-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.panel-heading h3{margin:5px 0 0;color:#26363a;font-size:17px;font-weight:750;letter-spacing:-.025em}.panel-heading p{margin:5px 0 0;color:#89938e;font-size:11px;line-height:1.4}.panel-link{display:flex;gap:5px;align-items:center;flex:none;margin-top:4px;color:#167f72;font-size:10px;font-weight:750;text-decoration:none}
    .attendance-highlight{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:15px 0;padding:13px 15px;border:1px solid #e8eee9;border-radius:11px;background:#f7faf8}.attendance-highlight>div{display:grid;grid-template-columns:auto auto;align-items:baseline;gap:2px 10px}.attendance-highlight>div>span{color:#71807a;font-size:11px}.attendance-highlight strong{grid-row:span 2;color:#1d3038;font-size:28px;font-weight:800}.attendance-highlight small{color:#89948e;font-size:10px}.status-pill{display:flex;gap:6px;align-items:center;padding:7px 9px;border-radius:20px;background:#eaf5ef;color:#267653;font-size:10px;font-weight:750;white-space:nowrap}.status-pill.pending{background:#fbf3e5;color:#98702f}.chart{display:grid;grid-template-columns:32px minmax(0,1fr);gap:8px;min-height:170px}.axis{display:flex;flex-direction:column;justify-content:space-between;padding-bottom:32px;color:#a0aaa4;font-size:9px;text-align:right}.bars{display:grid;align-items:end;gap:9px}.bar-day{display:flex;min-width:0;flex-direction:column;align-items:center;gap:5px}.rail{display:flex;width:100%;height:116px;align-items:flex-end;overflow:hidden;border-radius:6px 6px 0 0;background:repeating-linear-gradient(to bottom,#fff 0,#fff 27px,#edf1ed 28px,#fff 29px)}.rail i{display:block;width:100%;min-height:2px;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#65b8a8,#167f72)}.bar-day.latest .rail i{background:linear-gradient(180deg,#d9bd80,#a47b37)}.bar-day b{color:#53645e;font-size:10px}.bar-day small{color:#89948e;font-size:9px}.panel-foot{display:flex;justify-content:space-between;gap:10px;margin-top:13px;padding-top:11px;border-top:1px solid #edf0eb;color:#929c96;font-size:10px}.panel-foot a{color:#167f72;font-weight:700;text-decoration:none}.panel-foot span{display:flex;gap:5px;align-items:center}
    .finance{background:linear-gradient(145deg,#fff,#fbfaf6)}.finance-icon{display:grid;width:34px;height:34px;place-items:center;border-radius:10px;background:#f8f3e8;color:#a47b37}.finance>strong{display:block;margin:18px 0 6px;color:#1d3038;font-size:clamp(24px,2.5vw,33px);font-weight:800;letter-spacing:-.045em}.finance-caption{display:flex;gap:6px;align-items:center;color:#84918b;font-size:10px}.finance-caption .live-dot{width:6px;height:6px}.finance-link{display:flex;justify-content:space-between;margin-top:16px;padding:11px;border-radius:9px;background:#edf6f3;color:#167f72;font-size:11px;font-weight:750;text-decoration:none}.finance-note{display:flex;gap:6px;margin-top:11px;color:#929c96;font-size:9px;line-height:1.45}
    .attention-count{display:grid;min-width:28px;height:28px;place-items:center;padding:0 6px;border-radius:9px;background:#fbf3e5;color:#98702f;font-size:12px;font-weight:800}.queue{margin-top:10px}.queue>a{display:flex;gap:9px;align-items:center;padding:11px 0;border-bottom:1px solid #edf0eb;color:inherit;text-decoration:none}.queue>a:last-child{border-bottom:0}.queue>a>i{display:grid;width:30px;height:30px;place-items:center;border-radius:9px;background:#edf6f3;color:#167f72}.queue>a>span{display:block;min-width:0;flex:1}.queue b,.queue small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.queue b{color:#40504c;font-size:11px}.queue small{margin-top:3px;color:#929c96;font-size:10px}.queue>a>strong{color:#25363a;font-size:12px}.role-note{display:flex;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid #edf0eb;color:#929c96;font-size:10px}
    .distribution{display:grid;gap:13px;margin-top:17px}.distribution-row{display:grid;grid-template-columns:minmax(65px,.75fr) minmax(0,2fr) 25px;gap:9px;align-items:center}.distribution-row>span{overflow:hidden;color:#687872;font-size:11px;text-overflow:ellipsis;white-space:nowrap}.distribution-row>div{height:8px;overflow:hidden;border-radius:20px;background:#edf1ed}.distribution-row i{display:block;height:100%;border-radius:20px;background:linear-gradient(90deg,#167f72,#75b9a9)}.distribution-row>b{color:#40504c;font-size:11px;text-align:right}
    .records{display:grid;margin-top:10px}.record{display:flex;gap:9px;align-items:center;padding:10px 0;border-bottom:1px solid #edf0eb}.record:last-child{border:0}.avatar{display:grid;width:31px;height:31px;flex:none;place-items:center;border-radius:50%;background:#edf6f3;color:#167f72;font-size:11px;font-weight:800}.mini-icon{display:grid;width:30px;height:30px;flex:none;place-items:center;border-radius:9px;background:#edf6f3;color:#167f72}.mini-icon.gold{background:#f8f3e8;color:#a47b37}.record-copy{display:block;min-width:0;flex:1}.record-copy b,.record-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.record-copy b{color:#40504c;font-size:11px}.record-copy small{margin-top:3px;color:#929c96;font-size:10px}.record-status{flex:none;padding:5px 7px;border-radius:20px;background:#f1f4f1;color:#687772;font-size:9px;font-weight:750}.record-status.confirmed{background:#eaf5ef;color:#267653}.record-status.rejected{background:#fff1ed;color:#b54736}.lower-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    .availability{display:grid;margin-top:10px}.availability>div{display:grid;grid-template-columns:1fr auto;gap:4px;padding:9px 0;border-bottom:1px solid #edf0eb}.availability>div:last-child{border:0}.availability span{color:#61716b;font-size:11px}.availability b{color:#267653;font-size:11px}.availability small{grid-column:1/-1;overflow:hidden;color:#9aa39e;font-size:10px;text-overflow:ellipsis;white-space:nowrap}.shortcuts{display:grid;margin-top:8px}.shortcuts a{display:flex;gap:9px;align-items:center;padding:10px 0;border-bottom:1px solid #edf0eb;color:#52615c;font-size:11px;font-weight:650;text-decoration:none}.shortcuts a:last-child{border:0}.shortcuts a>i:first-child{color:#167f72}.shortcuts a>i:last-child{margin-left:auto;color:#aab4ae;font-size:10px}
    .empty{display:flex;min-height:120px;align-items:center;justify-content:center;flex-direction:column;text-align:center;color:#84918c}.empty>i{display:grid;width:34px;height:34px;place-items:center;border-radius:10px;background:#f0f5f2}.empty b{margin-top:8px;color:#40504c;font-size:12px}.empty small{margin-top:4px;font-size:10px}.empty.compact{min-height:75px}.chart-skeleton,.skeleton-lines{display:grid;gap:10px}.chart-skeleton{height:155px;grid-template-columns:repeat(7,1fr);align-items:end;padding:10px 0}.chart-skeleton span{height:45%;background:#edf1ed;border-radius:5px 5px 0 0}.chart-skeleton span:nth-child(2n){height:70%}.skeleton-lines{margin-top:14px}.skeleton-lines span{height:27px;border-radius:7px;background:#f0f3f0}.inline-error{margin-top:8px;color:#b42318;font-size:11px}
    @media(max-width:1180px){.kpi-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.content-grid{grid-template-columns:minmax(0,1.4fr) minmax(255px,.85fr)}}@media(max-width:900px){.content-grid{grid-template-columns:1fr}.side-column{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:680px){.hero{flex-direction:column}.hero-actions{width:100%;justify-content:space-between}.kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.kpi-card{min-height:128px;padding:13px}.kpi-card>strong{font-size:21px}.section-heading{align-items:flex-start;flex-direction:column}.side-column,.lower-grid{grid-template-columns:1fr}.panel{padding:15px}.attendance-highlight{align-items:flex-start;flex-direction:column}.panel-foot{align-items:flex-start;flex-direction:column}}@media(max-width:380px){.kpi-card{padding:10px}.kpi-card>strong{font-size:19px}.bars{gap:4px}.bar-day small{font-size:8px}}@media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;scroll-behavior:auto!important}}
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
