import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';
import { ButtonModule } from 'primeng/button';
import { EditorModule } from 'primeng/editor';
import { FileUploadModule } from 'primeng/fileupload';

@Component({
  selector: 'app-diary',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, EditorModule, FileUploadModule],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">CLASS WORK</div>
        <h1>Daily class diary & homework</h1>
        <p class="text-muted">Publish a digital card or upload a scanned diary page. Deadline {{ deadline() || '16:30' }} (school time).</p>
      </div>
    </div>

    @if (notice()) { <div class="ok" role="status">{{ notice() }}</div> }
    @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }

    @if (admin) {
      <div class="tiles">
        <div class="tile t-ok"><i class="pi pi-check-circle" aria-hidden="true"></i><span>Submitted</span><strong>{{ compliance()?.submitted || 0 }}</strong></div>
        <div class="tile t-wait"><i class="pi pi-clock" aria-hidden="true"></i><span>Pending</span><strong>{{ compliance()?.pending || 0 }}</strong></div>
        <div class="tile t-all"><i class="pi pi-book" aria-hidden="true"></i><span>Cards on this date</span><strong>{{ diaries().length }}</strong></div>
        <div class="tile t-late"><i class="pi pi-exclamation-circle" aria-hidden="true"></i><span>Late cards</span><strong>{{ lateCount() }}</strong></div>
      </div>
    }

    <section class="panel">
      <h2>Choose the class</h2>
      <div class="filters">
        <label>Date
          <input type="date" [(ngModel)]="date" (ngModelChange)="refresh()" />
        </label>
        <label>Class
          <select [(ngModel)]="form.classId" (ngModelChange)="onClass()">
            <option value="">Select class</option>
            @for (cls of classOptions(); track cls.id) { <option [value]="cls.id">{{ cls.name }}</option> }
          </select>
        </label>
        <label>Section
          <select [(ngModel)]="form.sectionId" (ngModelChange)="onSection()" [disabled]="!sections().length">
            <option value="">Select section</option>
            @for (section of sections(); track section.id) { <option [value]="section.id">{{ section.name }}</option> }
          </select>
        </label>
        <label>Subject
          <select [(ngModel)]="form.subjectId" [disabled]="!form.sectionId">
            <option value="">General (no subject)</option>
            @for (subject of subjectOptions(); track subject.id) { <option [value]="subject.id">{{ subject.name }}</option> }
          </select>
        </label>
        @if (admin) {
          <label>Teacher
            <select [(ngModel)]="form.employeeId">
              <option value="">Select teacher</option>
              @for (teacher of teachers(); track teacher.id) { <option [value]="teacher.id">{{ teacher.fullName }}</option> }
            </select>
          </label>
        }
      </div>
      @if (canEdit && !classOptions().length && !admin) {
        <p class="hint">No classes are assigned to you for this academic year, so you cannot publish a card.</p>
      }
    </section>

    @if (canEdit) {
      <section class="panel">
        <div class="tabs" role="tablist">
          <button type="button" role="tab" [class.on]="mode() === 'card'" (click)="mode.set('card')"><i class="pi pi-pencil" aria-hidden="true"></i> Digital card</button>
          <button type="button" role="tab" [class.on]="mode() === 'scan'" (click)="mode.set('scan')"><i class="pi pi-upload" aria-hidden="true"></i> Scan / PDF upload</button>
        </div>

        @if (!ready()) {
          <p class="hint">{{ admin ? 'Select the class, section and teacher above to continue.' : 'Select the class and section above to continue.' }}</p>
        }

        @if (mode() === 'card') {
          <form (ngSubmit)="saveDigital()" class="composer">
            <label>Class notes</label>
            <p-editor [(ngModel)]="form.notes" name="notes" [style]="{ height: '170px' }" />
            <label>Homework</label>
            <p-editor [(ngModel)]="form.homework" name="hw" [style]="{ height: '130px' }" />
            <div class="actions">
              <button class="btn-primary" type="submit" [disabled]="!ready() || saving() || (!form.notes && !form.homework)">
                <i class="pi pi-send" aria-hidden="true"></i> {{ saving() ? 'Publishing…' : 'Publish card' }}
              </button>
            </div>
          </form>
        } @else {
          <div class="composer">
            <p class="hint">PDF, PNG, JPG or WebP, up to 8 MB. The scan is attached to the class, section and subject chosen above.</p>
            <p-fileUpload mode="basic" chooseLabel="Choose and upload scan" accept=".pdf,.png,.jpg,.jpeg,.webp"
              [maxFileSize]="8000000" [auto]="true" [customUpload]="true" [disabled]="!ready()"
              (uploadHandler)="upload($event.files)" />
          </div>
        }
      </section>
    }

    @if (admin) {
      <section class="panel">
        <div class="head">
          <h2>Teacher compliance</h2>
          <div class="deadline">
            <label>Daily deadline <input type="time" [(ngModel)]="deadlineValue" /></label>
            <button type="button" class="ghost" (click)="saveDeadline()">Save deadline</button>
            <button type="button" class="btn-primary" (click)="remind()" [disabled]="!(compliance()?.pending)">Remind pending teachers</button>
          </div>
        </div>
        @if (!(compliance()?.rows || []).length) {
          <p class="hint">No teaching groups to report on for this date.</p>
        } @else {
          <div class="rows">
            @for (r of compliance()?.rows || []; track $index) {
              <div class="row">
                <strong>{{ r.teacher }}</strong>
                <span>{{ r.className }} {{ r.sectionName }}</span>
                <span class="pill" [class.ok]="r.status === 'Submitted'" [class.late]="r.status !== 'Submitted'">{{ r.status }}</span>
              </div>
            }
          </div>
        }
      </section>
    }

    <h2 class="section-title">Diary cards for {{ date }}</h2>
    @if (loading()) {
      <div class="skeleton" aria-busy="true"><span></span><span></span></div>
    } @else if (!diaries().length) {
      <div class="empty"><i class="pi pi-book" aria-hidden="true"></i><strong>No diary cards for this date</strong>
        <p>{{ form.sectionId ? 'Nothing has been published for this section yet.' : 'Pick another date, or choose a class and section to narrow the list.' }}</p></div>
    } @else {
      <div class="cards">
        @for (d of diaries(); track d.id) {
          <article class="slide" [class.late]="d.isLate">
            <header>
              <strong>{{ d.className }} {{ d.sectionName }} · {{ d.subject || 'General' }}</strong>
              @if (d.isLate) { <span class="pill late">Late</span> }
            </header>
            <small>{{ d.teacher }} · {{ d.mode }}</small>
            @if (d.notes) { <div class="rich-text" [innerHTML]="d.notes"></div> }
            @if (d.homework) { <div class="hw"><strong>Homework</strong><div class="rich-text" [innerHTML]="d.homework"></div></div> }
            @if (d.url) { <button type="button" class="ghost" (click)="downloadScan(d)"><i class="pi pi-download" aria-hidden="true"></i> Download scan</button> }
          </article>
        }
      </div>
    }
  `,
  styles: [`
    .panel { background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--page-accent, #047857); border-radius: 14px; padding: 16px 18px; margin-bottom: 14px; box-shadow: var(--shadow-sm); }
    .panel h2 { margin: 0 0 12px; font-size: 16px; }
    .filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 12px; }
    label { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 700; color: var(--muted); }
    input, select { font: inherit; font-size: 14px; font-weight: 400; height: 40px; width: 100%; box-sizing: border-box; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); }
    select:disabled { opacity: .6; }
    .hint { margin: 10px 0 0; color: var(--muted); font-size: 13px; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { --c: #047857; display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 19px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .tile span { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .t-wait { --c: #f59e0b; } .t-all { --c: #0369a1; } .t-late { --c: #ef4444; }
    .tabs { display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
    .tabs button { display: inline-flex; gap: 6px; align-items: center; padding: 8px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-weight: 650; cursor: pointer; }
    .tabs button.on { background: var(--page-accent, #047857); border-color: var(--page-accent, #047857); color: #fff; }
    .composer { display: grid; gap: 8px; }
    .actions { display: flex; justify-content: flex-end; margin-top: 8px; }
    .btn-primary { display: inline-flex; align-items: center; gap: 6px; }
    .ghost { display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 14px; flex-wrap: wrap; margin-bottom: 8px; }
    .head h2 { margin: 0; }
    .deadline { display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap; }
    .deadline input { width: 130px; }
    .rows { display: grid; gap: 6px; }
    .row { display: grid; grid-template-columns: 1.4fr 1fr auto; gap: 12px; align-items: center; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; }
    .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: var(--warn-soft); color: var(--warn); }
    .pill.ok { background: var(--success-soft); color: var(--success); }
    .pill.late { background: #fee2e2; color: #b91c1c; }
    .section-title { margin: 20px 0 10px; font-size: 16px; }
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 12px; }
    .slide { display: grid; gap: 8px; align-content: start; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid #047857; border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .slide.late { border-left-color: #ef4444; }
    .slide header { display: flex; justify-content: space-between; gap: 8px; align-items: center; color: var(--navy); }
    .slide small { color: var(--muted); }
    .hw { background: var(--primary-soft); padding: 10px; border-radius: 10px; }
    .rich-text { overflow-wrap: anywhere; }
    .ok { background: var(--success-soft); color: var(--success); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; font-size: 13px; }
    .alert { background: var(--warn-soft); color: var(--warn); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; font-size: 13px; }
    .empty { display: grid; justify-items: start; gap: 6px; padding: 20px; border-radius: 14px; background: var(--surface); border: 1px dashed var(--line); }
    .empty i { color: var(--primary); font-size: 20px; }
    .empty p { margin: 0; color: var(--muted); }
    .skeleton { display: grid; gap: 10px; }
    .skeleton span { display: block; height: 90px; border-radius: 14px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.2s ease infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (max-width: 800px) { .tiles { grid-template-columns: 1fr 1fr; } .row { grid-template-columns: 1fr; } }
  `]
})
export class DiaryComponent implements OnInit {
  admin = false;
  canEdit = false;
  date = new Date().toISOString().slice(0, 10);
  deadline = signal<string | null>(null);
  classes = signal<any[]>([]);
  sections = signal<any[]>([]);
  subjects = signal<any[]>([]);
  teachers = signal<any[]>([]);
  assignments = signal<any[]>([]);
  diaries = signal<any[]>([]);
  compliance = signal<any>(null);
  mode = signal<'card' | 'scan'>('card');
  loading = signal(false);
  saving = signal(false);
  form = { classId: '', sectionId: '', subjectId: '', employeeId: '', notes: '', homework: '' };
  deadlineValue = '16:30';
  notice = signal<string | null>(null);
  error = signal<string | null>(null);

  constructor(private api: ApiService, public ctx: SchoolContextService, auth: AuthService) {
    this.admin = ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin'].some(r => auth.hasRole(r));
    this.canEdit = this.admin || auth.hasRole('Teacher');
  }

  ngOnInit() {
    if (!this.ctx.schoolId) return;
    this.api.getClasses(this.ctx.schoolId).subscribe({ next: c => this.classes.set(c), error: () => this.error.set('Could not load classes.') });
    this.api.getSubjects(this.ctx.schoolId).subscribe({ next: s => this.subjects.set(s) });
    if (!this.admin && this.canEdit) {
      this.api.getTeacherAssignments(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
        next: assignments => { this.assignments.set(assignments); if (this.form.classId) this.onClass(); },
        error: () => this.error.set('Could not load your teaching assignments.')
      });
    }
    if (this.admin) {
      this.api.getEmployees(this.ctx.schoolId, 1, 100).subscribe({
        next: r => this.teachers.set((r.items || []).map((e: any) => ({ ...e, fullName: `${e.firstName} ${e.lastName}` })))
      });
    }
    this.api.getTimetableSettings(this.ctx.schoolId).subscribe({
      next: s => { this.deadline.set(s.diaryDeadline); this.deadlineValue = s.diaryDeadline; },
      error: () => this.error.set('Could not load diary settings.')
    });
    this.refresh();
  }

  /** Class and section chosen (and a teacher when an admin posts on their behalf). */
  ready() { return !!this.form.classId && !!this.form.sectionId && (!this.admin || !!this.form.employeeId); }

  lateCount() { return this.diaries().filter(d => d.isLate).length; }

  onClass() {
    const cls = this.classes().find(c => c.id === this.form.classId);
    const assignedSections = this.assignments().filter(a => a.classId === this.form.classId);
    this.sections.set(this.admin ? cls?.sections || [] :
      (cls?.sections || []).filter((s: any) => assignedSections.some(a => a.sectionId === s.id)));
    this.form.sectionId = this.sections()[0]?.id || '';
    this.form.subjectId = '';
    this.refresh();
  }

  onSection() {
    this.form.subjectId = '';
    this.refresh();
  }

  classOptions() {
    if (this.admin) return this.classes();
    const ids = new Set(this.assignments().map(a => a.classId));
    return this.classes().filter(c => ids.has(c.id));
  }

  subjectOptions() {
    if (this.admin) return this.subjects();
    const ids = new Set(this.assignments()
      .filter(a => a.sectionId === this.form.sectionId)
      .map(a => a.subjectId));
    return this.subjects().filter(s => ids.has(s.id));
  }

  refresh() {
    if (!this.ctx.schoolId) return;
    this.loading.set(true);
    this.api.getDiaries(this.ctx.schoolId, this.date, this.form.sectionId || undefined).subscribe({
      next: d => { this.diaries.set(d); this.loading.set(false); },
      error: () => { this.loading.set(false); this.error.set('Could not load diary cards.'); }
    });
    if (this.admin) {
      this.api.getDiaryCompliance(this.ctx.schoolId, this.ctx.academicYearId, this.date).subscribe({ next: c => this.compliance.set(c) });
    }
  }

  private clearMessages() { this.notice.set(null); this.error.set(null); }

  saveDigital() {
    this.clearMessages();
    if (!this.ready()) { this.error.set('Choose the class and section first.'); return; }
    this.saving.set(true);
    this.api.saveDiary(this.ctx.schoolId, {
      academicYearId: this.ctx.academicYearId, date: this.date,
      classId: this.form.classId, sectionId: this.form.sectionId, subjectId: this.form.subjectId || null,
      ...(this.admin ? { employeeId: this.form.employeeId } : {}),
      notes: this.form.notes, homework: this.form.homework
    }).subscribe({
      next: r => {
        this.saving.set(false);
        this.notice.set(r.isLate ? 'Saved after the deadline.' : 'Diary card published.');
        this.form.notes = '';
        this.form.homework = '';
        this.refresh();
      },
      error: e => { this.saving.set(false); this.error.set(e?.error?.error || 'Could not save diary.'); }
    });
  }

  upload(files: File[]) {
    this.clearMessages();
    const file = files[0];
    if (!file) return;
    if (!this.ready()) { this.error.set('Choose the class and section first.'); return; }
    this.api.uploadDiaryScan(
      this.ctx.schoolId, this.ctx.academicYearId, this.date, this.form.classId, this.form.sectionId,
      this.form.subjectId || null, file, this.admin ? this.form.employeeId : undefined)
      .subscribe({
        next: () => { this.notice.set('Scan uploaded.'); this.refresh(); },
        error: e => this.error.set(e?.error?.error || 'Upload failed.')
      });
  }

  saveDeadline() {
    this.clearMessages();
    this.api.saveTimetableSettings(this.ctx.schoolId, this.deadlineValue).subscribe({
      next: () => { this.deadline.set(this.deadlineValue); this.notice.set('Diary deadline updated.'); },
      error: e => this.error.set(e?.error?.error || 'Could not save the deadline.')
    });
  }

  downloadScan(diary: any) {
    this.api.getDiaryScan(this.ctx.schoolId, diary.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = diary.fileName || 'class-diary-scan';
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.error.set('Could not download the diary scan.')
    });
  }

  remind() {
    this.clearMessages();
    this.api.remindDiary(this.ctx.schoolId, this.ctx.academicYearId, this.date).subscribe({
      next: r => this.notice.set(`Reminder sent to ${r.reminded} teacher(s).`),
      error: () => this.error.set('Could not send reminders.')
    });
  }
}
