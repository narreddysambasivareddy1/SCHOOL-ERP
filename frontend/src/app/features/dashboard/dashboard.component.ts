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
  trend?: string | null;
  trendUp?: boolean;
  bar?: number | null;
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
    <div class="dx">
      <header class="dx-head">
        <div class="dx-hl">
          <h1>Welcome back, {{ welcomeName }}</h1>
          <p>Here's what's happening at {{ ctx.context()?.schoolName || 'your school' }}</p>
        </div>
        <div class="dx-headr">
          <span class="dx-date-chip"><i class="pi pi-calendar"></i> {{ shortDate }}</span>
          <a class="dx-cal" routerLink="/calendar">View calendar <i class="pi pi-arrow-right"></i></a>
        </div>
      </header>

      @if (error()) {
        <div class="dx-error" role="alert"><i class="pi pi-exclamation-circle"></i>{{ error() }}</div>
      }

      <section class="dx-tiles" [attr.aria-busy]="loading()">
        @for (stat of stats(); track stat.label; let i = $index) {
          @if (stat.link) {
            <a [class]="'dx-tile c' + i" [routerLink]="stat.link">
              <span class="dx-ic"><i [class]="stat.icon"></i></span>
              <strong [class.long]="stat.value.length > 9">{{ loading() ? '—' : stat.value }}</strong>
              <span class="dx-lab">{{ stat.label }}</span>
              <span class="dx-subrow"><small>{{ stat.detail }}</small>@if (stat.trend) { <em class="dx-trend" [class.down]="!stat.trendUp">{{ shortTrend(stat.trend) }}</em> }</span>
              <span class="dx-meter" [class.none]="stat.bar == null || loading()"><i [style.width.%]="stat.bar ?? 0"></i></span>
            </a>
          } @else {
            <article [class]="'dx-tile c' + i">
              <span class="dx-ic"><i [class]="stat.icon"></i></span>
              <strong [class.long]="stat.value.length > 9">{{ loading() ? '—' : stat.value }}</strong>
              <span class="dx-lab">{{ stat.label }}</span>
              <span class="dx-subrow"><small>{{ stat.detail }}</small>@if (stat.trend) { <em class="dx-trend" [class.down]="!stat.trendUp">{{ shortTrend(stat.trend) }}</em> }</span>
              <span class="dx-meter" [class.none]="stat.bar == null || loading()"><i [style.width.%]="stat.bar ?? 0"></i></span>
            </article>
          }
        }
      </section>

      <div class="dx-grid">
        <div class="dx-main">
          <div class="dx-three">
            @if (canSeeAnalytics) {
              <section class="dx-panel">
                <div class="dx-ph"><h2><i class="pi pi-chart-pie"></i> Student distribution</h2><a routerLink="/students">Directory <i class="pi pi-arrow-right"></i></a></div>
                @if (distributionLoading()) {
                  <div class="dx-skel"><span></span><span></span><span></span></div>
                } @else if (distribution().length) {
                  <div class="dx-donut-wrap">
                    <div class="dx-donut" [style.background]="donutBackground()" role="img" [attr.aria-label]="distributionTotal() + ' active students by class'">
                      <div><strong>{{ distributionTotal() | number }}</strong><small>Total students</small></div>
                    </div>
                    <ul class="dx-legend">
                      @for (item of distribution(); track item.label; let i = $index) {
                        <li [title]="item.count + ' students'"><i [style.background]="palette[i % palette.length]"></i><span>{{ item.label }}</span><b>{{ item.pct }}%</b></li>
                      }
                    </ul>
                  </div>
                } @else {
                  <div class="dx-empty"><i class="pi pi-users"></i><b>No active enrolments</b><small>Class totals appear when students are enrolled.</small></div>
                }
                @if (distributionError()) { <div class="dx-inline-error" role="alert">{{ distributionError() }}</div> }
              </section>
            }

            <section class="dx-panel">
              <div class="dx-ph"><h2><i class="pi pi-chart-line"></i> Attendance overview</h2><a routerLink="/attendance">Attendance <i class="pi pi-arrow-right"></i></a></div>
              @if (loading()) {
                <div class="dx-skel"><span></span><span></span><span></span></div>
              } @else {
                <div class="dx-att">
                  <div class="dx-att-chart">
                    @if (attendanceTrend().length > 1) {
                     <div class="dx-plot">
                      <div class="dx-y"><span>100%</span><span>50%</span><span>0%</span></div>
                      <div class="dx-svgwrap">
                      <svg viewBox="0 0 300 110" preserveAspectRatio="none" role="img" [attr.aria-label]="'Attendance percentage over the last ' + attendanceTrend().length + ' days'">
                        <line x1="0" y1="5" x2="300" y2="5" class="grid"/><line x1="0" y1="55" x2="300" y2="55" class="grid"/><line x1="0" y1="105" x2="300" y2="105" class="grid"/>
                        <polygon [attr.points]="trendArea()" class="area"/>
                        <polyline [attr.points]="trendLine()" class="line"/>
                      </svg>
                      @for (d of trendDots(); track $index) { <i class="dx-pt" [style.left.%]="d.l" [style.top.%]="d.t"></i> }
                      </div>
                     </div>
                      <div class="dx-att-x">
                        @for (d of trendLabels(); track d) { <span>{{ d | date:'d MMM' }}</span> }
                      </div>
                    } @else {
                      <div class="dx-empty"><i class="pi pi-chart-line"></i><b>No attendance trend yet</b><small>Submitted registers will appear here.</small></div>
                    }
                  </div>
                  <div class="dx-ring" [style.--p]="ringPct()">
                    <div><strong>{{ ringLabel() }}</strong><small>{{ ringCaption() }}</small></div>
                  </div>
                </div>
                @if (attendanceMarked() && attendanceBreakdownAvailable()) {
                  <div class="dx-break">
                    <span><i style="background:#059669"></i>Present <b>{{ attendanceBreakdown().present }}</b></span>
                    <span><i style="background:#d97706"></i>Late <b>{{ attendanceBreakdown().late }}</b></span>
                    <span><i style="background:#dc2626"></i>Absent <b>{{ attendanceBreakdown().absent }}</b></span>
                    <span><i style="background:#2563eb"></i>Leave <b>{{ attendanceBreakdown().leave }}</b></span>
                  </div>
                }
                @if (weekend) {
                  <div class="dx-regs"><span class="dx-pill ok">Weekend · no registers due today</span></div>
                }
                @if (!weekend && registers(); as r) {
                  <div class="dx-regs">
                    <span class="dx-pill" [class.ok]="r.total > 0 && r.marked >= r.total">{{ r.marked }} of {{ r.total }} registers submitted</span>
                    @for (b of r.pending.slice(0, 6); track b.sectionId) { <a routerLink="/attendance" class="dx-chip">{{ b.className }} · {{ b.sectionName }}</a> }
                    @if (r.pending.length > 6) { <a routerLink="/attendance" class="dx-chip more">+{{ r.pending.length - 6 }} more</a> }
                  </div>
                }
              }
            </section>

            @if (!loading()) {
              <section class="dx-panel">
                <div class="dx-ph"><h2><i class="pi pi-wallet"></i> Finance overview</h2><a routerLink="/fees">Fees <i class="pi pi-arrow-right"></i></a></div>
                @if (feeScheduledYear() > 0 || feeThisMonth() > 0) {
                  <div class="dx-fin-top">
                    <strong>{{ locale.formatMoney(feeThisMonth()) }}</strong>
                    @if (feeGrowthText()) { <em class="dx-trend" [class.down]="!feeGrowthUp()">{{ feeGrowthText() }}</em> }
                  </div>
                  <small class="dx-fin-sub">Fees collected this month</small>
                  <div class="dx-bars" role="img" aria-label="Fees collected in each of the last six months">
                    @for (m of feeMonthly(); track m.month) {
                      <div class="dx-bar-col"><i [style.height.%]="barHeight(m.amount)" [title]="m.month + ': ' + locale.formatMoney(m.amount)"></i><span>{{ m.month }}</span></div>
                    }
                  </div>
                  <div class="dx-fin-foot">
                    <span><b>{{ locale.formatMoney(feeScheduledYear()) }}</b><small>Target (year)</small></span>
                    <span><b>{{ locale.formatMoney(feePaidYear()) }}</b><small>Collected</small></span>
                    <span><b>{{ locale.formatMoney(feePendingYear()) }}</b><small>Pending</small></span>
                  </div>
                } @else {
                  <div class="dx-empty"><i class="pi pi-wallet"></i><b>No fee data yet</b><small>Add a fee structure and record receipts to see the position.</small></div>
                }
              </section>
            }
          </div>

          <div class="dx-four">
            <section class="dx-panel">
              <div class="dx-ph"><h2><i class="pi pi-calendar"></i> Upcoming events</h2><a routerLink="/calendar">View all <i class="pi pi-arrow-right"></i></a></div>
              @if (eventsLoading()) {
                <div class="dx-skel"><span></span><span></span></div>
              } @else if (events().length) {
                @for (e of events(); track e.id) {
                  <div class="dx-row">
                    <span class="dx-date"><b>{{ e.eventDate | date:'d' }}</b><small>{{ e.eventDate | date:'MMM' }}</small></span>
                    <span class="dx-rt"><b>{{ e.title }}</b><small>{{ e.kind || 'Event' }}</small></span>
                  </div>
                }
              } @else {
                <div class="dx-empty"><i class="pi pi-calendar"></i><b>No upcoming events</b><small>Add events in the school calendar.</small></div>
              }
            </section>

            <section class="dx-panel">
              <div class="dx-ph"><h2><i class="pi pi-file-edit"></i> Upcoming examinations</h2><a routerLink="/examinations">View all <i class="pi pi-arrow-right"></i></a></div>
              @if (examLoading()) {
                <div class="dx-skel"><span></span><span></span></div>
              } @else if (examinations().length) {
                @for (exam of examinations().slice(0, 4); track exam.id) {
                  <div class="dx-row">
                    <span class="dx-bar" [class.live]="exam.isPublished"></span>
                    <span class="dx-rt"><b>{{ exam.name }}</b><small>{{ exam.term || 'Assessment' }}</small></span>
                    <span class="dx-tag" [class.live]="exam.isPublished">{{ exam.isPublished ? 'Published' : 'Draft' }}</span>
                  </div>
                }
              } @else {
                <div class="dx-empty"><i class="pi pi-file-edit"></i><b>No examinations</b></div>
              }
              @if (examError()) { <div class="dx-inline-error" role="alert">{{ examError() }}</div> }
            </section>

            @if (canCreateAdmission) {
              <section class="dx-panel">
                <div class="dx-ph"><h2><i class="pi pi-id-card"></i> Recent registrations</h2><a routerLink="/registrations">View all <i class="pi pi-arrow-right"></i></a></div>
                @if (admissionsLoading()) {
                  <div class="dx-skel"><span></span><span></span></div>
                } @else if (recentAdmissions().length) {
                  @for (row of recentAdmissions().slice(0, 4); track row.id) {
                    <div class="dx-row">
                      <span class="dx-av">{{ admissionInitials(row) }}</span>
                      <span class="dx-rt"><b>{{ row.firstName }} {{ row.lastName }}</b><small>{{ row.registrationNumber }}</small></span>
                      <span class="dx-tag" [class.live]="row.status === 'Confirmed'" [class.bad]="row.status === 'Rejected'">{{ row.status || 'Registered' }}</span>
                    </div>
                  }
                } @else {
                  <div class="dx-empty"><i class="pi pi-id-card"></i><b>No recent registrations</b></div>
                }
                @if (admissionsError()) { <div class="dx-inline-error" role="alert">{{ admissionsError() }}</div> }
              </section>
            }

          </div>

          <div class="dx-two">
            @if (canSeeAudit) {
              <section class="dx-panel">
                <div class="dx-ph"><h2><i class="pi pi-history"></i> Recent activity</h2><a routerLink="/audit">View all <i class="pi pi-arrow-right"></i></a></div>
                @if (activityLoading()) {
                  <div class="dx-skel"><span></span><span></span></div>
                } @else if (recentActivity().length) {
                  @for (item of recentActivity().slice(0, 5); track item.id; let i = $index) {
                    <div class="dx-row" [title]="item.actor">
                      <span class="dx-dot" [style.background]="activityColors[i % activityColors.length]"></span>
                      <span class="dx-rt"><b>{{ humanize(item.action) }} · {{ humanize(item.entityType) }}</b></span>
                      <small class="dx-when">{{ ago(item.occurredAt) }}</small>
                    </div>
                  }
                } @else {
                  <div class="dx-empty"><i class="pi pi-history"></i><b>No recent activity</b></div>
                }
                @if (activityError()) { <div class="dx-inline-error" role="alert">{{ activityError() }}</div> }
              </section>
            }

            <section class="dx-panel dx-attn">
              <div class="dx-ph"><h2><i class="pi pi-exclamation-circle" style="color:#dc2626"></i> Needs attention</h2></div>
              @if (canCreateAdmission && enquiryNew() > 0) {
                <a class="dx-need" routerLink="/enquiries"><i class="pi pi-inbox" style="color:#2563eb"></i><span><b>{{ enquiryNew() }}</b> new {{ enquiryNew() === 1 ? 'enquiry' : 'enquiries' }} · {{ enquiryOpen() }} open</span><i class="pi pi-angle-right go"></i></a>
              }
              @if (!weekend && registers(); as r) {
                @if (r.pending.length > 0) {
                  <a class="dx-need" routerLink="/attendance"><i class="pi pi-check-square" style="color:#d97706"></i><span><b>{{ r.pending.length }}</b> of {{ r.total }} class registers not submitted today</span><i class="pi pi-angle-right go"></i></a>
                }
              }
              @if (!loading() && lowAttendanceStudents() > 0) {
                <a class="dx-need" routerLink="/attendance"><i class="pi pi-exclamation-triangle" style="color:#f59e0b"></i><span><b>{{ lowAttendanceStudents() }}</b> students have low attendance (&lt; 75%)</span><i class="pi pi-angle-right go"></i></a>
              }
              @if (!loading() && feePendingStudents() > 0) {
                <a class="dx-need" routerLink="/fees"><i class="pi pi-wallet" style="color:#dc2626"></i><span><b>{{ feePendingStudents() }}</b> students have fees outstanding</span><i class="pi pi-angle-right go"></i></a>
              }
              @if (canSeeAcademicOps && !opsLoading() && (ops()?.openSubstitutions ?? 0) > 0) {
                <a class="dx-need" routerLink="/substitutions"><i class="pi pi-users" style="color:#7c3aed"></i><span><b>{{ ops()?.openSubstitutions }}</b> periods need cover · {{ ops()?.onLeave ?? 0 }} staff on leave</span><i class="pi pi-angle-right go"></i></a>
              }
              @if (canSeeDiaryCompliance && !diaryLoading() && diaryPending() > 0) {
                <a class="dx-need" routerLink="/diary"><i class="pi pi-book" style="color:#0d9488"></i><span><b>{{ diaryPending() }}</b> class diaries pending today</span><i class="pi pi-angle-right go"></i></a>
              }
              @if (!loading() && attentionCount() === 0) {
                <div class="dx-empty"><i class="pi pi-check-circle"></i><b>All clear</b><small>Nothing needs attention right now.</small></div>
              }
              @if (opsError()) { <div class="dx-inline-error" role="alert">{{ opsError() }}</div> }
              @if (diaryError()) { <div class="dx-inline-error" role="alert">{{ diaryError() }}</div> }
            </section>

            <section class="dx-promo">
              <h2>Excellence in Education</h2>
              <p>Together for a brighter future</p>
              @if (canSeeAnalytics) { <a routerLink="/analytics">View analytics <i class="pi pi-arrow-right"></i></a> }
            </section>
          </div>
        </div>

        <aside class="dx-side">
        <section class="dx-panel dx-quick">
          <div class="dx-qh"><i class="pi pi-bolt"></i> Quick access</div>
          @if (canSeeStudents) { <a routerLink="/students"><i class="pi pi-users"></i> Students</a> }
          @if (canSeeStaff) { <a routerLink="/staff"><i class="pi pi-id-card"></i> Staff</a> }
          @if (canSeeTimetable) { <a routerLink="/timetable"><i class="pi pi-table"></i> Timetable</a> }
          @if (canCreateAdmission) { <a routerLink="/admissions"><i class="pi pi-user-plus"></i> New admission</a> }
          <a routerLink="/fees"><i class="pi pi-wallet"></i> Fees</a>
          <a routerLink="/attendance"><i class="pi pi-check-square"></i> Attendance</a>
          @if (canSeeAnalytics) { <a routerLink="/analytics"><i class="pi pi-chart-bar"></i> Analytics</a> }
          </section>

        @if (canSeeAnnouncements) {
          <section class="dx-panel dx-ann">
            <div class="dx-ph"><h2><i class="pi pi-megaphone"></i> Announcements</h2><a routerLink="/communications">View all <i class="pi pi-arrow-right"></i></a></div>
            @if (announcementsLoading()) {
              <div class="dx-skel"><span></span><span></span></div>
            } @else if (announcements().length) {
              @for (item of announcements().slice(0, 4); track item.id) {
                <div class="dx-row">
                  <span class="dx-dot"></span>
                  <span class="dx-rt"><b>{{ item.title }}</b><small>{{ item.publishedAt | date:'d MMM yyyy' }} · {{ item.audience }}</small></span>
                </div>
              }
            } @else {
              <div class="dx-empty"><i class="pi pi-megaphone"></i><b>No announcements</b></div>
            }
            @if (announcementsError()) { <div class="dx-inline-error" role="alert">{{ announcementsError() }}</div> }
          </section>
        }
        </aside>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .dx { --r: 14px; display: grid; gap: 16px; }
    .dx-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 22px; border: 1px solid var(--line); border-left: 5px solid var(--primary); border-radius: var(--r); background: var(--surface); box-shadow: var(--shadow-sm); }
    .dx-head { position: relative; overflow: hidden; min-height: 128px; background: linear-gradient(90deg, var(--surface) 0%, var(--surface) 38%, rgba(255,255,255,0) 72%), url(/assets/school-banner.svg) right center / auto 100% no-repeat var(--surface); }
    .dx-hl, .dx-headr { position: relative; z-index: 1; }
    .dx-hl { display: grid; gap: 12px; min-width: 0; max-width: min(100%, 560px); }
    .dx-head { align-items: flex-start; }
    .dx-headr { display: flex; align-items: center; gap: 10px; margin-left: auto; }
    .dx-date-chip { display: inline-flex; align-items: center; gap: 7px; padding: 7px 12px; border-radius: 10px; background: rgba(255,255,255,.88); color: var(--ink); font-size: 12px; font-weight: 700; } .dx-date-chip i { color: var(--primary); }
    .dx-cal { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 14px; border-radius: 10px; background: #f4b942; color: #3a2a00; font-size: 13px; font-weight: 800; text-decoration: none; }
    .dx-head h1 { margin: 0; color: var(--navy); font-size: clamp(22px, 2.4vw, 28px); letter-spacing: -.03em; }
    .dx-head p { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
    .dx-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .dx-actions a { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font-size: 13px; font-weight: 700; text-decoration: none; }
    .dx-actions a i { color: var(--primary); } .dx-actions a:hover { border-color: var(--primary); background: var(--primary-soft); }
    .dx-error, .dx-inline-error { display: flex; gap: 8px; align-items: center; padding: 10px 14px; border-radius: 10px; background: var(--warn-soft); color: var(--warn); font-size: 12px; }
    .dx-tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    @container (min-width: 760px) { .dx-tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @container (min-width: 1320px) { .dx-tiles { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
    @container (max-width: 440px) { .dx-tiles { grid-template-columns: minmax(0, 1fr); } }
    .dx-tile { --c: var(--primary); position: relative; display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto auto 1fr; column-gap: 12px; align-items: start; align-content: start; min-height: 132px; padding: 14px 16px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); box-shadow: var(--shadow-sm); color: var(--ink); text-decoration: none; }
    a.dx-tile:hover { background: color-mix(in srgb, var(--c) 6%, var(--surface)); }
    .c0 { --c: #2563eb; } .c1 { --c: #7c3aed; } .c2 { --c: #059669; } .c3 { --c: #d97706; } .c4 { --c: #db2777; } .c5 { --c: #7c3aed; }
    .dx-ic { grid-row: 1 / span 3; align-self: start; display: grid; place-items: center; width: 46px; height: 46px; border-radius: 13px; background: color-mix(in srgb, var(--c) 15%, transparent); color: var(--c); font-size: 20px; }
    .dx-ic.sm { grid-row: auto; width: 34px; height: 34px; border-radius: 10px; font-size: 15px; }
    .dx-tile strong { color: var(--navy); font-size: clamp(20px, 1.8vw, 26px); line-height: 1.1; }
    .dx-lab { color: var(--ink); font-size: 13px; font-weight: 700; } .dx-tile small { color: var(--muted); font-size: 12px; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
    .dx-tile::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 3px; border-radius: 3px; background: color-mix(in srgb, var(--c) 55%, transparent); opacity: .0; }
    .dx { container-type: inline-size; }
    .dx-grid { display: block; }
    .dx-main { display: grid; gap: 16px; min-width: 0; }
    .dx-three { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 16px; align-items: stretch; }
    .dx-trend { font-style: normal; color: #059669; font-size: 12px; font-weight: 800; } .dx-trend.down { color: #dc2626; }
    .dx-tile .dx-trend { grid-column: 2; }
    .dx-meter { grid-column: 1 / -1; align-self: end; display: block; height: 5px; margin-top: 10px; border-radius: 5px; background: color-mix(in srgb, var(--c) 14%, transparent); overflow: hidden; }
    .dx-meter.none { visibility: hidden; }
    .dx-meter i { display: block; height: 100%; border-radius: 5px; background: var(--c); }
    .dx-tile strong { white-space: nowrap; }
    .dx-tile strong.long { font-size: clamp(16px, 1.3vw, 19px); }
    .dx-plot { display: grid; grid-template-columns: auto 1fr; gap: 6px; align-items: stretch; }
    .dx-y { display: flex; flex-direction: column; justify-content: space-between; color: var(--muted); font-size: 10px; padding: 0 0 2px; }
    .dx-fin-top { display: flex; align-items: baseline; gap: 10px; } .dx-fin-top strong { color: var(--navy); font-size: 26px; letter-spacing: -.02em; }
    .dx-fin-sub { color: var(--muted); font-size: 12px; margin-top: -6px; }
    .dx-bars { display: flex; align-items: flex-end; gap: 10px; height: 96px; padding-top: 6px; }
    .dx-bar-col { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; }
    .dx-bar-col i { display: block; width: 100%; min-height: 3px; border-radius: 5px 5px 0 0; background: linear-gradient(180deg, var(--primary), color-mix(in srgb, var(--primary) 45%, transparent)); }
    .dx-bar-col span { color: var(--muted); font-size: 10px; }
    .dx-fin-foot { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding-top: 10px; border-top: 1px dashed var(--line); }
    .dx-fin-foot span { display: grid; gap: 1px; } .dx-fin-foot b { color: var(--navy); font-size: 13px; } .dx-fin-foot small { color: var(--muted); font-size: 10px; }
    .dx-legend b { white-space: nowrap; } .dx-legend b small { color: var(--muted); font-weight: 600; font-size: 11px; }
    .dx-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 16px; align-items: start; }
    .dx-four { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap: 16px; align-items: start; }
    .dx-panel { min-width: 0; padding: 16px 18px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); box-shadow: var(--shadow-sm); display: grid; gap: 10px; align-content: start; }
    .dx-ph { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .dx-ph h2 { margin: 0; display: flex; align-items: center; gap: 8px; color: var(--navy); font-size: 15px; } .dx-ph h2 i { color: var(--primary); }
    .dx-ph a { color: var(--primary); font-size: 12px; font-weight: 700; text-decoration: none; white-space: nowrap; } .dx-ph a i { font-size: 10px; }
    .dx-donut-wrap { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 14px 18px; }
    .dx-donut { position: relative; flex: none; width: 132px; height: 132px; border-radius: 50%; display: grid; place-items: center; }
    .dx-donut > div { display: grid; place-items: center; align-content: center; width: 92px; height: 92px; padding: 0 6px; box-sizing: border-box; border-radius: 50%; background: var(--surface); text-align: center; }
    .dx-donut strong { font-size: 24px; color: var(--navy); line-height: 1; } .dx-donut small { color: var(--muted); font-size: 9px; line-height: 1.1; text-align: center; }
    .dx-legend { flex: 1 1 170px; min-width: 0; margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
    .dx-legend li { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; gap: 8px; align-items: center; font-size: 13px; }
    .dx-legend i { width: 10px; height: 10px; border-radius: 50%; } .dx-legend span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dx-att { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; justify-content: center; }
    .dx-att-chart { flex: 1 1 200px; min-width: 0; }
    .dx-att svg { width: 100%; height: 120px; display: block; }
    .dx-att .grid { stroke: var(--line); stroke-width: 1; vector-effect: non-scaling-stroke; }
    .dx-att .area { fill: color-mix(in srgb, var(--primary) 14%, transparent); }
    .dx-att .line { fill: none; stroke: var(--primary); stroke-width: 2.5; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
    .dx-att-x { display: flex; justify-content: space-between; color: var(--muted); font-size: 10px; margin-top: 4px; }
    .dx-ring { --p: 0; flex: none; width: 92px; height: 92px; border-radius: 50%; display: grid; place-items: center; background: conic-gradient(#059669 calc(var(--p) * 1%), var(--line) 0); }
    .dx-ring > div { display: grid; place-items: center; align-content: center; width: 68px; height: 68px; border-radius: 50%; background: var(--surface); }
    .dx-ring strong { font-size: 18px; color: var(--navy); line-height: 1; } .dx-ring small { color: var(--muted); font-size: 10px; }
    .dx-break { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; color: var(--muted); }
    .dx-break i { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 5px; } .dx-break b { color: var(--ink); margin-left: 3px; }
    .dx-regs { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding-top: 10px; border-top: 1px dashed var(--line); }
    .dx-pill { padding: 4px 10px; border-radius: 999px; background: #fef3c7; color: #92400e; font-size: 12px; font-weight: 800; } .dx-pill.ok { background: #dcfce7; color: #166534; }
    .dx-chip { padding: 4px 10px; border-radius: 999px; background: var(--primary-soft); color: var(--primary); font-size: 12px; font-weight: 700; text-decoration: none; }
    .dx-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--line); color: inherit; text-decoration: none; }
    .dx-row:first-of-type { border-top: 0; }
    .dx-row.link:hover { background: var(--primary-soft); }
    .dx-row strong { margin-left: auto; color: var(--navy); font-size: 18px; }
    .dx-rt { display: grid; min-width: 0; gap: 1px; } .dx-rt b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; color: var(--ink); } .dx-rt small { color: var(--muted); font-size: 11px; }
    .dx-when { margin-left: auto; color: var(--muted); font-size: 11px; white-space: nowrap; }
    .dx-date { display: grid; place-items: center; flex: none; width: 42px; height: 44px; border-radius: 10px; background: var(--primary-soft); color: var(--primary); line-height: 1.1; } .dx-date b { font-size: 16px; } .dx-date small { font-size: 10px; text-transform: uppercase; font-weight: 700; }
    .dx-bar { flex: none; width: 4px; height: 32px; border-radius: 3px; background: #d97706; } .dx-bar.live { background: #059669; }
    .dx-av { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border-radius: 50%; background: var(--primary-soft); color: var(--primary); font-size: 12px; font-weight: 800; }
    .dx-dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--primary); }
    .dx-tag { margin-left: auto; padding: 3px 9px; border-radius: 999px; background: #fef3c7; color: #92400e; font-size: 11px; font-weight: 700; white-space: nowrap; } .dx-tag.live { background: #dcfce7; color: #166534; } .dx-tag.bad { background: #fee2e2; color: #991b1b; }
    .dx-empty { display: grid; justify-items: start; gap: 3px; padding: 10px 0; color: var(--muted); font-size: 12px; } .dx-empty i { color: var(--primary); font-size: 18px; } .dx-empty b { color: var(--ink); font-size: 13px; }
    .dx-skel { display: grid; gap: 8px; } .dx-skel span { display: block; height: 30px; border-radius: 8px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: dxs 1.4s linear infinite; }
    @keyframes dxs { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    .dx-quick { padding: 0; overflow: hidden; gap: 0; align-self: start; }
    .dx-qh { display: flex; align-items: center; gap: 8px; padding: 13px 16px; background: var(--primary); color: #fff; font-weight: 800; font-size: 14px; }
    .dx-quick a { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-top: 1px solid var(--line); color: var(--ink); font-size: 13px; font-weight: 650; text-decoration: none; } .dx-quick a i { color: var(--primary); width: 18px; } .dx-quick a:hover { background: var(--primary-soft); }
    @media (max-width: 1000px) { .dx-head { background: var(--surface); } .dx-headr { margin-left: 0; width: 100%; } }
    @media (max-width: 1100px) { .dx-quick { display: block; } }
    @media (max-width: 640px) { .dx-head { background: var(--surface); } .dx-headr { margin-left: 0; width: 100%; } .dx-two { grid-template-columns: 1fr; } .dx-att { flex-direction: column; align-items: stretch; } .dx-ring { align-self: center; } }
    @media (prefers-reduced-motion: reduce) { .dx-skel span { animation: none; } }
    /* ---- layout to match the EdPulse proposal ---- */
    .dx-head { min-height: 104px; align-items: center; padding: 16px 22px; }
    .dx-hl { gap: 4px; }
    .c0 { --c: #0d9488; } .c1 { --c: #d99a1e; } .c2 { --c: #2563eb; } .c3 { --c: #16a34a; } .c4 { --c: #7c3aed; } .c5 { --c: #7c3aed; }
    .dx-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    @container (min-width: 640px) { .dx-tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @container (min-width: 1000px) { .dx-tiles { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
    @container (max-width: 440px) { .dx-tiles { grid-template-columns: minmax(0, 1fr); } }
    .dx-tile { min-height: 0; grid-template-rows: auto auto auto auto; align-items: center; align-content: center; row-gap: 2px; padding: 14px 16px 12px; }
    .dx-ic { grid-row: 1 / span 3; align-self: center; width: 54px; height: 54px; border-radius: 15px; background: var(--c); color: #fff; font-size: 22px; box-shadow: 0 6px 14px color-mix(in srgb, var(--c) 32%, transparent); }
    .dx-subrow { grid-column: 2; display: flex; justify-content: space-between; align-items: baseline; gap: 6px; min-width: 0; }
    .dx-subrow small { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dx-subrow .dx-trend { margin-left: auto; white-space: nowrap; }
    .dx-meter { margin-top: 8px; align-self: auto; }
    .dx-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
    .dx-main { display: contents; }
    .dx-three { order: 1; } .dx-quick { order: 2; } .dx-four { order: 3; } .dx-ann { order: 4; } .dx-two { order: 5; align-items: stretch; }
    .dx-side { display: contents; }
    @container (min-width: 1100px) {
      .dx-grid { grid-template-columns: minmax(0, 1fr) 230px; }
      .dx-quick { grid-column: 2; grid-row: 1; align-self: stretch; display: flex; flex-direction: column; }
      .dx-ann { grid-column: 2; grid-row: 2 / span 2; }
    }
    @container (max-width: 1099px) { .dx-quick { display: flex; flex-wrap: wrap; padding-bottom: 8px; } .dx-qh { flex: 1 1 100%; } .dx-quick a { flex: 1 1 150px; } }
    .dx-quick a { margin: 6px 10px 0; padding: 10px 12px; border: 0; border-radius: 10px; background: var(--primary-soft); color: var(--ink) !important; }
    .dx-quick { padding-bottom: 10px; }
    .dx-ann .dx-rt small { white-space: normal; }
    .dx-ann .dx-ph { flex-wrap: wrap; row-gap: 2px; }
    .dx-ann .dx-ph h2 { font-size: 14px; min-width: 0; }
    @container (max-width: 1099px) { .dx-two { grid-column: 1 / -1; } }
    .dx-svgwrap { position: relative; min-width: 0; }
    .dx-pt { position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: var(--surface); border: 2px solid var(--primary); pointer-events: none; }
    .dx-need { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--line); color: var(--ink) !important; font-size: 13px; text-decoration: none; }
    .dx-need:first-of-type { border-top: 0; }
    .dx-need:hover { background: var(--primary-soft); }
    .dx-need i { flex: none; font-size: 15px; } .dx-need span { flex: 1; min-width: 0; } .dx-need .go { color: var(--muted); font-size: 12px; }
    .dx-promo { position: relative; overflow: hidden; display: grid; align-content: center; gap: 6px; min-height: 150px; padding: 22px 26px; border-radius: var(--r); color: #fff; background: linear-gradient(90deg, rgba(8,51,58,.97) 0%, rgba(8,51,58,.8) 50%, rgba(8,51,58,0) 100%), url(/assets/dashboard-promo.svg) right center / cover no-repeat #0a4147; }
    .dx-promo h2 { margin: 0; color: #fff; font-size: 22px; letter-spacing: -.02em; }
    .dx-promo p { margin: 0; color: #d7efec; font-size: 14px; }
    .dx-promo a { justify-self: start; margin-top: 8px; padding: 8px 16px; border-radius: 999px; background: #f4b942; color: #3a2a00 !important; font-size: 13px; font-weight: 800; text-decoration: none; }
  `]
})

export class DashboardComponent implements OnInit {
  activityColors = ['#10b981', '#2563eb', '#7c3aed', '#f59e0b', '#ef4444'];
  attentionCount(): number {
    let n = 0;
    if (this.canCreateAdmission) n += this.enquiryNew();
    if (!this.weekend) n += this.registers()?.pending.length ?? 0;
    n += this.lowAttendanceStudents() + this.feePendingStudents();
    if (this.canSeeAcademicOps) n += Number(this.ops()?.openSubstitutions ?? 0);
    if (this.canSeeDiaryCompliance) n += this.diaryPending();
    return n;
  }
  /** "↑ 8.3× last month" -> "↑ 8.3×" for the small tile. */
  shortTrend(t: string): string { return String(t).replace(/\s*(vs\s+)?last month/i, ''); }
  /** "5 mins ago", "3 hrs ago", "2 days ago", then a short date. */
  ago(value: any): string {
    const t = new Date(value).getTime();
    if (!t) return '';
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return 'Just now';
    if (m < 60) return m + (m === 1 ? ' min ago' : ' mins ago');
    const h = Math.floor(m / 60);
    if (h < 24) return h + (h === 1 ? ' hr ago' : ' hrs ago');
    const d = Math.floor(h / 24);
    if (d < 7) return d + (d === 1 ? ' day ago' : ' days ago');
    return new Date(t).toLocaleDateString(this.ctx.locale, { day: 'numeric', month: 'short' });
  }
  /** About ten markers along the attendance line, positioned in percent so the plot can stretch. */
  trendDots(): { l: number; t: number }[] {
    const c = this.trendCoords();
    const step = Math.max(1, Math.ceil(c.length / 10));
    return c.filter((_, i) => i % step === 0 || i === c.length - 1).map(p => ({ l: (p.x / 300) * 100, t: (p.y / 110) * 100 }));
  }
  user = this.auth.user;
  get welcomeName(): string {
    const u = this.user();
    const full = `${u?.firstName ?? ''} ${u?.lastName ?? ''}`.trim();
    return full || 'there';
  }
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
  weekend = [0, 6].includes(new Date().getDay());
  palette = ['#2563eb', '#f59e0b', '#10b981', '#7c3aed', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1', '#14b8a6', '#ef4444', '#a855f7', '#0ea5e9', '#eab308'];
  events = signal<any[]>([]);
  eventsLoading = signal(true);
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
  feeScheduledYear = signal(0);
  feePaidYear = signal(0);
  feePendingYear = signal(0);
  feeMonthly = signal<{ month: string; amount: number }[]>([]);
  feePendingStudents = signal(0);
  lowAttendanceStudents = signal(0);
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
    { label: 'Fee collection', value: '—', detail: 'Payments this month', icon: 'pi pi-wallet', link: '/fees', tone: 'gold' },
    { label: 'Live classes', value: '—', detail: 'Lessons running now', icon: 'pi pi-video', link: null, tone: 'purple' }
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

  /** Nursery, LKG, UKG, then Grade 1, 2, 3 ... in order; anything else after, by name. */
  private classRank(name: string): number {
    const n = (name ?? '').trim().toLowerCase();
    if (n === 'nursery') return -3;
    if (n === 'lkg') return -2;
    if (n === 'ukg') return -1;
    const m = n.match(/(\d+)/);
    return m ? Number(m[1]) : 1000;
  }

  donutBackground(): string {
    const rows = this.distribution().map(d => ({ studentCount: d.count }));
    const total = this.distributionTotal();
    if (!total) return 'var(--line)';
    let acc = 0;
    const parts = rows.map((row, i) => {
      const from = (acc / total) * 100;
      acc += Number(row.studentCount) || 0;
      return `${this.palette[i % this.palette.length]} ${from}% ${(acc / total) * 100}%`;
    });
    return `conic-gradient(${parts.join(', ')})`;
  }

  private trendCoords(): { x: number; y: number }[] {
    const rows = this.attendanceTrend();
    const n = rows.length;
    return rows.map((r, i) => ({ x: n > 1 ? (i / (n - 1)) * 300 : 150, y: 105 - (Math.max(0, Math.min(100, r.pct)) / 100) * 100 }));
  }
  trendLine(): string { return this.trendCoords().map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '); }
  trendArea(): string {
    const c = this.trendCoords();
    if (!c.length) return '';
    return `0,105 ${c.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} 300,105`;
  }

  get shortDate(): string {
    return new Date().toLocaleDateString(this.ctx.locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  /** Groups classes into stages (Pre-primary, 1-5, 6-8 ...). Falls back to one slice per class if any name is not recognised. */
  distribution(): { label: string; count: number; pct: number }[] {
    const rows = this.classDistribution();
    const total = this.distributionTotal();
    if (!rows.length || !total) return [];
    const pct = (n: number) => Math.round((n / total) * 100);
    const ranked = rows.map(r => ({ name: String(r.className), count: Number(r.studentCount) || 0, rank: this.classRank(r.className) }));
    if (ranked.some(r => r.rank === 1000)) return ranked.map(r => ({ label: r.name, count: r.count, pct: pct(r.count) }));
    const range = (lo: number, hi: number) => lo === hi ? `Class ${lo}` : `Classes ${lo}–${hi}`;
    const bands: { label: (lo: number, hi: number) => string; test: (n: number) => boolean }[] = [
      { label: () => 'Pre-primary', test: n => n <= 0 },
      { label: range, test: n => n >= 1 && n <= 5 },
      { label: range, test: n => n >= 6 && n <= 8 },
      { label: range, test: n => n >= 9 && n <= 10 },
      { label: range, test: n => n >= 11 }
    ];
    const out: { label: string; count: number; pct: number }[] = [];
    for (const band of bands) {
      const inBand = ranked.filter(r => band.test(r.rank));
      if (!inBand.length) continue;
      const nums = inBand.map(r => r.rank);
      const count = inBand.reduce((t, r) => t + r.count, 0);
      out.push({ label: band.label(Math.min(...nums), Math.max(...nums)), count, pct: pct(count) });
    }
    return out;
  }

  trendLabels(): string[] {
    const rows = this.attendanceTrend();
    if (rows.length <= 5) return rows.map(r => r.date);
    return [0, 0.25, 0.5, 0.75, 1].map(f => rows[Math.round(f * (rows.length - 1))].date);
  }

  /** The ring shows today when registers are in, otherwise the most recent school day on record. */
  private lastDay(): { date: string; pct: number } | null {
    const rows = this.attendanceTrend();
    return rows.length ? rows[rows.length - 1] : null;
  }
  ringPct(): number { return this.attendanceMarked() ? this.attendancePct() : (this.lastDay()?.pct ?? 0); }
  ringLabel(): string {
    if (this.attendanceMarked()) return this.attendancePct() + '%';
    const l = this.lastDay();
    return l ? Math.round(l.pct) + '%' : '—';
  }
  ringCaption(): string {
    if (this.attendanceMarked()) return 'Today';
    const l = this.lastDay();
    return l ? new Date(String(l.date).slice(0, 10) + 'T00:00:00').toLocaleDateString(this.ctx.locale, { day: 'numeric', month: 'short' }) : 'Today';
  }

  pctOf(part: number, whole: number): number | null {
    const w = Number(whole) || 0;
    return w > 0 ? Math.max(0, Math.min(100, Math.round((Number(part) || 0) / w * 100))) : null;
  }

  feeThisMonth(): number { return this.feeTotal(); }
  private feeGrowth(): number | null {
    const m = this.feeMonthly();
    if (m.length < 2) return null;
    const prev = Number(m[m.length - 2].amount) || 0;
    const cur = Number(m[m.length - 1].amount) || 0;
    return prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null;
  }
  feeGrowthText(): string | null {
    const g = this.feeGrowth();
    if (g === null) return null;
    if (g >= 300) return `↑ ${(1 + g / 100).toFixed(1).replace(/\.0$/, '')}× last month`;
    return `${g >= 0 ? '↑' : '↓'} ${Math.abs(g)}% vs last month`;
  }
  feeGrowthUp(): boolean { return (this.feeGrowth() ?? 0) >= 0; }
  barHeight(amount: number): number {
    const max = Math.max(1, ...this.feeMonthly().map(m => Number(m.amount) || 0));
    return Math.max(2, ((Number(amount) || 0) / max) * 100);
  }

  /** "StudentUpdated" -> "Student updated". */
  humanize(code: string | null | undefined): string {
    const words = String(code ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim().toLowerCase();
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : '—';
  }

  distributionTotal(): number {
    return this.classDistribution().reduce((total, row) => total + (Number(row.studentCount) || 0), 0);
  }

  ngOnInit(): void {
    if (!this.ctx.schoolId || !this.ctx.academicYearId) {
      this.loading.set(false);
      this.eventsLoading.set(false);
      this.opsLoading.set(false);
      this.diaryLoading.set(false);
      this.admissionsLoading.set(false);
      this.examLoading.set(false);
      this.announcementsLoading.set(false);
      this.activityLoading.set(false);
      this.distributionLoading.set(false);
      return;
    }

    const todayIso = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    this.api.getCalendar(this.ctx.schoolId).subscribe({
      next: rows => {
        this.events.set((rows ?? []).filter((e: any) => String(e.eventDate).slice(0, 10) >= todayIso)
          .sort((x: any, y: any) => String(x.eventDate).localeCompare(String(y.eventDate))).slice(0, 4));
        this.eventsLoading.set(false);
      },
      error: () => { this.events.set([]); this.eventsLoading.set(false); }
    });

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
        this.feeScheduledYear.set(Number(data.feeScheduledYear ?? 0));
        this.feePaidYear.set(Number(data.feePaidYear ?? 0));
        this.feePendingStudents.set(Number(data.feePendingStudents ?? 0));
        this.lowAttendanceStudents.set(Number(data.lowAttendanceStudents ?? 0));
        this.feePendingYear.set(Number(data.feePendingYear ?? 0));
        this.feeMonthly.set((data.feeMonthly ?? []).map((m: any) => ({ month: m.month, amount: Number(m.amount) || 0 })));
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
          { label: 'Active students', value: Number(data.studentCount ?? 0).toLocaleString(this.ctx.locale), detail: data.seatCapacity > 0 ? `of ${Number(data.seatCapacity).toLocaleString(this.ctx.locale)} seats` : 'Enrolled this academic year', icon: 'pi pi-users', link: this.canSeeStudents ? '/students' : null, tone: 'teal', bar: this.pctOf(data.studentCount, data.seatCapacity) },
          { label: 'Staff strength', value: Number(data.staffCount ?? 0).toLocaleString(this.ctx.locale), detail: 'Active employees', icon: 'pi pi-id-card', link: this.canSeeStaff ? '/staff' : null, tone: 'blue' },
          { label: 'Attendance today', value: data.attendanceMarked ? `${data.attendancePct}%` : (this.weekend ? 'Weekend' : 'Not marked'), detail: data.attendanceMarked ? 'Present or late' : (this.weekend ? 'No register due today' : 'Awaiting entry'), icon: 'pi pi-check-square', link: '/attendance', tone: 'gold', bar: data.attendanceMarked ? data.attendancePct : null },
          { label: 'Fee collection', value: this.locale.formatMoney(data.feeCollectedThisMonth ?? 0), detail: 'Payments this month', icon: 'pi pi-wallet', link: '/fees', tone: 'gold', trend: this.feeGrowthText(), trendUp: this.feeGrowthUp(), bar: this.pctOf(data.feePaidYear, data.feeScheduledYear) },
          { label: 'Live classes', value: Number(data.liveClasses ?? 0).toLocaleString(this.ctx.locale), detail: 'Lessons running now', icon: 'pi pi-video', link: this.canSeeTimetable ? '/timetable' : null, tone: 'purple' }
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
        next: rows => { this.classDistribution.set([...(rows ?? [])].sort((a: any, b: any) => this.classRank(a.className) - this.classRank(b.className))); this.distributionLoading.set(false); },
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
