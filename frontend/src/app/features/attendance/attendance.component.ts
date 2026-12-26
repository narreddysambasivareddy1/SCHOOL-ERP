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
    <!-- Filters -->
    <div class="filter-bar">
      <div class="filter-group">
        <label>Class</label>
        <select [(ngModel)]="selectedClassId" (ngModelChange)="onClassChange($event)">
          <option value="">Select class</option>
          @for (c of classes(); track c.id) {
            <option [value]="c.id">{{ c.name }}</option>
          }
        </select>
      </div>
      <div class="filter-group">
        <label>Section</label>
        <select [(ngModel)]="selectedSectionId" [disabled]="!selectedClassId">
          <option value="">Select section</option>
          @for (s of sections(); track s.id) {
            <option [value]="s.id">{{ s.name }}</option>
          }
        </select>
      </div>
      <div class="filter-group">
        <label>Date</label>
        <input type="date" [(ngModel)]="selectedDate" [max]="todayStr" />
      </div>
      <button class="btn-primary" (click)="loadAttendance()" [disabled]="!canLoad || loadingSession()">
        {{ loadingSession() ? 'Loading…' : 'View' }}
      </button>
    </div>

    @if (apiError()) {
      <div class="alert-error" role="alert">{{ apiError() }} <button type="button" (click)="retry()">Try again</button></div>
    }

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

    @if (!session() && !notMarked() && !markingMode() && !loadingSession() && !apiError()) {
      <div class="empty-state">
        <i class="pi pi-check-square empty-icon" aria-hidden="true"></i>
        <p>Select a class, section and date, then choose View.</p>
      </div>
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

  selectedClassId = '';
  selectedSectionId = '';
  selectedDate = new Date().toISOString().split('T')[0];
  todayStr = new Date().toISOString().split('T')[0];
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
          if (e.status === 404) { this.notMarked.set(true); }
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
