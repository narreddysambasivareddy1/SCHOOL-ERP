import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';

interface AttendanceRow { studentId: string; studentName: string; code: string; remarks: string; }

@Component({
  selector: 'app-attendance',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div class="eyebrow">ATTENDANCE CENTRE</div>
      <h1>Attendance</h1>
      @if (personal()) {
        <p class="text-muted">Your own attendance for the last 30 days. Class registers stay with teachers and attendance staff.</p>
      } @else if (isViewer) {
        <p class="text-muted">View-only for your role. Marking is limited to assigned teachers and attendance officers.</p>
      }
    </div>

    @if (personal()) {
      @if (children().length > 1) {
        <div class="filter-bar">
          <label>Student
            <select [ngModel]="selectedChild" (ngModelChange)="loadOwn($event)">
              @for (c of children(); track c.studentId) {
                <option [value]="c.studentId">{{ c.firstName }} {{ c.lastName }}</option>
              }
            </select>
          </label>
        </div>
      }
      @if (ownLoading()) {
        <div class="skeleton" aria-busy="true" aria-label="Loading attendance">
          @for (row of [1, 2, 3]; track row) { <span></span> }
        </div>
      } @else if (apiError()) {
        <div class="alert-error" role="alert">{{ apiError() }} <button type="button" (click)="retry()">Try again</button></div>
      } @else if (own()?.records?.length) {
        <div class="session-card">
          <div class="session-meta">{{ own().present }} present of {{ own().total }} marked days · {{ own().percentage }}%</div>
          <table class="att-table">
            <thead><tr><th>Date</th><th>Status</th></tr></thead>
            <tbody>
              @for (r of own().records; track r.date) {
                <tr><td>{{ r.date | date:'mediumDate' }}</td><td><span class="badge" [class]="badgeClass(r.code)"><i [class]="codeIcon(r.code)" aria-hidden="true"></i> {{ r.code }}</span></td></tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <div class="empty-state">
          <i class="pi pi-calendar empty-icon" aria-hidden="true"></i>
          <p>No attendance is recorded for the last 30 days.</p>
        </div>
      }
    } @else {
    @if (view() === 'boxes') {
      <div class="tiles">
        <div class="tile t-all"><i class="pi pi-th-large" aria-hidden="true"></i><span>Sections</span><strong>{{ boxes().length }}</strong></div>
        <div class="tile t-done"><i class="pi pi-check-circle" aria-hidden="true"></i><span>Marked</span><strong>{{ markedCount() }}</strong></div>
        <div class="tile t-open"><i class="pi pi-clock" aria-hidden="true"></i><span>Not marked yet</span><strong>{{ boxes().length - markedCount() }}</strong></div>
        <div class="tile t-pct"><i class="pi pi-percentage" aria-hidden="true"></i><span>Present in marked sections</span><strong>{{ presentPct() }}</strong></div>
      </div>

      <div class="filter-bar">
        <div class="filter-group">
          <label>Date</label>
          <input type="date" [(ngModel)]="selectedDate" [max]="todayStr" (ngModelChange)="loadOverview()" />
        </div>
        <div class="filter-group">
          <label>Class</label>
          <select [ngModel]="classFilter()" (ngModelChange)="classFilter.set($event)">
            <option value="">All classes</option>
            @for (c of classes(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
        </div>
        <div class="chips" role="group" aria-label="Filter by status">
          <button type="button" [class.on]="statusFilter() === 'all'" (click)="statusFilter.set('all')">All</button>
          <button type="button" [class.on]="statusFilter() === 'pending'" (click)="statusFilter.set('pending')">Not marked</button>
          <button type="button" [class.on]="statusFilter() === 'marked'" (click)="statusFilter.set('marked')">Marked</button>
        </div>
        <button type="button" class="btn-ghost" (click)="loadOverview()" [disabled]="overviewLoading()"><i class="pi pi-refresh" aria-hidden="true"></i> Refresh</button>
      </div>

      @if (overviewError()) {
        <div class="alert-error" role="alert">{{ overviewError() }} <button type="button" (click)="loadOverview()">Try again</button></div>
      } @else if (overviewLoading()) {
        <div class="skeleton" aria-busy="true" aria-label="Loading classes">@for (row of [1, 2, 3]; track row) { <span class="tall"></span> }</div>
      } @else {
        @for (g of groups(); track g.classId) {
          <section class="cls-group">
            <h2>{{ g.className }} @if (g.stage) { <em>{{ g.stage }}</em> }</h2>
            <div class="boxes">
              @for (b of g.boxes; track b.sectionId) {
                <button type="button" class="box" [class.done]="b.marked" (click)="openBox(b)"
                        [attr.aria-label]="g.className + ' section ' + b.sectionName + (b.marked ? ', marked' : ', not marked')">
                  <div class="box-top">
                    <strong>Section {{ b.sectionName }}</strong>
                    <span class="state" [class.on]="b.marked">{{ b.marked ? 'Marked' : 'Not marked' }}</span>
                  </div>
                  <small>{{ b.enrolled }} students</small>
                  @if (b.marked) {
                    <div class="bar"><span [style.width.%]="pct(b)"></span></div>
                    <div class="counts"><b class="p">{{ b.present }}</b> present <b class="a">{{ b.absent }}</b> absent <b class="l">{{ b.late }}</b> late</div>
                    <small class="by">by {{ b.markedBy }}</small>
                  } @else {
                    <div class="cta">{{ canMark ? 'Tap to mark attendance' : 'Tap to view' }} <i class="pi pi-arrow-right" aria-hidden="true"></i></div>
                  }
                </button>
              }
            </div>
          </section>
        } @empty {
          <div class="empty-state">
            <i class="pi pi-th-large empty-icon" aria-hidden="true"></i>
            <p>{{ boxes().length ? 'No sections match these filters.' : 'No sections to show. Add classes and sections, or ask an admin to assign you to a section.' }}</p>
          </div>
        }
      }
    } @else {
      <div class="filter-bar">
        <button type="button" class="btn-ghost" (click)="backToBoxes()"><i class="pi pi-arrow-left" aria-hidden="true"></i> All classes</button>
        <div class="filter-group"><label>Register</label><div class="session-title">{{ sessionClass }} · Section {{ sessionSection }}</div></div>
        <div class="filter-group">
          <label>Date</label>
          <input type="date" [(ngModel)]="selectedDate" [max]="todayStr" (ngModelChange)="loadAttendance()" />
        </div>
      </div>
    }

    @if (apiError()) {
      <div class="alert-error" role="alert">{{ apiError() }} <button type="button" (click)="retry()">Try again</button></div>
    }

    @if (view() === 'register') {
    @if (loadingSession()) {
      <div class="skeleton" aria-busy="true" aria-label="Loading register">
        @for (row of [1, 2, 3, 4]; track row) { <span></span> }
      </div>
    }

    <!-- Session already marked -->
    @if (session() && !markingMode() && !loadingSession()) {
      <div class="session-card">
        <div class="session-header">
          <div>
            <div class="session-title">{{ sessionClass }} · {{ sessionSection }}</div>
            <div class="session-meta">{{ session()!.date | date:'EEEE, d MMMM yyyy' }} · Marked by {{ session()!.markedBy }}</div>
          </div>
          <span class="badge badge-success">Marked</span>
        </div>
        <table class="att-table">
          <thead><tr><th>Student</th><th>Status</th><th>Remarks</th></tr></thead>
          <tbody>
            @for (r of session()!.records; track r.studentId) {
              <tr>
                <td>{{ r.studentName }}</td>
                <td><span class="badge" [class]="badgeClass(r.code)"><i [class]="codeIcon(r.code)" aria-hidden="true"></i> {{ r.code }}</span></td>
                <td class="muted">
                  {{ r.remarks || '—' }}
                  @if (canMark) {
                    <details class="correct">
                      <summary>Request correction</summary>
                      <form (ngSubmit)="requestCorrection(r)">
                        <select [(ngModel)]="correctionCode[r.studentId]" [name]="'code' + r.studentId">
                          <option>Present</option><option>Absent</option><option>Late</option><option>Excused</option>
                        </select>
                        <input [(ngModel)]="correctionReason[r.studentId]" [name]="'reason' + r.studentId" placeholder="Reason" />
                        <button type="submit">Request correction</button>
                      </form>
                    </details>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    <!-- Not yet marked — load students to mark -->
    @if (notMarked() && !markingMode() && !loadingSession()) {
      <div class="empty-state">
        <div class="empty-icon">📋</div>
        <p>Attendance not yet marked for this session.</p>
        @if (canMark) {
          <button class="btn-primary" (click)="startMarking()">Mark attendance</button>
        } @else {
          <p class="muted-sm">You need Teacher, AttendanceOfficer or SchoolAdmin role to mark attendance.</p>
        }
      </div>
    }

    <!-- Marking mode -->
    @if (markingMode()) {
      <div class="session-card">
        <div class="session-header">
          <div>
            <div class="session-title">Mark attendance — {{ sessionClass }} · {{ sessionSection }}</div>
            <div class="session-meta">{{ selectedDate | date:'EEEE, d MMMM yyyy' }}</div>
          </div>
          <div class="header-actions">
            <button class="btn-ghost" (click)="markAll('Present')">All present</button>
            <button class="btn-ghost" (click)="markAll('Absent')">All absent</button>
          </div>
        </div>

        @if (loadingStudents()) {
          <div class="skeleton" aria-busy="true" aria-label="Loading students">
            @for (row of [1, 2, 3]; track row) { <span></span> }
          </div>
        } @else {
          <table class="att-table">
            <thead><tr><th>Student</th><th>Status</th><th>Remarks</th></tr></thead>
            <tbody>
              @for (r of markRows(); track r.studentId) {
                <tr>
                  <td>{{ r.studentName }}</td>
                  <td>
                    <div class="status-pills">
                      @for (code of codes; track code) {
                        <button class="pill" [class.active]="r.code === code" [class]="'pill-' + code.toLowerCase()" (click)="r.code = code">{{ code }}</button>
                      }
                    </div>
                  </td>
                  <td><input class="remarks-input" [(ngModel)]="r.remarks" placeholder="Optional" /></td>
                </tr>
              }
            </tbody>
          </table>
          <div class="mark-footer">
            <span class="muted-sm">{{ presentCount }} present · {{ absentCount }} absent · {{ markRows().length }} total</span>
            <div class="footer-actions">
              <button class="btn-ghost" (click)="markingMode.set(false)">Cancel</button>
              <button class="btn-primary" (click)="submitAttendance()" [disabled]="saving() || markRows().length === 0">
                {{ saving() ? 'Saving…' : 'Submit attendance' }}
              </button>
            </div>
          </div>
        }
      </div>
    }

    }
    @if (canApprove && corrections().length) {
      <div class="session-card">
        <div class="session-title">Pending corrections</div>
        @for (c of corrections(); track c.id) {
          <div class="session-meta">{{ c.originalCode }} → {{ c.requestedCode }} · {{ c.reason }} · {{ c.requestedBy }}
            <button class="btn-primary" type="button" (click)="decide(c.id, true)">Approve</button>
            <button class="btn-ghost" type="button" (click)="decide(c.id, false)">Reject</button>
          </div>
        }
      </div>
    }
    }
  `,
  styles: [`
    .page-header { margin-bottom: 24px; }
    h1 { margin: 4px 0; font-size: 22px; font-weight: 800; color: var(--navy); }
    .filter-bar { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 16px 20px; margin-bottom: 20px; box-shadow: var(--shadow); }
    .filter-group { display: flex; flex-direction: column; gap: 5px; }
    .filter-group label { font-size: 11px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.4px; }
    select, input[type=date] { height: 36px; border: 1px solid var(--line); border-radius: 8px; padding: 0 10px; font-size: 13px; color: var(--ink); background: var(--surface); outline: none; min-width: 140px; }
    select:focus, input[type=date]:focus { border-color: var(--primary); box-shadow: var(--focus); }
    select:disabled { background: var(--canvas); color: var(--muted); }
    .btn-primary { height: 36px; padding: 0 18px; background: var(--primary); color: white; border: none; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-ghost { height: 34px; padding: 0 14px; background: var(--surface); color: var(--navy); border: 1px solid var(--line); border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .btn-ghost:hover { background: var(--primary-soft); }
    .alert-error { display: flex; gap: 12px; align-items: center; background: var(--danger-soft); border: 1px solid var(--line); border-radius: 8px; padding: 10px 14px; font-size: 13px; color: var(--danger); margin-bottom: 16px; }
    .alert-error button { margin-left: auto; border: 1px solid var(--danger); background: transparent; color: var(--danger); border-radius: 8px; padding: 6px 10px; cursor: pointer; }
    .session-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); overflow: hidden; }
    .session-header { display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid var(--line); flex-wrap: wrap; gap: 10px; }
    .session-title { font-size: 14px; font-weight: 700; color: var(--navy); }
    .session-meta { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .header-actions { display: flex; gap: 8px; }
    .att-table { width: 100%; border-collapse: collapse; }
    .att-table thead th { background: var(--primary-soft); color: var(--muted); font-size: 11px; letter-spacing: 0.6px; text-transform: uppercase; padding: 10px 20px; text-align: left; border-bottom: 1px solid var(--line); }
    .att-table tbody tr:hover { background: color-mix(in srgb, var(--primary-soft) 70%, var(--surface)); }
    .att-table td { padding: 10px 20px; font-size: 13px; border-bottom: 1px solid var(--line); vertical-align: middle; }
    .att-table tbody tr:last-child td { border-bottom: none; }
    .badge { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 20px; }
    .badge-success, .badge-present { background: var(--success-soft); color: var(--success); }
    .badge-absent { background: var(--danger-soft); color: var(--danger); }
    .badge-late { background: var(--warn-soft); color: var(--warn); }
    .badge-excused { background: var(--info-soft); color: var(--info); }
    .muted { color: var(--muted); font-size: 12px; }
    .muted-sm { font-size: 12px; color: var(--muted); }
    .status-pills { display: flex; gap: 4px; flex-wrap: wrap; }
    .pill { padding: 4px 10px; border-radius: 20px; border: 1px solid var(--line); background: var(--surface); font-size: 11px; font-weight: 600; cursor: pointer; color: var(--muted); }
    .pill.active.pill-present { background: var(--success-soft); color: var(--success); border-color: var(--success); }
    .pill.active.pill-absent { background: var(--danger-soft); color: var(--danger); border-color: var(--danger); }
    .pill.active.pill-late { background: var(--warn-soft); color: var(--warn); border-color: var(--warn); }
    .pill.active.pill-excused { background: var(--info-soft); color: var(--info); border-color: var(--info); }
    .remarks-input { border: 1px solid var(--line); border-radius: 6px; padding: 5px 8px; font-size: 12px; width: 100%; max-width: 200px; outline: none; }
    .remarks-input:focus { border-color: var(--primary); }
    .correct { margin-top: 6px; }
    .correct summary { cursor: pointer; color: var(--primary); }
    .skeleton { display: grid; gap: 8px; margin: 8px 0 16px; }
    .skeleton span { display: block; height: 32px; border-radius: 8px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.2s ease infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    .mark-footer { display: flex; align-items: center; justify-content: space-between; padding: 14px 20px; border-top: 1px solid var(--line); flex-wrap: wrap; gap: 10px; }
    .footer-actions { display: flex; gap: 8px; }
    .loading-row { padding: 32px; text-align: center; color: var(--muted); font-size: 13px; }
    .empty-state { display: grid; justify-items: center; text-align: center; padding: 48px 20px; color: var(--muted); }
    .empty-icon { font-size: 28px; color: var(--primary); margin-bottom: 8px; }
    .empty-state p { font-size: 13px; margin: 0 0 16px; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { --c: #047857; display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 19px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .tile span { font-size: 12px; font-weight: 700; color: var(--muted); } .tile strong { font-size: 26px; line-height: 1; }
    .t-all { --c: #0369a1; } .t-done { --c: #10b981; } .t-open { --c: #f59e0b; } .t-pct { --c: #7c3aed; }
    .chips { display: flex; gap: 6px; flex-wrap: wrap; }
    .chips button { height: 36px; padding: 0 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--muted); font-weight: 650; font-size: 13px; cursor: pointer; }
    .chips button.on { background: var(--primary); border-color: var(--primary); color: #fff; }
    .cls-group { margin-bottom: 18px; }
    .cls-group h2 { margin: 0 0 8px; font-size: 15px; color: var(--navy); display: flex; gap: 8px; align-items: center; }
    .cls-group h2 em { font-style: normal; font-size: 11px; font-weight: 800; padding: 2px 9px; border-radius: 999px; background: var(--primary-soft); color: var(--primary); }
    .boxes { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
    .box { display: grid; gap: 6px; text-align: left; font: inherit; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-left: 5px solid #f59e0b; border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); cursor: pointer; transition: transform .12s, box-shadow .12s; }
    .box:hover { transform: translateY(-2px); box-shadow: var(--shadow); }
    .box:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
    .box.done { border-left-color: #10b981; }
    .box-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .box small { color: var(--muted); }
    .state { padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 800; background: #fef3c7; color: #b45309; white-space: nowrap; }
    .state.on { background: var(--success-soft); color: var(--success); }
    .bar { height: 8px; border-radius: 999px; background: var(--danger-soft); overflow: hidden; } .bar span { display: block; height: 100%; background: #10b981; }
    .counts { font-size: 12px; color: var(--muted); } .counts b { margin-left: 4px; } .counts b:first-child { margin-left: 0; }
    .counts .p { color: var(--success); } .counts .a { color: var(--danger); } .counts .l { color: var(--warn); }
    .by { font-size: 11px; }
    .cta { display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 700; color: var(--primary); }
    .skeleton .tall { height: 96px; }
    @media (max-width: 800px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `]
})
export class AttendanceComponent implements OnInit {
  classes = signal<any[]>([]);
  sections = signal<any[]>([]);
  session = signal<any>(null);
  notMarked = signal(false);
  markingMode = signal(false);
  markRows = signal<AttendanceRow[]>([]);
  loadingSession = signal(false);
  ownLoading = signal(false);
  loadingStudents = signal(false);
  saving = signal(false);
  apiError = signal<string | null>(null);
  personal = signal(false);
  own = signal<any>(null);
  children = signal<any[]>([]);
  selectedChild = '';

  view = signal<'boxes' | 'register'>('boxes');
  boxes = signal<any[]>([]);
  overviewLoading = signal(false);
  overviewError = signal<string | null>(null);
  classFilter = signal('');
  statusFilter = signal<'all' | 'pending' | 'marked'>('all');
  private autoMark = false;

  markedCount = computed(() => this.boxes().filter(b => b.marked).length);
  presentPct = computed(() => {
    const done = this.boxes().filter(b => b.marked && b.total > 0);
    const total = done.reduce((n, b) => n + b.total, 0);
    const present = done.reduce((n, b) => n + b.present, 0);
    return total ? Math.round((present / total) * 100) + '%' : '—';
  });
  groups = computed(() => {
    const cf = this.classFilter();
    const sf = this.statusFilter();
    const out: { classId: string; className: string; stage: string | null; boxes: any[] }[] = [];
    for (const b of this.boxes()) {
      if (cf && b.classId !== cf) continue;
      if (sf === 'pending' && b.marked) continue;
      if (sf === 'marked' && !b.marked) continue;
      let g = out.find(x => x.classId === b.classId);
      if (!g) { g = { classId: b.classId, className: b.className, stage: b.stage ?? null, boxes: [] }; out.push(g); }
      g.boxes.push(b);
    }
    return out;
  });

  selectedClassId = '';
  selectedSectionId = '';
  // Local date, so early-morning India time does not show yesterday.
  todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  selectedDate = this.todayStr;
  sessionClass = '';
  sessionSection = '';

  codes = ['Present', 'Absent', 'Late', 'Excused'];
  corrections = signal<any[]>([]);
  correctionCode: Record<string, string> = {};
  correctionReason: Record<string, string> = {};
  get canApprove() { return ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin'].some(r => this.auth.hasRole(r)) || this.auth.hasRole('AttendanceOfficer'); }

  get canLoad() { return this.selectedClassId && this.selectedSectionId && this.selectedDate; }
  get canMark() { return ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin'].some(r => this.auth.hasRole(r)) || this.auth.hasRole('Teacher') || this.auth.hasRole('AttendanceOfficer'); }
  get isViewer() { return this.auth.hasRole('Student') || this.auth.hasRole('Parent'); }
  get presentCount() { return this.markRows().filter(r => r.code === 'Present').length; }
  get absentCount() { return this.markRows().filter(r => r.code === 'Absent').length; }

  constructor(private api: ApiService, public ctx: SchoolContextService, private auth: AuthService) {}

  requestCorrection(row: any) {
    const reason = (this.correctionReason[row.studentId] || '').trim();
    const requestedCode = this.correctionCode[row.studentId] || 'Present';
    if (reason.length < 5) { this.apiError.set('A correction reason of at least 5 characters is required.'); return; }
    this.api.requestAttendanceCorrection(this.ctx.schoolId, {
      sessionId: this.session().id, studentId: row.studentId, requestedCode, reason
    }).subscribe({
      next: () => { this.apiError.set(null); this.loadCorrections(); },
      error: (e) => this.apiError.set(e?.error?.error || 'Could not request the correction.')
    });
  }

  decide(id: string, approve: boolean) {
    const call = approve
      ? this.api.approveAttendanceCorrection(this.ctx.schoolId, id)
      : this.api.rejectAttendanceCorrection(this.ctx.schoolId, id);
    call.subscribe({
      next: () => { this.loadCorrections(); this.loadAttendance(); },
      error: (e) => this.apiError.set(e?.error?.error || 'Could not decide this correction.')
    });
  }

  loadCorrections() {
    if (!this.canApprove || !this.ctx.schoolId) return;
    this.api.getAttendanceCorrections(this.ctx.schoolId).subscribe({ next: rows => this.corrections.set(rows ?? []) });
  }

  ngOnInit() {
    if (!this.ctx.schoolId) return;
    this.loadCorrections();
    const familyOnly = (this.auth.hasRole('Student') || this.auth.hasRole('Parent')) && !this.canMark;
    this.personal.set(familyOnly);
    if (familyOnly) {
      if (this.auth.hasRole('Student')) {
        this.api.getMyStudent(this.ctx.schoolId).subscribe({
          next: me => this.loadOwn(me.id),
          error: () => this.apiError.set('Your student record is not linked to this login.')
        });
      } else {
        this.api.getParentChildren().subscribe({
          next: rows => {
            this.children.set(rows ?? []);
            if (rows?.[0]) this.loadOwn(rows[0].studentId);
          },
          error: () => this.apiError.set('Could not load linked students.')
        });
      }
      return;
    }
    this.api.getClasses(this.ctx.schoolId).subscribe(c => this.classes.set(c));
    this.loadOverview();
  }

  loadOverview() {
    if (!this.ctx.schoolId) return;
    this.overviewLoading.set(true);
    this.overviewError.set(null);
    this.api.getAttendanceOverview(this.ctx.schoolId, this.ctx.academicYearId, this.selectedDate).subscribe({
      next: rows => { this.boxes.set(rows ?? []); this.overviewLoading.set(false); },
      error: e => {
        this.overviewLoading.set(false);
        this.overviewError.set(e?.status === 403 ? 'Your role cannot open the class registers.' : 'Could not load the classes.');
      }
    });
  }

  pct(b: any): number { return b.total ? Math.round((b.present / b.total) * 100) : 0; }

  openBox(b: any) {
    this.selectedClassId = b.classId;
    this.onClassChange(b.classId);
    this.selectedSectionId = b.sectionId;
    this.sessionClass = b.className;
    this.sessionSection = b.sectionName;
    this.autoMark = !b.marked && this.canMark;
    this.view.set('register');
    this.loadAttendance();
  }

  backToBoxes() {
    this.view.set('boxes');
    this.session.set(null);
    this.notMarked.set(false);
    this.markingMode.set(false);
    this.apiError.set(null);
    this.loadOverview();
  }

  loadOwn(studentId: string) {
    this.selectedChild = studentId;
    this.ownLoading.set(true);
    this.apiError.set(null);
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 30);
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    this.api.getStudentAttendance(this.ctx.schoolId, studentId, iso(from), iso(to)).subscribe({
      next: res => { this.own.set(res); this.ownLoading.set(false); },
      error: () => { this.ownLoading.set(false); this.apiError.set('Could not load attendance.'); }
    });
  }

  retry() {
    if (this.personal() && this.selectedChild) this.loadOwn(this.selectedChild);
    else this.loadAttendance();
  }

  codeIcon(code: string) {
    const map: Record<string, string> = { Present: 'pi pi-check', Absent: 'pi pi-times', Late: 'pi pi-clock', Excused: 'pi pi-info-circle' };
    return map[code] ?? 'pi pi-circle';
  }

  onClassChange(classId: string) {
    const cls = this.classes().find(c => c.id === classId);
    this.sections.set(cls?.sections ?? []);
    this.selectedSectionId = '';
    this.session.set(null);
    this.notMarked.set(false);
  }

  loadAttendance() {
    if (!this.canLoad) return;
    this.loadingSession.set(true);
    this.session.set(null);
    this.notMarked.set(false);
    this.markingMode.set(false);
    this.apiError.set(null);

    const cls = this.classes().find(c => c.id === this.selectedClassId);
    const sec = this.sections().find(s => s.id === this.selectedSectionId);
    this.sessionClass = cls?.name ?? '';
    this.sessionSection = sec?.name ?? '';

    this.api.getAttendance(this.ctx.schoolId, this.selectedClassId, this.selectedSectionId, this.selectedDate)
      .subscribe({
        next: (s) => { this.session.set(s); this.loadingSession.set(false); },
        error: (e) => {
          this.loadingSession.set(false);
          if (e.status === 404) {
            this.notMarked.set(true);
            if (this.autoMark) { this.autoMark = false; this.startMarking(); }
          }
          else { this.apiError.set(e?.error?.error ?? 'Failed to load attendance.'); }
        }
      });
  }

  startMarking() {
    this.loadingStudents.set(true);
    this.apiError.set(null);
    this.api.getAttendanceRoster(this.ctx.schoolId, this.ctx.academicYearId, this.selectedClassId, this.selectedSectionId)
      .subscribe({
        next: (students) => {
          this.markRows.set(students.map(s => ({
            studentId: s.studentId, studentName: `${s.firstName} ${s.lastName}`.trim(), code: 'Present', remarks: ''
          })));
          this.loadingStudents.set(false);
          if (students.length === 0) {
            this.apiError.set('No students are enrolled in this section for the selected academic year.');
            return;
          }
          this.markingMode.set(true);
        },
        error: (e) => {
          this.loadingStudents.set(false);
          this.apiError.set(e?.status === 403
            ? 'You are not assigned to take attendance for this section.'
            : (e?.error?.error ?? 'Failed to load the students of this section.'));
        }
      });
  }

  markAll(code: string) {
    this.markRows.update(rows => rows.map(r => ({ ...r, code })));
  }

  submitAttendance() {
    this.saving.set(true);
    this.apiError.set(null);
    const body = {
      academicYearId: this.ctx.academicYearId,
      classId: this.selectedClassId,
      sectionId: this.selectedSectionId,
      date: this.selectedDate,
      entries: this.markRows().map(r => ({ studentId: r.studentId, code: r.code, remarks: r.remarks || null }))
    };
    this.api.markAttendance(this.ctx.schoolId, body).subscribe({
      next: () => { this.saving.set(false); this.markingMode.set(false); this.loadAttendance(); },
      error: (e) => { this.saving.set(false); this.apiError.set(e?.error?.error ?? 'Failed to save attendance.'); }
    });
  }

  badgeClass(code: string) {
    const map: Record<string, string> = { Present: 'badge-present', Absent: 'badge-absent', Late: 'badge-late', Excused: 'badge-excused' };
    return map[code] ?? '';
  }
}
