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
    <div class="ep-dashboard">
      <section class="ep-welcome">
        <div class="ep-welcome-copy">
          <span class="ep-eyebrow"><i class="pi pi-sparkles"></i> SCHOOL WORKSPACE · {{ ctx.context()?.academicYearName || 'ACADEMIC YEAR' }}</span>
          <h1>Good {{ greeting }}, {{ user()?.firstName || 'there' }} <span>👋</span></h1>
          <p>{{ ctx.context()?.schoolName || 'Your school' }} <span class="ep-dot">·</span> {{ todayLabel }}</p>
        </div>
        <div class="ep-welcome-actions">
          <button class="ep-button ep-button-light" type="button" (click)="loadDashboard()" [disabled]="loading()"><i class="pi pi-refresh"></i> Refresh</button>
          <button class="ep-button ep-button-primary" type="button" (click)="exportReport()"><i class="pi pi-download"></i> Export summary</button>
        </div>
      </section>

      @if (error()) {
        <div class="ep-error" role="alert"><i class="pi pi-exclamation-circle"></i><span>{{ error() }}</span><button type="button" (click)="loadDashboard()">Try again</button></div>
      }

      <section class="ep-kpis" aria-label="School performance" [attr.aria-busy]="loading()">
        @for (stat of stats(); track stat.label; let i = $index) {
          <a class="ep-kpi" [routerLink]="stat.link || '/dashboard'">
            <div class="ep-kpi-top"><span>{{ stat.label }}</span><i [class]="i===0?'pi pi-users':i===1?'pi pi-graduation-cap':i===2?'pi pi-calendar-check':'pi pi-wallet'" [class.kpi-teal]="i===0" [class.kpi-blue]="i===1" [class.kpi-gold]="i===2" [class.kpi-violet]="i===3"></i></div>
            <strong>{{ loading() ? '—' : stat.value }}</strong>
            <small>{{ stat.sub }}</small>
          </a>
        }
      </section>

      <div class="ep-section-title"><div><span class="ep-overline">SCHOOL PULSE</span><h2>Today at a glance</h2></div><span class="ep-live"><i></i> Live school data</span></div>

      <section class="ep-main-grid">
        <article class="ep-panel ep-attendance-panel">
          <div class="ep-panel-heading"><div><span class="ep-overline">ATTENDANCE</span><h3>Weekly attendance trend</h3><p>Daily attendance from the latest available school sessions.</p></div><a routerLink="/attendance">View register <i class="pi pi-arrow-up-right"></i></a></div>
          @if (loading()) {
            <div class="ep-loading"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
          } @else if (attendanceTrend().length) {
            <div class="ep-chart">
              <div class="ep-ylabels"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div>
              <div class="ep-chart-area">
                <div class="ep-gridlines"><i></i><i></i><i></i><i></i><i></i></div>
                <div class="ep-bars" [style.grid-template-columns]="'repeat('+attendanceTrend().length+',minmax(0,1fr))'">
                  @for (point of attendanceTrend(); track point.date) {
                    <div class="ep-bar-column" [attr.title]="(point.date | date:'EEE, d MMM') + ': ' + point.pct + '%'">
                      <strong>{{ point.pct }}%</strong><div class="ep-bar-track"><i [style.height.%]="point.pct"></i></div><small>{{ point.date | date:'EEE' }}</small>
                    </div>
                  }
                </div>
              </div>
            </div>
          } @else {
            <div class="ep-empty"><i class="pi pi-chart-bar"></i><strong>No attendance trend yet</strong><span>Attendance data will appear after registers are submitted.</span></div>
          }
          <div class="ep-panel-foot"><span><i class="pi pi-info-circle"></i> Based on recorded attendance sessions</span><span class="ep-register-status" [class.pending]="!attendanceMarked()"><i [class]="attendanceMarked()?'pi pi-check-circle':'pi pi-clock'"></i>{{ attendanceMarked()?'Today’s register recorded':'Today’s register pending' }}</span></div>
        </article>

        <article class="ep-panel ep-ring-panel">
          <div class="ep-panel-heading"><div><span class="ep-overline">TODAY’S REGISTER</span><h3>Attendance overview</h3><p>Student attendance breakdown.</p></div><a routerLink="/attendance">Details <i class="pi pi-arrow-up-right"></i></a></div>
          <div class="ep-ring-content">
            <div class="ep-ring" [style.background]="attendanceRingBackground()"><div><strong>{{ loading()?'—':(attendanceMarked()?attendancePct()+'%':'—') }}</strong><small>Present today</small></div></div>
            <div class="ep-legend">
              <div><i class="present"></i><span>Present</span><b>{{ presentCount() }}</b></div>
              <div><i class="late"></i><span>Late</span><b>{{ lateCount() }}</b></div>
              <div><i class="absent"></i><span>Absent</span><b>{{ absentCount() }}</b></div>
              <div><i class="unmarked"></i><span>Not marked</span><b>{{ notMarkedCount() }}</b></div>
            </div>
          </div>
          <div class="ep-attendance-note"><i class="pi pi-shield"></i> Figures reflect submitted school records.</div>
        </article>
      </section>

      <section class="ep-lower-grid">
        <article class="ep-panel ep-admissions">
          <div class="ep-panel-heading"><div><span class="ep-overline">ADMISSIONS OFFICE</span><h3>Recent registrations</h3><p>Latest applications received by your school.</p></div><a routerLink="/admissions">View all <i class="pi pi-arrow-up-right"></i></a></div>
          @if (recentAdmissions().length) {
            <div class="ep-admission-list">
              @for (item of recentAdmissions(); track item.code) {
                <div class="ep-admission-row"><span class="ep-person-avatar">{{ getInitials(item.name) }}</span><span class="ep-person"><b>{{ item.name }}</b><small>{{ item.code }} · {{ item.grade }}</small></span><span class="ep-date">{{ item.date }}</span><span class="ep-status" [class.approved]="item.status==='approved'" [class.review]="item.status==='review'">{{ item.status==='approved'?'Approved':item.status==='review'?'Review':'New' }}</span></div>
              }
            </div>
          } @else {
            <div class="ep-empty ep-empty-compact"><i class="pi pi-inbox"></i><strong>No recent registrations</strong><span>New applications will appear here.</span></div>
          }
        </article>

        <article class="ep-panel ep-followup">
          <div class="ep-panel-heading"><div><span class="ep-overline">ADMISSIONS PIPELINE</span><h3>Enquiry follow-up</h3><p>Keep prospective families moving forward.</p></div><a routerLink="/enquiries">Open desk <i class="pi pi-arrow-up-right"></i></a></div>
          <div class="ep-enquiry-stats">
            <a routerLink="/enquiries"><span class="ep-enquiry-icon teal"><i class="pi pi-inbox"></i></span><span><small>New enquiries</small><b>{{ loading()?'—':enquiryNew() }}</b></span><i class="pi pi-arrow-up-right"></i></a>
            <a routerLink="/enquiries"><span class="ep-enquiry-icon gold"><i class="pi pi-clock"></i></span><span><small>Open enquiries</small><b>{{ loading()?'—':enquiryOpen() }}</b></span><i class="pi pi-arrow-up-right"></i></a>
          </div>
          <a class="ep-followup-cta" routerLink="/enquiries">Manage admissions enquiries <i class="pi pi-arrow-right"></i></a>
        </article>
      </section>

      <section class="ep-quick-section">
        <div class="ep-section-title"><div><span class="ep-overline">SHORTCUTS</span><h2>Everyday actions</h2></div></div>
        <div class="ep-quick-grid">
          <a routerLink="/students"><i class="pi pi-users"></i><span><b>Students</b><small>Open student directory</small></span><i class="pi pi-arrow-up-right"></i></a>
          <a routerLink="/staff"><i class="pi pi-id-card"></i><span><b>Staff & HR</b><small>Manage school staff</small></span><i class="pi pi-arrow-up-right"></i></a>
          <a routerLink="/attendance"><i class="pi pi-calendar-check"></i><span><b>Attendance</b><small>Open attendance register</small></span><i class="pi pi-arrow-up-right"></i></a>
          <a routerLink="/fees"><i class="pi pi-wallet"></i><span><b>Fees & finance</b><small>Review fee collection</small></span><i class="pi pi-arrow-up-right"></i></a>
        </div>
      </section>
      <footer class="ep-footer">EdPulse School Management <span>·</span> {{ ctx.context()?.schoolName || 'School workspace' }}</footer>
    </div>
    `,
  styles: [`
    :host{display:block;min-width:0;color:#182536}
    .ep-dashboard{--ep-navy:#14263f;--ep-teal:#139b88;--ep-muted:#758196;--ep-line:#e8edf2;--ep-bg:#f5f7f9;width:100%;max-width:1680px;margin:0 auto;padding:2px 0 24px}
    .ep-welcome{display:flex;justify-content:space-between;align-items:center;gap:24px;margin:0 0 22px;padding:24px 26px;border:1px solid #e8edf0;border-radius:16px;background:linear-gradient(115deg,#fff 0%,#fbfdfc 68%,#eef8f5 100%);box-shadow:0 5px 20px rgba(20,38,63,.035)}
    .ep-eyebrow,.ep-overline{display:block;color:#8490a0;font-size:9px;font-weight:800;letter-spacing:.13em}
    .ep-eyebrow{display:flex;align-items:center;gap:8px;color:#168e80}
    .ep-welcome h1{margin:9px 0 5px;color:#17263a;font-size:clamp(25px,2.4vw,33px);font-weight:760;letter-spacing:-.045em}
    .ep-welcome h1 span{font-size:.82em}
    .ep-welcome p{margin:0;color:#7c8796;font-size:12px}.ep-dot{padding:0 5px;color:#c0c8d1}
    .ep-welcome-actions{display:flex;gap:9px;flex-wrap:wrap}
    .ep-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:39px;padding:0 14px;border:1px solid #e2e8ed;border-radius:9px;background:white;color:#34445a;font-size:11px;font-weight:700;cursor:pointer}
    .ep-button:disabled{opacity:.55;cursor:wait}.ep-button-primary{border-color:#118e80;background:#118e80;color:white;box-shadow:0 5px 12px rgba(17,142,128,.16)}.ep-button-primary:hover{background:#0d786e}
    .ep-error{display:flex;align-items:center;gap:10px;margin-bottom:16px;padding:12px 14px;border:1px solid #f2d1cd;border-radius:10px;background:#fff7f5;color:#a13e35;font-size:12px}.ep-error button{margin-left:auto;border:0;background:transparent;color:inherit;font-weight:750;cursor:pointer}
    .ep-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-bottom:26px}
    .ep-kpi{display:block;min-width:0;padding:17px 18px 16px;border:1px solid var(--ep-line);border-radius:13px;background:#fff;color:inherit;text-decoration:none;box-shadow:0 3px 12px rgba(20,38,63,.035);transition:transform .16s ease,box-shadow .16s ease}
    .ep-kpi:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(20,38,63,.08)}
    .ep-kpi-top{display:flex;justify-content:space-between;align-items:center;gap:8px;color:#687589;font-size:10px;font-weight:700}.ep-kpi-top>i{display:grid;width:34px;height:34px;place-items:center;border-radius:10px;background:#eaf7f4;color:#139b88;font-size:14px}.ep-kpi-top>i.kpi-blue{background:#eef3fb;color:#5375ae}.ep-kpi-top>i.kpi-gold{background:#fbf4e7;color:#b88b38}.ep-kpi-top>i.kpi-violet{background:#f3effa;color:#8a70b6}
    .ep-kpi>strong{display:block;margin:8px 0 3px;color:#17263a;font-size:26px;font-weight:780;letter-spacing:-.04em;font-variant-numeric:tabular-nums}.ep-kpi>small{display:block;overflow:hidden;color:#8b96a4;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
    .ep-section-title{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin:0 0 13px}.ep-section-title h2{margin:4px 0 0;color:#1c2c40;font-size:17px;font-weight:760;letter-spacing:-.025em}
    .ep-live{display:flex;align-items:center;gap:7px;color:#738195;font-size:10px}.ep-live i{width:7px;height:7px;border-radius:50%;background:#16a085;box-shadow:0 0 0 3px #e3f5ef}
    .ep-main-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(310px,.9fr);gap:14px;align-items:stretch}
    .ep-lower-grid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(290px,.9fr);gap:14px;margin-top:14px}
    .ep-panel{min-width:0;padding:19px;border:1px solid var(--ep-line);border-radius:13px;background:#fff;box-shadow:0 3px 12px rgba(20,38,63,.035)}
    .ep-panel-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.ep-panel-heading h3{margin:5px 0 0;color:#1d2c40;font-size:14px;font-weight:760;letter-spacing:-.02em}.ep-panel-heading p{margin:5px 0 0;color:#8792a0;font-size:10px;line-height:1.5}.ep-panel-heading>a{flex:none;color:#168e80;font-size:10px;font-weight:750;text-decoration:none}.ep-panel-heading>a i{margin-left:4px;font-size:9px}
    .ep-chart{display:grid;grid-template-columns:36px minmax(0,1fr);gap:10px;height:220px;margin-top:22px}.ep-ylabels{display:flex;flex-direction:column;justify-content:space-between;padding-bottom:23px;color:#9aa4b0;font-size:9px;text-align:right}.ep-chart-area{position:relative;min-width:0}.ep-gridlines{position:absolute;inset:0 0 22px;display:flex;flex-direction:column;justify-content:space-between}.ep-gridlines i{border-top:1px dashed #edf0f3}.ep-bars{position:relative;z-index:1;display:grid;gap:8px;height:100%}.ep-bar-column{display:flex;min-width:0;align-items:center;flex-direction:column;justify-content:flex-end;gap:5px}.ep-bar-column>strong{color:#788597;font-size:9px;font-weight:700}.ep-bar-track{display:flex;width:min(34px,70%);height:calc(100% - 48px);align-items:flex-end;overflow:hidden;border-radius:6px 6px 2px 2px;background:#f0f5f4}.ep-bar-track i{display:block;width:100%;min-height:2px;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,#20ad98,#118778);transition:height .3s ease}.ep-bar-column small{color:#8490a0;font-size:9px}
    .ep-loading{display:flex;align-items:flex-end;gap:14px;height:210px;padding:20px 6%}.ep-loading span{flex:1;height:65%;border-radius:6px 6px 0 0;background:linear-gradient(90deg,#f0f3f5,#e7ecef,#f0f3f5);background-size:200% 100%;animation:ep-shimmer 1.2s infinite}.ep-loading span:nth-child(2n){height:82%}.ep-loading span:nth-child(3n){height:55%}@keyframes ep-shimmer{to{background-position:-200% 0}}
    .ep-panel-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px;padding-top:12px;border-top:1px solid #f0f2f4;color:#929ba7;font-size:9px}.ep-panel-foot>span{display:flex;align-items:center;gap:6px}.ep-register-status{color:#138b72!important}.ep-register-status.pending{color:#ad8135!important}
    .ep-ring-content{display:flex;align-items:center;justify-content:space-around;gap:14px;padding:23px 3px 16px}.ep-ring{display:grid;width:158px;height:158px;flex:none;place-items:center;border-radius:50%;position:relative}.ep-ring:before{content:"";position:absolute;inset:13px;border-radius:50%;background:#fff}.ep-ring>div{position:relative;z-index:1;text-align:center}.ep-ring strong{display:block;color:#1b2c40;font-size:25px;font-weight:780;letter-spacing:-.04em}.ep-ring small{display:block;margin-top:3px;color:#8792a0;font-size:10px}.ep-legend{display:grid;gap:12px;min-width:110px}.ep-legend>div{display:grid;grid-template-columns:9px 1fr auto;align-items:center;gap:7px;color:#7b8796;font-size:10px}.ep-legend i{width:8px;height:8px;border-radius:50%}.ep-legend i.present{background:#18a184}.ep-legend i.late{background:#e0ad4d}.ep-legend i.absent{background:#294768}.ep-legend i.unmarked{background:#e8edf1}.ep-legend b{color:#26364a;font-size:11px}.ep-attendance-note{padding-top:11px;border-top:1px solid #f0f2f4;color:#929ba7;font-size:9px}.ep-attendance-note i{margin-right:6px;color:#159b87}
    .ep-admission-list{margin-top:13px}.ep-admission-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #f0f2f4}.ep-admission-row:last-child{border-bottom:0}.ep-person-avatar{display:grid;width:32px;height:32px;flex:none;place-items:center;border-radius:10px;background:#edf6f4;color:#168e80;font-size:10px;font-weight:800}.ep-person{display:block;min-width:0;flex:1}.ep-person b,.ep-person small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ep-person b{color:#2b394c;font-size:10px}.ep-person small{margin-top:3px;color:#929ba7;font-size:9px}.ep-date{flex:none;color:#8c97a4;font-size:9px}.ep-status{padding:4px 7px;border-radius:20px;background:#eef5fb;color:#52749a;font-size:9px;font-weight:700}.ep-status.approved{background:#e9f7f0;color:#168466}.ep-status.review{background:#fff5e6;color:#a77728}
    .ep-enquiry-stats{display:grid;gap:10px;margin-top:17px}.ep-enquiry-stats>a{display:flex;align-items:center;gap:11px;padding:12px;border:1px solid #edf0f2;border-radius:10px;color:inherit;text-decoration:none}.ep-enquiry-stats>a:hover{border-color:#c8e7df;background:#fbfefd}.ep-enquiry-icon{display:grid;width:36px;height:36px;flex:none;place-items:center;border-radius:10px}.ep-enquiry-icon.teal{background:#e8f6f2;color:#159780}.ep-enquiry-icon.gold{background:#fbf3e5;color:#b98b3e}.ep-enquiry-stats>a>span:nth-child(2){display:grid;flex:1;gap:3px}.ep-enquiry-stats small{color:#8994a1;font-size:9px}.ep-enquiry-stats b{color:#24364a;font-size:20px}.ep-enquiry-stats>a>i{color:#9aa5b1;font-size:10px}.ep-followup-cta{display:flex;justify-content:space-between;align-items:center;margin-top:13px;padding:11px 12px;border-radius:9px;background:#f0f8f6;color:#147f70;font-size:10px;font-weight:750;text-decoration:none}
    .ep-empty{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:7px;min-height:170px;color:#8b96a3;text-align:center}.ep-empty>i{color:#9abeb5;font-size:22px}.ep-empty strong{color:#526174;font-size:11px}.ep-empty span{font-size:9px}.ep-empty-compact{min-height:125px}
    .ep-quick-section{margin-top:21px}.ep-quick-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px}.ep-quick-grid>a{display:flex;align-items:center;gap:10px;min-width:0;padding:13px;border:1px solid var(--ep-line);border-radius:11px;background:#fff;color:inherit;text-decoration:none}.ep-quick-grid>a>i:first-child{display:grid;width:34px;height:34px;flex:none;place-items:center;border-radius:9px;background:#eaf6f3;color:#168e80}.ep-quick-grid>a>span{display:grid;min-width:0;flex:1;gap:3px}.ep-quick-grid b{color:#344256;font-size:10px}.ep-quick-grid small{overflow:hidden;color:#929ba7;font-size:9px;text-overflow:ellipsis;white-space:nowrap}.ep-quick-grid>a>i:last-child{color:#a4adb7;font-size:9px}
    .ep-footer{padding:19px 0 0;color:#9aa3ad;font-size:9px;text-align:center}.ep-footer span{padding:0 5px}
    @media(max-width:1100px){.ep-main-grid,.ep-lower-grid{grid-template-columns:minmax(0,1fr)}.ep-ring-content{justify-content:flex-start;gap:40px}}
    @media(max-width:760px){.ep-dashboard{padding-top:0}.ep-welcome{align-items:flex-start;flex-direction:column;padding:19px}.ep-welcome-actions{width:100%}.ep-button{flex:1}.ep-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.ep-kpi{padding:13px}.ep-kpi>strong{font-size:22px}.ep-panel{padding:15px}.ep-quick-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:430px){.ep-kpi-top{font-size:9px}.ep-kpi-top>i{width:29px;height:29px}.ep-kpi>strong{font-size:19px}.ep-ring-content{gap:14px}.ep-ring{width:126px;height:126px}.ep-ring:before{inset:10px}.ep-ring strong{font-size:21px}.ep-legend{gap:9px;min-width:96px}.ep-panel-foot{align-items:flex-start;flex-direction:column}.ep-admission-row{gap:7px}.ep-date{display:none}.ep-status{font-size:8px}.ep-quick-grid>a{padding:10px}.ep-quick-grid small{font-size:8px}}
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