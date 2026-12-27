import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';

interface Assignment {
  id: string; teacher: string; employeeCode: string; subject: string;
  className: string; sectionName: string; periodSlot?: string; electiveGroup?: string;
  canTakeAttendance: boolean; canSetHomework: boolean; canEnterMarks: boolean; isActive: boolean;
}

@Component({
  selector: 'app-academics',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div class="eyebrow">ACADEMIC OPERATIONS</div>
      <h1>Classes & allocation</h1>
    </div>

    <div class="tiles">
      <div class="tile t-a"><i class="pi pi-sitemap" aria-hidden="true"></i><span>Classes</span><strong>{{ classes().length }}</strong></div>
      <div class="tile t-b"><i class="pi pi-th-large" aria-hidden="true"></i><span>Sections</span><strong>{{ sectionCount() }}</strong></div>
      <div class="tile t-c"><i class="pi pi-book" aria-hidden="true"></i><span>Subjects</span><strong>{{ subjects().length }}</strong></div>
      <div class="tile t-d"><i class="pi pi-users" aria-hidden="true"></i><span>Active assignments</span><strong>{{ activeCount() }}</strong></div>
    </div>

    @if (notice()) { <div class="ok" role="status">{{ notice() }}</div> }
    @if (mapError()) { <div class="alert-error" role="alert">{{ mapError() }}</div> }

    @if (isAdmin) {
      <div class="tabs" role="tablist">
        <button type="button" [class.on]="tab === 'assign'" (click)="tab = 'assign'">Assignments</button>
        <button type="button" [class.on]="tab === 'map'" (click)="tab = 'map'">Map a teacher</button>
        <button type="button" [class.on]="tab === 'classes'" (click)="tab = 'classes'">Classes & sections</button>
        <button type="button" [class.on]="tab === 'subjects'" (click)="tab = 'subjects'">Subjects</button>
        <button type="button" [class.on]="tab === 'years'" (click)="tab = 'years'">Academic years</button>
      </div>
    }

    @if (isAdmin && tab === 'years') {
      <div class="split">
        <form class="panel" (ngSubmit)="saveYear()">
          <h2>{{ editingYearId ? 'Edit academic year' : 'New academic year' }}</h2>
          <div class="fg">
            <label class="full">Year name *<input [(ngModel)]="year.name" name="yearName" required placeholder="e.g. 2026-27" /></label>
            <label>Start *<input type="date" [(ngModel)]="year.startDate" name="yearStart" required /></label>
            <label>End *<input type="date" [(ngModel)]="year.endDate" name="yearEnd" required /></label>
            <label class="check full"><input type="checkbox" [(ngModel)]="year.isCurrent" name="yearCurrent" /> Make this the current year</label>
          </div>
          <div class="actions">
            @if (editingYearId) { <button type="button" class="ghost" (click)="clearYear()">Cancel</button> }
            <button type="submit" class="btn-primary" [disabled]="busy()">{{ editingYearId ? 'Update year' : 'Save year' }}</button>
          </div>
        </form>
        <div class="panel">
          <h2>Existing years</h2>
          <div class="chips">
            @for (row of years(); track row.id) {
              <button type="button" class="chip-edit" (click)="editYear(row)"><i class="pi pi-pencil" aria-hidden="true"></i> {{ row.name }}@if (row.isCurrent) { <em>current</em> }</button>
            } @empty { <p class="muted">No academic years yet.</p> }
          </div>
        </div>
      </div>
    }

    @if (isAdmin && tab === 'classes') {
      <div class="split">
        <div class="stack">
          <form class="panel" (ngSubmit)="saveClass()">
            <h2>{{ editingClassId ? 'Edit class' : 'New class' }}</h2>
            <div class="fg">
              <label>Class name *<input [(ngModel)]="klass.name" name="className" required placeholder="e.g. Grade 5" /></label>
              <label>Sort order<input type="number" [(ngModel)]="klass.sortOrder" name="classSort" /></label>
              <label class="full">Stage
                <select [(ngModel)]="klass.stage" name="classStage">
                  <option value="">Not set</option>
                  @for (st of stages; track st) { <option [value]="st">{{ st }}</option> }
                </select>
              </label>
            </div>
            <div class="actions">
              @if (editingClassId) { <button type="button" class="ghost" (click)="clearClass()">Cancel</button> }
              <button type="submit" class="btn-primary" [disabled]="busy()">{{ editingClassId ? 'Update class' : 'Save class' }}</button>
            </div>
          </form>
          <form class="panel" (ngSubmit)="saveSection()">
            <h2>{{ editingSectionId ? 'Edit section' : 'New section' }}</h2>
            <div class="fg">
              <label class="full">Class *
                <select [(ngModel)]="section.classId" name="sectionClass" [disabled]="!!editingSectionId">
                  <option value="">Select class</option>
                  @for (c of classes(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                </select>
              </label>
              <label>Section *<input [(ngModel)]="section.name" name="sectionName" required placeholder="e.g. A" /></label>
              <label>Capacity<input type="number" [(ngModel)]="section.capacity" name="sectionCapacity" min="1" /></label>
            </div>
            <div class="actions">
              @if (editingSectionId) { <button type="button" class="ghost" (click)="clearSection()">Cancel</button> }
              <button type="submit" class="btn-primary" [disabled]="busy()">{{ editingSectionId ? 'Update section' : 'Save section' }}</button>
            </div>
          </form>
        </div>
        <div class="panel">
          <h2>Classes and their sections</h2>
          @for (row of classes(); track row.id) {
            <div class="cls">
              <div class="cls-head"><strong>{{ row.name }}@if (row.stage) { <em class="stage">{{ row.stage }}</em> }</strong><button type="button" class="chip-edit" (click)="editClass(row)"><i class="pi pi-pencil" aria-hidden="true"></i> Edit</button></div>
              <div class="chips">
                @for (sec of row.sections || []; track sec.id) {
                  <button type="button" class="chip-edit" (click)="editSection(row.id, sec)">Section {{ sec.name }} <em>{{ sec.capacity }}</em></button>
                } @empty { <span class="muted">No sections yet</span> }
              </div>
            </div>
          } @empty { <p class="muted">No classes yet. Add the first class.</p> }
        </div>
      </div>
    }

    @if (isAdmin && tab === 'subjects') {
      <div class="split">
        <form class="panel" (ngSubmit)="saveSubject()">
          <h2>{{ editingSubjectId ? 'Edit subject' : 'New subject' }}</h2>
          <div class="fg">
            <label>Subject *<input [(ngModel)]="subject.name" name="subjectName" required placeholder="e.g. Mathematics" /></label>
            <label>Code *<input [(ngModel)]="subject.code" name="subjectCode" required placeholder="e.g. MATH" /></label>
          </div>
          <div class="actions">
            @if (editingSubjectId) { <button type="button" class="ghost" (click)="clearSubject()">Cancel</button> }
            <button type="submit" class="btn-primary" [disabled]="busy()">{{ editingSubjectId ? 'Update subject' : 'Save subject' }}</button>
          </div>
        </form>
        <div class="panel">
          <h2>Subjects</h2>
          <div class="chips">
            @for (row of subjects(); track row.id) {
              <button type="button" class="chip-edit" (click)="editSubject(row)"><i class="pi pi-pencil" aria-hidden="true"></i> {{ row.name }} <em>{{ row.code }}</em></button>
            } @empty { <p class="muted">No subjects yet.</p> }
          </div>
        </div>
      </div>
    }

    @if (isAdmin && tab === 'map') {
      <form class="panel" (ngSubmit)="create()">
        <h2>Map teacher to class, section and subject</h2>
        <p class="muted">A teacher may teach several classes or an elective group. The same period slot cannot be assigned twice in a year.</p>
        <div class="fg wide3">
          <label>Teacher *
            <select [(ngModel)]="form.employeeId" name="employeeId" required>
              <option value="">Select teacher</option>
              @for (e of employees(); track e.id) { <option [value]="e.id">{{ e.firstName }} {{ e.lastName }} ({{ e.employeeCode }})</option> }
            </select>
          </label>
          <label>Subject *
            <select [(ngModel)]="form.subjectId" name="subjectId" required>
              <option value="">Select subject</option>
              @for (s of subjects(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
            </select>
          </label>
          <label>Class *
            <select [(ngModel)]="form.classId" name="classId" (ngModelChange)="onClass()" required>
              <option value="">Select class</option>
              @for (c of classes(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </label>
          <label>Section *
            <select [(ngModel)]="form.sectionId" name="sectionId" required [disabled]="!form.classId">
              <option value="">Select section</option>
              @for (s of sections(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
            </select>
          </label>
          <label>Period slot<input [(ngModel)]="form.periodSlot" name="periodSlot" placeholder="e.g. Mon-P2" /></label>
          <label>Elective group<input [(ngModel)]="form.electiveGroup" name="electiveGroup" placeholder="Optional" /></label>
        </div>
        <div class="actions">
          <button type="submit" class="btn-primary" [disabled]="busy() || !form.employeeId || !form.subjectId || !form.classId || !form.sectionId">Save mapping</button>
        </div>
      </form>
    }

    @if (!isAdmin || tab === 'assign') {
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Teacher–Subject–Section Assignments</div>
          <div class="card-sub">Defines which teacher can take attendance, set homework and enter marks for each section.</div>
        </div>
        @if (!loading() && assignments().length) {
          <span class="count-badge">{{ assignments().length }} assignments</span>
        }
      </div>

      @if (loading()) {
        <div class="loading-row">Loading assignments…</div>
      } @else if (error()) {
        <div class="alert-error">{{ error() }}</div>
      } @else if (!assignments().length) {
        <div class="empty-state">
          <div class="empty-icon">📚</div>
          <p>No teacher assignments found for this academic year.</p>
        </div>
      } @else {
        <table class="data-table">
          <thead>
            <tr>
              <th>Teacher</th>
              <th>Subject</th>
              <th>Class & Section</th>
              <th>Period / Group</th>
              <th>Permissions</th>
              <th>Status</th>
              @if (isAdmin) { <th>Actions</th> }
            </tr>
          </thead>
          <tbody>
            @for (a of assignments(); track a.id) {
              <tr>
                <td>
                  <div class="person">
                    <div class="avatar">{{ a.teacher.split(' ')[0][0] }}{{ a.teacher.split(' ').length > 1 ? a.teacher.split(' ')[1][0] : '' }}</div>
                    <div>
                      <div class="person-name">{{ a.teacher }}</div>
                      <div class="person-code">{{ a.employeeCode }}</div>
                    </div>
                  </div>
                </td>
                <td class="subject-cell">{{ a.subject }}</td>
                <td>{{ a.className }} · {{ a.sectionName }}</td>
                <td>{{ a.periodSlot || '—' }}{{ a.electiveGroup ? ' · ' + a.electiveGroup : '' }}</td>
                <td>
                  <div class="perms">
                    @if (a.canTakeAttendance) { <span class="perm-tag">Attendance</span> }
                    @if (a.canSetHomework) { <span class="perm-tag">Homework</span> }
                    @if (a.canEnterMarks) { <span class="perm-tag">Marks</span> }
                  </div>
                </td>
                <td><span class="badge" [class.badge-success]="a.isActive" [class.badge-inactive]="!a.isActive">{{ a.isActive ? 'Active' : 'Inactive' }}</span></td>
                @if (isAdmin) {
                  <td>
                    @if (a.isActive) {
                      <button type="button" class="deactivate" (click)="deactivate(a)">Deactivate</button>
                    } @else {
                      <span>Save the same mapping again to reactivate.</span>
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
    }
  `,
  styles: [`
    .page-header { margin-bottom: 24px; }
    h1 { margin: 4px 0; font-size: 22px; font-weight: 800; color: var(--navy); }
    .card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); overflow: hidden; margin-bottom: 16px; }
    .card-header { display: flex; align-items: flex-start; justify-content: space-between; padding: 18px 20px; border-bottom: 1px solid var(--line); gap: 12px; flex-wrap: wrap; }
    .card-title { font-size: 14px; font-weight: 700; color: var(--navy); }
    .card-sub { font-size: 12px; color: var(--muted); margin-top: 2px; }
    .count-badge { background: #eaf3ff; color: #1c5cb7; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 20px; white-space: nowrap; }
    .data-table { width: 100%; border-collapse: collapse; }
    .data-table thead th { background: #f8fafc; color: #8290a4; font-size: 11px; letter-spacing: 0.6px; text-transform: uppercase; padding: 10px 20px; text-align: left; border-bottom: 1px solid var(--line); }
    .data-table tbody tr:hover { background: #fafbfd; }
    .data-table td { padding: 12px 20px; font-size: 13px; border-bottom: 1px solid var(--line); vertical-align: middle; }
    .data-table tbody tr:last-child td { border-bottom: none; }
    .person { display: flex; align-items: center; gap: 10px; }
    .avatar { width: 34px; height: 34px; border-radius: 10px; background: #e3f8f3; color: #087d68; display: grid; place-items: center; font-size: 11px; font-weight: 800; flex-shrink: 0; }
    .person-name { font-size: 13px; font-weight: 600; color: var(--navy); }
    .person-code { font-size: 11px; color: var(--muted); }
    .subject-cell { font-weight: 600; color: var(--ink); }
    .perms { display: flex; gap: 4px; flex-wrap: wrap; }
    .perm-tag { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: #f0ebff; color: #6b3fa0; }
    .badge { display: inline-block; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 20px; }
    .badge-success { background: #e5f8f1; color: #087d68; }
    .badge-inactive { background: #f1f5f9; color: #64748b; }
    .deactivate { border: 1px solid #fecaca; border-radius: 6px; background: var(--surface); color: #b91c1c; padding: 6px 9px; cursor: pointer; font: inherit; }
    .loading-row { padding: 40px; text-align: center; color: var(--muted); font-size: 13px; }
    .alert-error { margin: 16px 20px; background: #fff0f0; border: 1px solid #f5c6c6; border-radius: 8px; padding: 10px 14px; font-size: 12px; color: #c0392b; }
    .ok { margin: 12px 20px 0; background: #e5f8f1; color: #087d68; padding: 8px 12px; border-radius: 8px; font-size: 12px; }
    .empty-state { text-align: center; padding: 60px 20px; color: var(--muted); }
    .empty-icon { font-size: 36px; margin-bottom: 10px; }
    .empty-state p { font-size: 13px; margin: 0; }
    .map-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; padding: 16px 20px 20px; }
    .map-form label { font-size: 11px; font-weight: 700; color: var(--muted); display: flex; flex-direction: column; gap: 6px; }
    .map-form select, .map-form input, .map-form button { font: inherit; padding: 8px; border-radius: 8px; border: 1px solid var(--line); }
    .map-form button { background: var(--primary); color: white; border: 0; align-self: end; cursor: pointer; font-weight: 700; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { --c: #047857; display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 19px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .tile span { font-size: 12px; font-weight: 700; color: var(--muted); } .tile strong { font-size: 26px; line-height: 1; }
    .t-b { --c: #0369a1; } .t-c { --c: #6d28d9; } .t-d { --c: #c2410c; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; padding: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
    .tabs button { padding: 8px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-size: 13px; font-weight: 650; cursor: pointer; }
    .tabs button.on { background: var(--page-accent, #047857); border-color: var(--page-accent, #047857); color: #fff; }
    .split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; margin-bottom: 14px; }
    .stack { display: grid; gap: 14px; }
    .panel { background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--page-accent, #047857); border-radius: 14px; padding: 16px 18px; box-shadow: var(--shadow-sm); margin-bottom: 14px; }
    .split .panel { margin-bottom: 0; }
    .panel h2 { margin: 0 0 10px; font-size: 16px; }
    .muted { color: var(--muted); font-size: 13px; margin: 0 0 10px; }
    .fg { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .fg.wide3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .fg .full { grid-column: 1 / -1; }
    .fg label { display: grid; gap: 5px; font-size: 12px; font-weight: 700; color: var(--muted); min-width: 0; }
    .fg label.check { display: flex; align-items: center; gap: 8px; color: var(--ink); }
    .fg input:not([type=checkbox]), .fg select { width: 100%; box-sizing: border-box; height: 40px; font: inherit; font-size: 14px; font-weight: 400; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); }
    .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
    .ghost { height: 38px; padding: 0 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip-edit { display: inline-flex; gap: 6px; align-items: center; padding: 6px 12px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
    .chip-edit:hover { border-color: var(--page-accent, #047857); }
    .chip-edit em { font-style: normal; font-size: 11px; color: var(--muted); }
    .stage { margin-left: 8px; padding: 2px 8px; border-radius: 999px; font-style: normal; font-size: 11px; font-weight: 800; background: var(--primary-soft); color: var(--primary); }
    .cls { padding: 10px 0; border-bottom: 1px solid var(--line); }
    .cls:last-child { border-bottom: 0; }
    .cls-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .card { border-left: 5px solid var(--page-accent, #047857); }
    .ok, .alert-error { margin: 0 0 12px; }
    .data-table { min-width: 760px; }
    .card { overflow-x: auto; }
    @media (max-width: 900px) { .tiles { grid-template-columns: 1fr 1fr; } .split { grid-template-columns: 1fr; } .fg.wide3 { grid-template-columns: 1fr 1fr; } }
    @media (max-width: 600px) { .fg, .fg.wide3 { grid-template-columns: 1fr; } }
    .edit-row { margin: 0 20px 8px 0; border: 1px solid var(--line); background: var(--surface); color: var(--navy); border-radius: 8px; padding: 6px 10px; cursor: pointer; font: inherit; font-size: 12px; }
  `]
})
export class AcademicsComponent implements OnInit {
  isAdmin = false;
  tab: 'assign' | 'map' | 'classes' | 'subjects' | 'years' = 'assign';
  assignments = signal<Assignment[]>([]);
  employees = signal<any[]>([]);
  subjects = signal<any[]>([]);
  classes = signal<any[]>([]);
  sections = signal<any[]>([]);
  loading = signal(true);
  busy = signal(false);
  error = signal<string | null>(null);
  mapError = signal<string | null>(null);
  notice = signal<string | null>(null);
  form = { employeeId: '', subjectId: '', classId: '', sectionId: '', periodSlot: '', electiveGroup: '' };
  years = signal<any[]>([]);
  editingYearId = '';
  editingClassId = '';
  editingSectionId = '';
  editingSubjectId = '';
  year = { name: '', startDate: '', endDate: '', isCurrent: false };
  klass = { name: '', sortOrder: 0, stage: '' };
  stages = ['Pre-primary', 'Primary', 'Middle', 'High', 'Senior secondary'];
  section = { classId: '', name: '', capacity: 40 };
  subject = { name: '', code: '', isLanguage: false };

  constructor(private api: ApiService, public ctx: SchoolContextService, auth: AuthService) {
    this.isAdmin = ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin'].some(r => auth.hasRole(r));
  }

  ngOnInit() {
    if (!this.ctx.schoolId || !this.ctx.academicYearId) { this.loading.set(false); return; }
    this.load();
    if (this.isAdmin) {
      this.api.getEmployees(this.ctx.schoolId, 1, 100).subscribe({ next: r => this.employees.set(r.items || []) });
      this.api.getAcademicYears(this.ctx.schoolId).subscribe({ next: rows => this.years.set(rows ?? []) });
    }
    this.api.getSubjects(this.ctx.schoolId).subscribe({ next: s => this.subjects.set(s) });
    this.api.getClasses(this.ctx.schoolId).subscribe({ next: c => this.classes.set(c) });
  }

  sectionCount() { return this.classes().reduce((n, c) => n + (c.sections?.length || 0), 0); }
  activeCount() { return this.assignments().filter(a => a.isActive).length; }

  onClass() {
    const cls = this.classes().find(c => c.id === this.form.classId);
    this.sections.set(cls?.sections || []);
    this.form.sectionId = '';
  }

  editYear(row: any) {
    this.editingYearId = row.id;
    this.year = { name: row.name, startDate: String(row.startDate).slice(0, 10), endDate: String(row.endDate).slice(0, 10), isCurrent: !!row.isCurrent };
  }
  clearYear() { this.editingYearId = ''; this.year = { name: '', startDate: '', endDate: '', isCurrent: false }; }
  editClass(row: any) { this.editingClassId = row.id; this.klass = { name: row.name, sortOrder: row.sortOrder, stage: row.stage ?? '' }; }
  clearClass() { this.editingClassId = ''; this.klass = { name: '', sortOrder: 0, stage: '' }; }
  editSection(classId: string, row: any) {
    this.editingSectionId = row.id;
    this.section = { classId, name: row.name, capacity: row.capacity };
  }
  clearSection() { this.editingSectionId = ''; this.section = { classId: '', name: '', capacity: 40 }; }
  editSubject(row: any) { this.editingSubjectId = row.id; this.subject = { name: row.name, code: row.code, isLanguage: !!row.isLanguage }; }
  clearSubject() { this.editingSubjectId = ''; this.subject = { name: '', code: '', isLanguage: false }; }

  saveYear() {
    if (!this.year.name || !this.year.startDate || !this.year.endDate) return;
    this.busy.set(true);
    const call = this.editingYearId
      ? this.api.updateAcademicYear(this.ctx.schoolId, this.editingYearId, this.year)
      : this.api.saveAcademicYear(this.ctx.schoolId, this.year);
    call.subscribe({
      next: () => { this.busy.set(false); this.notice.set('Academic year saved.'); this.clearYear(); this.api.getAcademicYears(this.ctx.schoolId).subscribe(rows => this.years.set(rows ?? [])); },
      error: (e) => { this.busy.set(false); this.mapError.set(e?.error?.error || 'Could not save the academic year.'); }
    });
  }

  saveClass() {
    if (!this.klass.name) return;
    this.busy.set(true);
    const call = this.editingClassId
      ? this.api.updateClass(this.ctx.schoolId, this.editingClassId, this.klass)
      : this.api.saveClass(this.ctx.schoolId, this.klass);
    call.subscribe({
      next: () => { this.busy.set(false); this.notice.set('Class saved.'); this.clearClass(); this.api.getClasses(this.ctx.schoolId).subscribe(c => this.classes.set(c)); },
      error: (e) => { this.busy.set(false); this.mapError.set(e?.error?.error || 'Could not save the class.'); }
    });
  }

  saveSection() {
    if (!this.section.classId || !this.section.name || this.section.capacity <= 0) return;
    this.busy.set(true);
    const body = { name: this.section.name, capacity: this.section.capacity };
    const call = this.editingSectionId
      ? this.api.updateSection(this.ctx.schoolId, this.editingSectionId, body)
      : this.api.saveSection(this.ctx.schoolId, this.section.classId, body);
    call.subscribe({
      next: () => { this.busy.set(false); this.notice.set('Section saved.'); this.clearSection(); this.api.getClasses(this.ctx.schoolId).subscribe(c => this.classes.set(c)); },
      error: (e) => { this.busy.set(false); this.mapError.set(e?.error?.error || 'Could not save the section.'); }
    });
  }

  saveSubject() {
    if (!this.subject.name || !this.subject.code) return;
    this.busy.set(true);
    const body = { name: this.subject.name, code: this.subject.code, isLanguage: this.subject.isLanguage };
    const call = this.editingSubjectId
      ? this.api.updateSubject(this.ctx.schoolId, this.editingSubjectId, body)
      : this.api.saveSubject(this.ctx.schoolId, body);
    call.subscribe({
      next: () => { this.busy.set(false); this.notice.set('Subject saved.'); this.clearSubject(); this.api.getSubjects(this.ctx.schoolId).subscribe(s => this.subjects.set(s)); },
      error: (e) => { this.busy.set(false); this.mapError.set(e?.error?.error || 'Could not save the subject.'); }
    });
  }

  load() {
    this.loading.set(true);
    this.api.getTeacherAssignments(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
      next: (data) => { this.assignments.set(data); this.loading.set(false); },
      error: (e) => { this.error.set(e?.error?.message ?? 'Failed to load assignments.'); this.loading.set(false); }
    });
  }

  create() {
    this.mapError.set(null);
    this.notice.set(null);
    this.busy.set(true);
    this.api.createTeacherAssignment(this.ctx.schoolId, {
      academicYearId: this.ctx.academicYearId,
      employeeId: this.form.employeeId,
      subjectId: this.form.subjectId,
      classId: this.form.classId,
      sectionId: this.form.sectionId,
      periodSlot: this.form.periodSlot || null,
      electiveGroup: this.form.electiveGroup || null
    }).subscribe({
      next: () => {
        this.busy.set(false);
        this.notice.set('Teacher mapping saved.');
        this.load();
      },
      error: e => {
        this.busy.set(false);
        this.mapError.set(e?.error?.error || 'Could not save mapping (period clash or duplicate).');
      }
    });
  }

  deactivate(assignment: Assignment) {
    this.mapError.set(null);
    this.notice.set(null);
    this.api.deactivateTeacherAssignment(this.ctx.schoolId, assignment.id).subscribe({
      next: () => {
        this.notice.set('Teacher mapping deactivated.');
        this.load();
      },
      error: e => this.mapError.set(e?.error?.error || 'Could not deactivate mapping.')
    });
  }
}
