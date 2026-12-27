import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';

interface GridRow { studentId: string; code: string; name: string; marks: number | null; absent: boolean; remarks: string; }
interface StudentHit { id: string; firstName: string; lastName: string; studentCode: string; className?: string; sectionName?: string; }

@Component({
  selector: 'app-examinations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div class="eyebrow">ACADEMICS</div>
      <h1>Examinations & results</h1>
      <p class="text-muted">Enter marks for a class and subject, then publish. Students and parents only see published results for their own record.</p>
    </div>

    @if (canCreate) {
      <form class="card" (ngSubmit)="create()">
        <strong>Create examination</strong>
        <div class="row">
          <input [(ngModel)]="name" name="name" placeholder="Name e.g. Term 1" required aria-label="Examination name" />
          <input [(ngModel)]="term" name="term" placeholder="Term / assessment type" aria-label="Term" />
          <button class="btn-primary" type="submit" [disabled]="saving() || !name.trim()">Create</button>
        </div>
      </form>
    }

    @if (error()) {
      <div class="alert" role="alert">
        <span>{{ error() }}</span>
        <button type="button" (click)="ngOnInit()">Try again</button>
      </div>
    }
    @if (notice()) { <div class="ok" role="status">{{ notice() }}</div> }

    @if (loading()) {
      <div class="skeleton" aria-busy="true" aria-label="Loading examinations">
        <span></span><span></span><span></span>
      </div>
    } @else if (!exams().length && !error()) {
      <div class="empty">
        <i class="pi pi-file" aria-hidden="true"></i>
        <strong>No examinations yet</strong>
        @if (canCreate) {
          <p>Create an examination for this academic year using the form above.</p>
        } @else {
          <p>Published results appear here.</p>
        }
      </div>
    } @else if (exams().length) {
      <div class="xtiles">
        <div class="xt xt-blue"><i class="pi pi-file-edit" aria-hidden="true"></i><small>Examinations</small><strong>{{ visibleExams().length }}</strong></div>
        <div class="xt xt-green"><i class="pi pi-check-circle" aria-hidden="true"></i><small>Published</small><strong>{{ publishedCount() }}</strong></div>
        <div class="xt xt-amber"><i class="pi pi-pencil" aria-hidden="true"></i><small>Drafts</small><strong>{{ visibleExams().length - publishedCount() }}</strong></div>
      </div>
      <div class="list">
        @for (e of visibleExams(); track e.id) {
          <div class="item" [class.pub]="e.isPublished">
            <div>
              <strong>{{ e.name }}</strong>
              <small>
                <span>{{ e.term || '—' }}</span>
                <span class="state" [class.live]="e.isPublished">
                  <i [class]="e.isPublished ? 'pi pi-check-circle' : 'pi pi-pencil'" aria-hidden="true"></i>
                  {{ e.isPublished ? 'Published' : 'Draft' }}
                </span>
              </small>
            </div>
            <div class="actions">
              @if (canEnter && !e.isPublished) {
                <button class="btn-primary" type="button" (click)="startMarks(e)">Enter marks</button>
              }
              @if (e.isPublished || canEnter) {
                <button class="btn-ghost" type="button" (click)="startResult(e)">Marksheet</button>
              }
              @if (canPublish && !e.isPublished) {
                <button class="btn-ghost" type="button" (click)="publish(e)" [disabled]="saving()">Publish</button>
              }
            </div>
          </div>
        }
      </div>
    }

    <!-- Marks entry grid -->
    @if (marksExam()) {
      <section class="card" aria-label="Marks entry">
        <div class="head">
          <strong>Enter marks · {{ marksExam().name }}</strong>
          <button class="btn-ghost" type="button" (click)="marksExam.set(null)">Close</button>
        </div>
        <div class="row pick">
          <label>Class
            <select [(ngModel)]="classId" (ngModelChange)="onClass()" name="gridClass">
              <option value="">Select class</option>
              @for (c of classOptions(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </label>
          <label>Section
            <select [(ngModel)]="sectionId" (ngModelChange)="onSection()" name="gridSection" [disabled]="!classId">
              <option value="">Select section</option>
              @for (s of sectionOptions(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
            </select>
          </label>
          <label>Subject
            <select [(ngModel)]="subjectId" (ngModelChange)="loadSheet()" name="gridSubject" [disabled]="!sectionId">
              <option value="">Select subject</option>
              @for (s of subjectOptions(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
            </select>
          </label>
          <label>Maximum marks
            <input type="number" min="1" step="0.5" [(ngModel)]="maxMarks" name="gridMax" />
          </label>
        </div>

        @if (!canEnterAny()) {
          <p class="text-muted">You have no class and subject assigned for marks entry. Ask an administrator to assign you in Classes &amp; allocation.</p>
        }

        @if (sheetLoading()) {
          <div class="skeleton" aria-busy="true" aria-label="Loading class list"><span></span><span></span><span></span></div>
        } @else if (sheetLoaded()) {
          @if (!rows().length) {
            <div class="empty"><i class="pi pi-users" aria-hidden="true"></i><strong>No students in this section</strong><p>No students are currently enrolled in this class and section for the selected academic year.</p></div>
          } @else {
            <div class="table-scroll">
              <table class="grid">
                <thead><tr><th>Student</th><th>Marks (out of {{ maxMarks }})</th><th>Absent</th><th>Remarks</th></tr></thead>
                <tbody>
                  @for (r of rows(); track r.studentId) {
                    <tr [class.bad]="rowError(r)">
                      <td><strong>{{ r.name }}</strong><br /><span class="text-muted">{{ r.code }}</span></td>
                      <td>
                        <input type="number" min="0" [attr.max]="maxMarks" step="0.5" [(ngModel)]="r.marks" [name]="'m' + r.studentId"
                          [disabled]="r.absent" [attr.aria-label]="'Marks for ' + r.name" [attr.aria-invalid]="!!rowError(r)" />
                        @if (rowError(r)) { <small class="err">{{ rowError(r) }}</small> }
                      </td>
                      <td><input type="checkbox" [(ngModel)]="r.absent" [name]="'a' + r.studentId" (ngModelChange)="r.marks = null" [attr.aria-label]="r.name + ' absent'" /></td>
                      <td><input type="text" [(ngModel)]="r.remarks" [name]="'r' + r.studentId" placeholder="Optional" [attr.aria-label]="'Remarks for ' + r.name" /></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="foot">
              <span class="text-muted">{{ enteredCount() }} of {{ rows().length }} entered. Students left blank are not saved.</span>
              <button class="btn-primary" type="button" (click)="saveGrid()" [disabled]="saving() || !enteredCount() || hasRowErrors()">
                {{ saving() ? 'Saving…' : 'Save marks' }}
              </button>
            </div>
          }
        }
      </section>
    }

    <!-- Marksheet -->
    @if (resultExam()) {
      <section class="card" aria-label="Marksheet">
        <div class="head">
          <strong>Marksheet · {{ resultExam().name }}</strong>
          <button class="btn-ghost" type="button" (click)="closeResult()">Close</button>
        </div>

        @if (canEnter) {
          <label class="block">Find a student by name or admission number
            <input type="search" class="wide" autocomplete="off" [ngModel]="search" (ngModelChange)="onSearch($event)" name="resultSearch" placeholder="e.g. Ananya or S1" />
          </label>
          @if (searching()) { <p class="text-muted">Searching…</p> }
          @else if (search.trim() && !hits().length) { <p class="text-muted">No student matches “{{ search.trim() }}”.</p> }
          @else if (hits().length) {
            <ul class="hits">
              @for (s of hits(); track s.id) {
                <li><button type="button" (click)="pick(s)"><strong>{{ s.firstName }} {{ s.lastName }}</strong><span>{{ s.studentCode }}@if (s.className) { · {{ s.className }} {{ s.sectionName }} }</span></button></li>
              }
            </ul>
          }
        } @else if (children().length > 1) {
          <label class="block">Student
            <select [ngModel]="resultStudentId" (ngModelChange)="chooseChild($event)" name="resultChild">
              @for (c of children(); track c.studentId) { <option [value]="c.studentId">{{ c.firstName }} {{ c.lastName }}</option> }
            </select>
          </label>
        }

        @if (resultLoading()) {
          <div class="skeleton" aria-busy="true" aria-label="Loading marksheet"><span></span><span></span></div>
        } @else if (result()) {
          <div class="sheet" id="marksheet">
            <div class="sheet-head">
              <div>
                <h2>{{ result().examName }}</h2>
                <p class="text-muted">{{ result().term || 'Examination' }}</p>
              </div>
              <div class="sheet-student">
                <strong>{{ result().studentName }}</strong>
                <span>{{ result().studentCode }}@if (result().className) { · {{ result().className }} {{ result().sectionName }} }</span>
              </div>
            </div>
            @if (!result().marks?.length) {
              <p class="text-muted">No marks have been entered for this student yet.</p>
            } @else {
              <table class="grid sheet-table">
                <thead><tr><th>Subject</th><th class="num">Marks</th><th class="num">Out of</th><th>Remarks</th></tr></thead>
                <tbody>
                  @for (m of result().marks; track m.subject) {
                    <tr>
                      <td>{{ m.subject }}</td>
                      <td class="num">{{ m.isAbsent ? 'Absent' : m.marksObtained }}</td>
                      <td class="num">{{ m.maxMarks }}</td>
                      <td>{{ m.remarks || '' }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr><th>Total</th><th class="num">{{ result().total }}</th><th class="num">{{ result().maxTotal }}</th><th>{{ result().percentage }}%</th></tr>
                </tfoot>
              </table>
              <div class="foot"><span class="text-muted">Absent counts as zero in the total.</span><button class="btn-ghost" type="button" (click)="print()">Print marksheet</button></div>
            }
          </div>
        } @else if (!canEnter && !resultStudentId) {
          <p class="text-muted">{{ selfName ? 'Loading your result…' : 'No student is linked to this login.' }}</p>
        } @else if (canEnter) {
          <p class="text-muted">Search for a student to see their marksheet.</p>
        }
      </section>
    }
  `,
  styles: [`
    :host { display: block; }
    .card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 16px; margin-bottom: 16px; box-shadow: var(--shadow-sm); display: grid; gap: 12px; }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: end; }
    .row.pick label, label.block { display: grid; gap: 4px; font-size: 12px; font-weight: 650; color: var(--muted); }
    input, select { height: 36px; border: 1px solid var(--line); border-radius: 8px; padding: 0 10px; min-width: 140px; background: var(--surface); color: var(--ink); font: inherit; font-size: 13px; }
    input.wide { width: 100%; max-width: 480px; }
    input:focus, select:focus { outline: 2px solid var(--primary); outline-offset: 1px; }
    .btn-primary, .btn-ghost { height: 36px; border-radius: 8px; padding: 0 14px; font: inherit; font-weight: 650; cursor: pointer; }
    .btn-primary { border: 0; background: var(--primary); color: #fff; }
    .btn-primary:disabled, .btn-ghost:disabled { opacity: .55; cursor: not-allowed; }
    .btn-ghost { border: 1px solid var(--line); background: transparent; color: var(--ink); }
    .xtiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 14px; }
    .xt { --c: var(--primary); display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; padding: 14px; border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow-sm); }
    .xt i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 18px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .xt small { color: var(--muted); font-size: 12px; font-weight: 700; } .xt strong { font-size: 24px; line-height: 1.1; }
    .xt-blue { --c: #2563eb; } .xt-green { --c: #059669; } .xt-amber { --c: #d97706; }
    .item { border-left: 5px solid #d97706 !important; border-radius: 14px !important; } .item.pub { border-left-color: #059669 !important; }
    .list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
    .item { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; box-shadow: var(--shadow-sm); }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .item small { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--muted); font-size: 12px; margin-top: 4px; }
    .state { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; background: var(--warn-soft); color: var(--warn); font-weight: 650; }
    .state.live { background: var(--success-soft); color: var(--success); }
    .table-scroll { overflow-x: auto; }
    table.grid { width: 100%; border-collapse: collapse; font-size: 13px; }
    table.grid th, table.grid td { padding: 8px 10px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: middle; }
    table.grid th { color: var(--muted); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }
    table.grid .num { text-align: right; }
    table.grid td input[type=number] { width: 110px; min-width: 0; }
    table.grid td input[type=text] { width: 100%; min-width: 120px; }
    table.grid td input[type=checkbox] { min-width: 0; width: 18px; height: 18px; }
    tr.bad td { background: var(--danger-soft); }
    .err { display: block; color: var(--danger); font-size: 11px; margin-top: 2px; }
    .foot { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
    .hits { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; max-height: 240px; overflow: auto; }
    .hits button { display: flex; justify-content: space-between; gap: 12px; width: 100%; text-align: left; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); padding: 8px 12px; cursor: pointer; font: inherit; font-size: 13px; }
    .hits button span { color: var(--muted); }
    .hits button:hover { border-color: var(--primary); background: var(--primary-soft); }
    .sheet { border: 1px solid var(--line); border-radius: 10px; padding: 16px; display: grid; gap: 12px; }
    .sheet-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; }
    .sheet-head h2 { margin: 0; font-size: 18px; }
    .sheet-head p { margin: 2px 0 0; }
    .sheet-student { display: grid; text-align: right; }
    .sheet-student span { color: var(--muted); font-size: 12px; }
    .empty { display: grid; justify-items: start; gap: 6px; padding: 20px; color: var(--muted); background: var(--surface); border: 1px dashed var(--line); border-radius: 12px; }
    .empty i { color: var(--primary); font-size: 22px; }
    .empty strong { color: var(--ink); }
    .empty p { margin: 0; }
    .alert { display: flex; gap: 12px; align-items: center; justify-content: space-between; background: var(--danger-soft); color: var(--danger); padding: 10px 12px; border-radius: 8px; margin-bottom: 12px; }
    .alert button { border: 1px solid var(--danger); background: var(--surface); color: var(--danger); border-radius: 8px; padding: 6px 10px; cursor: pointer; font-weight: 650; }
    .ok { background: var(--success-soft); color: var(--success); padding: 10px 12px; border-radius: 8px; margin-bottom: 12px; }
    .skeleton { display: grid; gap: 8px; margin-bottom: 8px; }
    .skeleton span { display: block; height: 44px; border-radius: 10px; background: linear-gradient(90deg, var(--line), var(--surface), var(--line)); background-size: 200% 100%; animation: shine 1.2s linear infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (max-width: 640px) { .sheet-student { text-align: left; } .row.pick > label, .row.pick input, .row.pick select { width: 100%; } }
  `]
})
export class ExaminationsComponent implements OnInit, OnDestroy {
  exams = signal<any[]>([]);
  classes = signal<any[]>([]);
  subjects = signal<any[]>([]);
  assignments = signal<any[]>([]);
  children = signal<any[]>([]);
  loading = signal(true);
  saving = signal(false);
  error = signal<string | null>(null);
  notice = signal<string | null>(null);
  name = '';
  term = '';

  marksExam = signal<any>(null);
  classId = '';
  sectionId = '';
  subjectId = '';
  maxMarks = 100;
  rows = signal<GridRow[]>([]);
  sheetLoading = signal(false);
  sheetLoaded = signal(false);

  resultExam = signal<any>(null);
  result = signal<any>(null);
  resultLoading = signal(false);
  resultStudentId = '';
  selfName = '';
  search = '';
  hits = signal<StudentHit[]>([]);
  searching = signal(false);

  canCreate = false;
  canEnter = false;
  canPublish = false;
  private isTeacherOnly = false;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchSeq = 0;

  constructor(private api: ApiService, public ctx: SchoolContextService, private auth: AuthService) {
    const admin = ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin'].some(r => auth.hasRole(r));
    // Same roles the API allows (Teaching / Leadership).
    this.canCreate = admin || auth.hasRole('Teacher');
    this.canEnter = this.canCreate;
    this.canPublish = admin || auth.hasRole('CampusAdmin');
    this.isTeacherOnly = !admin && !auth.hasRole('CampusAdmin') && auth.hasRole('Teacher');
  }

  enteredCount = computed(() => this.rows().filter(r => r.absent || (r.marks !== null && r.marks !== undefined && (r.marks as any) !== '')).length);

  publishedCount(): number { return this.visibleExams().filter((e: any) => e.isPublished).length; }

  visibleExams() {
    const all = this.exams();
    if (this.auth.hasRole('Student') || this.auth.hasRole('Parent')) return all.filter(e => e.isPublished);
    return all;
  }

  ngOnInit() {
    this.error.set(null);
    if (!this.ctx.schoolId || !this.ctx.academicYearId) { this.loading.set(false); return; }
    this.loading.set(true);
    this.api.getExaminations(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
      next: d => { this.exams.set(d); this.loading.set(false); },
      error: () => { this.error.set('Could not load examinations.'); this.loading.set(false); }
    });
    if (this.canEnter) {
      this.api.getClasses(this.ctx.schoolId).subscribe({ next: rows => this.classes.set(rows ?? []) });
      this.api.getSubjects(this.ctx.schoolId).subscribe({ next: rows => this.subjects.set(rows ?? []) });
      if (this.isTeacherOnly) {
        this.api.getTeacherAssignments(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
          next: rows => this.assignments.set((rows ?? []).filter((a: any) => a.canEnterMarks !== false)),
          error: () => this.error.set('Could not load your teaching assignments.')
        });
      }
    } else if (this.auth.hasRole('Student')) {
      this.api.getMyStudent(this.ctx.schoolId).subscribe({
        next: me => { this.resultStudentId = me.id; this.selfName = `${me.firstName} ${me.lastName}`; this.autoLoadResult(); }
      });
    } else if (this.auth.hasRole('Parent')) {
      this.api.getParentChildren().subscribe({
        next: rows => { this.children.set(rows ?? []); this.resultStudentId = rows?.[0]?.studentId ?? ''; this.autoLoadResult(); }
      });
    }
  }

  ngOnDestroy() { if (this.searchTimer) clearTimeout(this.searchTimer); }

  create() {
    if (!this.name.trim()) return;
    this.saving.set(true);
    this.notice.set(null);
    this.api.createExamination(this.ctx.schoolId, {
      name: this.name.trim(), term: this.term.trim() || null, academicYearId: this.ctx.academicYearId
    }).subscribe({
      next: () => { this.saving.set(false); this.name = ''; this.term = ''; this.notice.set('Examination created.'); this.ngOnInit(); },
      error: (e) => { this.error.set(e?.error?.error ?? 'Could not create the examination.'); this.saving.set(false); }
    });
  }

  publish(exam: any) {
    if (!confirm(`Publish “${exam.name}”? Students and parents will see the results and marks can no longer be changed.`)) return;
    this.saving.set(true);
    this.error.set(null);
    this.api.publishExam(this.ctx.schoolId, exam.id).subscribe({
      next: () => { this.saving.set(false); this.notice.set('Results published.'); this.marksExam.set(null); this.ngOnInit(); },
      error: (e) => { this.saving.set(false); this.error.set(e?.error?.error ?? 'Publish failed.'); }
    });
  }

  // ── Marks grid ────────────────────────────────────────────────
  startMarks(exam: any) {
    this.marksExam.set(exam);
    this.resultExam.set(null);
    this.result.set(null);
    this.classId = this.sectionId = this.subjectId = '';
    this.rows.set([]);
    this.sheetLoaded.set(false);
    this.notice.set(null);
  }

  canEnterAny() { return !this.isTeacherOnly || this.assignments().length > 0; }

  classOptions() {
    if (!this.isTeacherOnly) return this.classes();
    const ids = new Set(this.assignments().map(a => a.classId));
    return this.classes().filter(c => ids.has(c.id));
  }

  sectionOptions() {
    const sections = this.classes().find(c => c.id === this.classId)?.sections ?? [];
    if (!this.isTeacherOnly) return sections;
    const ids = new Set(this.assignments().filter(a => a.classId === this.classId).map(a => a.sectionId));
    return sections.filter((s: any) => ids.has(s.id));
  }

  subjectOptions() {
    if (!this.isTeacherOnly) return this.subjects();
    const ids = new Set(this.assignments().filter(a => a.sectionId === this.sectionId).map(a => a.subjectId));
    return this.subjects().filter(s => ids.has(s.id));
  }

  onClass() { this.sectionId = ''; this.subjectId = ''; this.rows.set([]); this.sheetLoaded.set(false); }
  onSection() { this.subjectId = ''; this.rows.set([]); this.sheetLoaded.set(false); }

  loadSheet() {
    const exam = this.marksExam();
    if (!exam || !this.classId || !this.sectionId || !this.subjectId) return;
    this.sheetLoading.set(true);
    this.sheetLoaded.set(false);
    this.error.set(null);
    this.api.getMarksSheet(this.ctx.schoolId, exam.id, this.classId, this.sectionId, this.subjectId).subscribe({
      next: sheet => {
        const students = sheet.students ?? [];
        const firstMax = students.find((s: any) => s.maxMarks)?.maxMarks;
        if (firstMax) this.maxMarks = Number(firstMax);
        this.rows.set(students.map((s: any) => ({
          studentId: s.studentId, code: s.studentCode, name: s.studentName,
          marks: s.marksObtained ?? null, absent: !!s.isAbsent, remarks: s.remarks ?? ''
        })));
        this.sheetLoading.set(false);
        this.sheetLoaded.set(true);
      },
      error: (e) => {
        this.sheetLoading.set(false);
        this.error.set(e?.status === 403 ? 'You are not assigned to enter marks for this class and subject.' : (e?.error?.error ?? 'Could not load the class list.'));
      }
    });
  }

  rowError(r: GridRow): string | null {
    if (r.absent || r.marks === null || r.marks === undefined || (r.marks as any) === '') return null;
    const v = Number(r.marks);
    if (Number.isNaN(v)) return 'Enter a number.';
    if (v < 0) return 'Cannot be negative.';
    if (v > Number(this.maxMarks)) return `Cannot be more than ${this.maxMarks}.`;
    return null;
  }

  hasRowErrors() { return !(Number(this.maxMarks) > 0) || this.rows().some(r => !!this.rowError(r)); }

  saveGrid() {
    const exam = this.marksExam();
    if (!exam || this.hasRowErrors()) return;
    const entries = this.rows()
      .filter(r => r.absent || (r.marks !== null && r.marks !== undefined && (r.marks as any) !== ''))
      .map(r => ({
        studentId: r.studentId, subjectId: this.subjectId,
        marksObtained: r.absent ? null : Number(r.marks),
        maxMarks: Number(this.maxMarks), isAbsent: r.absent, remarks: r.remarks?.trim() || null
      }));
    if (!entries.length) { this.error.set('Enter at least one mark.'); return; }
    this.saving.set(true);
    this.error.set(null);
    this.api.enterMarks(this.ctx.schoolId, exam.id, entries).subscribe({
      next: (r) => { this.saving.set(false); this.notice.set(`Saved marks for ${r.saved} student(s).`); this.loadSheet(); },
      error: (e) => { this.saving.set(false); this.error.set(e?.error?.error ?? 'Could not save marks.'); }
    });
  }

  // ── Marksheet ─────────────────────────────────────────────────
  startResult(exam: any) {
    this.resultExam.set(exam);
    this.marksExam.set(null);
    this.result.set(null);
    this.search = '';
    this.hits.set([]);
    this.autoLoadResult();
  }

  closeResult() { this.resultExam.set(null); this.result.set(null); }

  private autoLoadResult() {
    if (!this.canEnter && this.resultExam() && this.resultStudentId) this.loadResult();
  }

  chooseChild(id: string) { this.resultStudentId = id; this.loadResult(); }

  onSearch(value: string) {
    this.search = value;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (!value.trim()) { this.hits.set([]); this.searching.set(false); return; }
    this.searching.set(true);
    this.searchTimer = setTimeout(() => {
      const seq = ++this.searchSeq;
      this.api.getStudents(this.ctx.schoolId, this.ctx.academicYearId, 1, 15, value.trim()).subscribe({
        next: page => { if (seq === this.searchSeq) { this.hits.set(page.items ?? []); this.searching.set(false); } },
        error: () => { if (seq === this.searchSeq) { this.searching.set(false); this.error.set('Could not search students.'); } }
      });
    }, 300);
  }

  pick(s: StudentHit) {
    this.resultStudentId = s.id;
    this.hits.set([]);
    this.search = `${s.firstName} ${s.lastName}`;
    this.loadResult();
  }

  loadResult() {
    const exam = this.resultExam();
    if (!exam || !this.resultStudentId) return;
    this.resultLoading.set(true);
    this.result.set(null);
    this.error.set(null);
    this.api.getStudentResults(this.ctx.schoolId, exam.id, this.resultStudentId).subscribe({
      next: r => { this.result.set(r); this.resultLoading.set(false); },
      error: (e) => {
        this.resultLoading.set(false);
        this.error.set(e?.status === 403 ? 'You do not have access to this result.' : 'Could not load the marksheet.');
      }
    });
  }

  print() {
    const r = this.result();
    if (!r) return;
    const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
    const lines = (r.marks ?? []).map((m: any) =>
      `<tr><td>${esc(m.subject)}</td><td class="n">${m.isAbsent ? 'Absent' : esc(m.marksObtained)}</td><td class="n">${esc(m.maxMarks)}</td><td>${esc(m.remarks)}</td></tr>`).join('');
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) { this.error.set('Allow pop-ups to print the marksheet.'); return; }
    w.document.write(`<!doctype html><html><head><title>Marksheet</title><style>
      body{font:14px system-ui,sans-serif;margin:32px;color:#111} h1{font-size:20px;margin:0} .meta{display:flex;justify-content:space-between;margin:12px 0 20px}
      table{width:100%;border-collapse:collapse} th,td{border:1px solid #bbb;padding:8px;text-align:left} .n{text-align:right}</style></head><body>
      <h1>${esc(this.ctx.context()?.schoolName ?? 'School')}</h1>
      <div class="meta"><div><strong>${esc(r.examName)}</strong><br>${esc(r.term ?? '')}</div>
      <div style="text-align:right"><strong>${esc(r.studentName)}</strong><br>${esc(r.studentCode)} ${esc(r.className ?? '')} ${esc(r.sectionName ?? '')}</div></div>
      <table><thead><tr><th>Subject</th><th class="n">Marks</th><th class="n">Out of</th><th>Remarks</th></tr></thead><tbody>${lines}</tbody>
      <tfoot><tr><th>Total</th><th class="n">${esc(r.total)}</th><th class="n">${esc(r.maxTotal)}</th><th>${esc(r.percentage)}%</th></tr></tfoot></table>
      </body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }
}
