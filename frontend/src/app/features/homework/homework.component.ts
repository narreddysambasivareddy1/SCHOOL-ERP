import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-homework',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div class="eyebrow">ACADEMICS</div>
      <h1>Homework & worksheets</h1>
      <p class="text-muted">Assign by class/section, publish for students and parents, and track submissions.</p>
    </div>

    @if (canCreate) {
      <form class="card form" (ngSubmit)="create()">
        <strong>New assignment</strong>
        <div class="row">
          <label>Teaching group
            <select [(ngModel)]="assignmentId" name="assignmentId" required>
              <option value="">Select assignment</option>
              @for (a of assignments(); track a.id) {
                <option [value]="a.id">{{ a.subject }} · {{ a.className }} {{ a.sectionName }}</option>
              }
            </select>
          </label>
          <label>Title
            <input [(ngModel)]="title" name="title" required placeholder="e.g. Algebra practice" />
          </label>
        </div>
        <label>Instructions
          <input [(ngModel)]="instructions" name="instructions" placeholder="Optional instructions" />
        </label>
        <div class="row">
          <label>Issue date <input type="date" [(ngModel)]="issueDate" name="issueDate" required /></label>
          <label>Due date <input type="date" [(ngModel)]="dueDate" name="dueDate" required /></label>
        </div>
        @if (formError()) { <div class="alert">{{ formError() }}</div> }
        <button class="btn-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Publishing…' : 'Publish homework' }}</button>
      </form>
    }

    @if (error()) {
      <div class="alert" role="alert">{{ error() }} <button type="button" class="retry" (click)="reload()">Try again</button></div>
    }
    @if (loading()) {
      <div class="skeleton" aria-busy="true" aria-label="Loading homework">
        @for (row of [1, 2, 3]; track row) { <span></span> }
      </div>
    } @else if (!items().length && !error()) {
      <div class="empty">
        <i class="pi pi-book" aria-hidden="true"></i>
        <strong>No homework published yet</strong>
        <p>{{ canCreate ? 'Publish an assignment above. It will show up here with its due date and submission count.' : 'Homework your teachers publish will show up here with its due date.' }}</p>
      </div>
    } @else if (items().length) {
      <div class="list">
        @for (h of items(); track h.id) {
          <div class="item">
            <div>
              <div class="title-row">
                <strong>{{ h.title }}</strong>
                <span [class]="'pill ' + statusClass(h)">
                  <i [class]="statusIcon(h)" aria-hidden="true"></i>
                  {{ statusLabel(h) }}
                </span>
              </div>
              <small>Due {{ h.dueDate }} · {{ h.submissionCount }} submission(s)</small>
            </div>
            @if (isStudent) {
              <button class="btn-primary" type="button" [disabled]="h.submitted || submitting() === h.id" (click)="submit(h)">
                <i [class]="h.submitted ? 'pi pi-check-circle' : 'pi pi-send'" aria-hidden="true"></i>
                {{ h.submitted ? 'Submitted' : 'Mark submitted' }}
              </button>
            }
          </div>
        }
      </div>
    }
  `,
  styles: [`
    .sub, p { margin: 0 0 16px; }
    .card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 16px; margin-bottom: 18px; display: flex; flex-direction: column; gap: 10px; box-shadow: var(--shadow-sm); }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    label { display: flex; flex-direction: column; gap: 4px; font-size: 11px; font-weight: 700; color: var(--muted); }
    input, select { height: 36px; border: 1px solid var(--line); border-radius: 8px; padding: 0 10px; font-size: 13px; background: var(--surface); color: var(--ink); }
    .title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .item { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .list { display: flex; flex-direction: column; gap: 8px; }
    .item { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; box-shadow: var(--shadow-sm); }
    .item small { display: block; color: var(--muted); font-size: 11px; margin-top: 4px; }
    .pill { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; background: var(--warn-soft); color: var(--warn); font-size: 12px; font-weight: 700; }
    .pill.done { background: var(--success-soft); color: var(--success); }
    .pill.live { background: var(--primary-soft); color: var(--primary); }
    .btn-primary { display: inline-flex; align-items: center; gap: 6px; }
    .empty, .alert { padding: 14px; border-radius: 10px; font-size: 13px; }
    .empty { display: grid; justify-items: start; gap: 6px; background: var(--surface); border: 1px dashed var(--line); color: var(--ink); text-align: left; box-shadow: var(--shadow-sm); }
    .empty i { color: var(--primary); }
    .empty p { margin: 0; max-width: 62ch; color: var(--muted); }
    .alert { display: flex; gap: 12px; align-items: center; background: var(--warn-soft); color: var(--warn); }
    .retry { margin-left: auto; height: 32px; padding: 0 12px; border-radius: 8px; background: transparent; color: var(--warn); border: 1px solid var(--warn); cursor: pointer; }
    .skeleton { display: grid; gap: 10px; }
    .skeleton span { display: block; height: 72px; border-radius: 12px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.2s ease infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (max-width: 700px) { .row { grid-template-columns: 1fr; } }
  `]
})
export class HomeworkComponent implements OnInit {
  items = signal<any[]>([]);
  assignments = signal<any[]>([]);
  loading = signal(true);
  saving = signal(false);
  error = signal<string | null>(null);
  formError = signal<string | null>(null);
  assignmentId = '';
  title = '';
  instructions = '';
  issueDate = new Date().toISOString().slice(0, 10);
  dueDate = new Date().toISOString().slice(0, 10);
  canCreate = false;
  isStudent = false;
  submitting = signal<string | null>(null);

  constructor(private api: ApiService, public ctx: SchoolContextService, private auth: AuthService) {
    this.canCreate = ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin'].some(r => this.auth.hasRole(r)) || this.auth.hasRole('Teacher');
    this.isStudent = this.auth.hasRole('Student') && !this.canCreate;
  }

  ngOnInit() { this.reload(); }

  reload() {
    if (!this.ctx.schoolId) { this.loading.set(false); return; }
    this.loading.set(true);
    this.error.set(null);
    this.api.getHomework(this.ctx.schoolId).subscribe({
      next: d => { this.items.set(d); this.loading.set(false); },
      error: () => { this.error.set('Could not load homework.'); this.loading.set(false); }
    });
    if (this.canCreate && this.ctx.academicYearId) {
      this.api.getTeacherAssignments(this.ctx.schoolId, this.ctx.academicYearId).subscribe({
        next: a => this.assignments.set(a.filter((x: any) => x.canSetHomework !== false))
      });
    }
  }

  statusLabel(item: any) {
    if (!this.isStudent) return 'Published';
    return item.submitted ? 'Submitted' : 'Due';
  }

  statusIcon(item: any) {
    if (!this.isStudent) return 'pi pi-book';
    return item.submitted ? 'pi pi-check-circle' : 'pi pi-clock';
  }

  statusClass(item: any) {
    if (!this.isStudent) return 'live';
    return item.submitted ? 'done' : 'wait';
  }

  submit(item: any) {
    this.submitting.set(item.id);
    this.api.submitHomework(this.ctx.schoolId, item.id).subscribe({
      next: () => { item.submitted = true; item.submissionCount = (item.submissionCount || 0) + 1; this.submitting.set(null); },
      error: (e) => { this.error.set(e?.error?.error ?? 'Could not submit homework.'); this.submitting.set(null); }
    });
  }

  create() {
    this.formError.set(null);
    if (!this.assignmentId || !this.title) { this.formError.set('Assignment and title are required.'); return; }
    this.saving.set(true);
    this.api.createHomework(this.ctx.schoolId, {
      teacherAssignmentId: this.assignmentId,
      title: this.title,
      instructions: this.instructions || null,
      issueDate: this.issueDate,
      dueDate: this.dueDate
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.title = '';
        this.ngOnInit();
      },
      error: (e) => {
        this.formError.set(e?.error?.error ?? 'Could not publish. Teachers can only assign their own groups.');
        this.saving.set(false);
      }
    });
  }
}
