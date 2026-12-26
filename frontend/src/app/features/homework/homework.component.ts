import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';

type Filter = '' | 'open' | 'overdue' | 'done';

@Component({
  selector: 'app-homework',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">ACADEMICS</div>
        <h1>Homework & worksheets</h1>
        <p class="text-muted">Assign by class and section, publish for students and parents, and track submissions.</p>
      </div>
      @if (canCreate) {
        <button type="button" class="btn-primary" (click)="toggleForm()">
          <i [class]="showForm() ? 'pi pi-times' : 'pi pi-plus'" aria-hidden="true"></i>
          {{ showForm() ? 'Close' : 'New assignment' }}
        </button>
      }
    </div>

    @if (canCreate && showForm()) {
      <form class="panel" (ngSubmit)="create()">
        <h2>New assignment</h2>
        <div class="grid">
          <label class="wide">Teaching group *
            <select [(ngModel)]="assignmentId" name="assignmentId" required>
              <option value="">Select class, section and subject</option>
              @for (a of assignments(); track a.id) {
                <option [value]="a.id">{{ a.subject }} · {{ a.className }} {{ a.sectionName }}</option>
              }
            </select>
            @if (!assignments().length) { <small class="warn">No teaching groups are assigned to you for this academic year.</small> }
          </label>
          <label class="wide">Title *
            <input [(ngModel)]="title" name="title" required maxlength="150" placeholder="e.g. Algebra practice, exercise 4" />
          </label>
          <label class="wide">Instructions
            <textarea [(ngModel)]="instructions" name="instructions" rows="3" placeholder="Optional: pages, questions, materials"></textarea>
          </label>
          <label>Issue date *
            <input type="date" [(ngModel)]="issueDate" name="issueDate" required />
          </label>
          <label>Due date *
            <input type="date" [(ngModel)]="dueDate" name="dueDate" required [min]="issueDate" />
          </label>
        </div>
        @if (formError()) { <div class="alert" role="alert">{{ formError() }}</div> }
        <div class="actions">
          <button class="ghost" type="button" (click)="toggleForm()">Cancel</button>
          <button class="btn-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Publishing…' : 'Publish homework' }}</button>
        </div>
      </form>
    }

    @if (notice()) { <div class="ok" role="status">{{ notice() }}</div> }
    @if (error()) {
      <div class="alert" role="alert">{{ error() }} <button type="button" class="retry" (click)="reload()">Try again</button></div>
    }

    @if (!loading() && items().length) {
      <div class="tiles">
        <button type="button" class="tile t-all" [class.on]="filter() === ''" (click)="setFilter('')">
          <i class="pi pi-book" aria-hidden="true"></i><span>Published</span><strong>{{ items().length }}</strong>
        </button>
        <button type="button" class="tile t-open" [class.on]="filter() === 'open'" (click)="setFilter('open')">
          <i class="pi pi-clock" aria-hidden="true"></i><span>{{ isStudent ? 'To do' : 'Open' }}</span><strong>{{ count('open') }}</strong>
        </button>
        <button type="button" class="tile t-late" [class.on]="filter() === 'overdue'" (click)="setFilter('overdue')">
          <i class="pi pi-exclamation-circle" aria-hidden="true"></i><span>Overdue</span><strong>{{ count('overdue') }}</strong>
        </button>
        <button type="button" class="tile t-done" [class.on]="filter() === 'done'" (click)="setFilter('done')">
          <i class="pi pi-check-circle" aria-hidden="true"></i><span>{{ isStudent ? 'Submitted' : 'Closed' }}</span><strong>{{ count('done') }}</strong>
        </button>
      </div>

      <div class="bar">
        <div class="search">
          <i class="pi pi-search" aria-hidden="true"></i>
          <input type="search" [(ngModel)]="query" aria-label="Search homework" placeholder="Search by title" />
        </div>
        <button type="button" class="ghost" (click)="reload()"><i class="pi pi-refresh" aria-hidden="true"></i> Refresh</button>
      </div>
    }

    @if (loading()) {
      <div class="skeleton" aria-busy="true" aria-label="Loading homework">
        @for (row of [1, 2, 3]; track row) { <span></span> }
      </div>
    } @else if (!items().length && !error()) {
      <div class="empty">
        <i class="pi pi-book" aria-hidden="true"></i>
        <strong>No homework published yet</strong>
        <p>{{ canCreate ? 'Use New assignment to publish one. It will show here with its due date and submission count.' : 'Homework your teachers publish will show up here with its due date.' }}</p>
      </div>
    } @else if (items().length) {
      @if (!shown().length) {
        <div class="empty"><i class="pi pi-search" aria-hidden="true"></i><strong>Nothing matches</strong><p>Clear the search or pick another tile.</p></div>
      } @else {
        <div class="list">
          @for (h of shown(); track h.id) {
            <article class="item" [class.late]="state(h) === 'overdue'" [class.done]="state(h) === 'done'">
              <div class="main">
                <div class="title-row">
                  <strong>{{ h.title }}</strong>
                  <span class="pill" [class.late]="state(h) === 'overdue'" [class.done]="state(h) === 'done'">
                    <i [class]="stateIcon(h)" aria-hidden="true"></i> {{ stateLabel(h) }}
                  </span>
                </div>
                <div class="meta">
                  <span><i class="pi pi-calendar" aria-hidden="true"></i> Issued {{ h.issueDate }}</span>
                  <span><i class="pi pi-flag" aria-hidden="true"></i> Due {{ h.dueDate }} · {{ dueText(h) }}</span>
                  @if (!isStudent) { <span><i class="pi pi-users" aria-hidden="true"></i> {{ h.submissionCount }} submission(s)</span> }
                </div>
              </div>
              @if (isStudent) {
                <button class="btn-primary" type="button" [disabled]="h.submitted || submitting() === h.id" (click)="submit(h)">
                  <i [class]="h.submitted ? 'pi pi-check-circle' : 'pi pi-send'" aria-hidden="true"></i>
                  {{ h.submitted ? 'Submitted' : (submitting() === h.id ? 'Sending…' : 'Mark submitted') }}
                </button>
              }
            </article>
          }
        </div>
      }
    }
  `,
  styles: [`
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
    .page-header p { margin: 4px 0 0; }
    .panel { background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--page-accent, #047857); border-radius: 14px; padding: 18px; margin-bottom: 16px; box-shadow: var(--shadow-sm); }
    .panel h2 { margin: 0 0 12px; font-size: 16px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .wide { grid-column: 1 / -1; }
    label { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 700; color: var(--muted); }
    input, select, textarea { font: inherit; font-size: 14px; font-weight: 400; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; background: var(--surface); color: var(--ink); width: 100%; box-sizing: border-box; }
    input, select { height: 40px; }
    textarea { padding: 10px 12px; resize: vertical; }
    .warn { color: var(--warn); font-weight: 600; }
    .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
    .ghost { height: 38px; padding: 0 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .btn-primary { display: inline-flex; align-items: center; gap: 6px; }
    .ok { background: var(--success-soft); color: var(--success); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; font-size: 13px; }
    .alert { display: flex; gap: 12px; align-items: center; background: var(--warn-soft); color: var(--warn); padding: 10px 14px; border-radius: 10px; margin: 12px 0; font-size: 13px; }
    .retry { margin-left: auto; height: 32px; padding: 0 12px; border-radius: 8px; background: transparent; color: var(--warn); border: 1px solid var(--warn); cursor: pointer; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 14px 0; }
    .tile { --c: #047857; display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; text-align: left; font: inherit; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); cursor: pointer; }
    .tile.on { outline: 2px solid var(--c); background: color-mix(in srgb, var(--c) 8%, var(--surface)); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 19px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .tile span { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .t-open { --c: #0369a1; } .t-late { --c: #ef4444; } .t-done { --c: #10b981; }
    .bar { display: flex; gap: 10px; align-items: center; margin-bottom: 14px; padding: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
    .search { position: relative; flex: 1; }
    .search i { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--muted); }
    .search input { padding-left: 36px; }
    .list { display: grid; gap: 10px; }
    .item { display: flex; justify-content: space-between; align-items: center; gap: 14px; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid #0369a1; border-radius: 14px; padding: 14px 16px; box-shadow: var(--shadow-sm); }
    .item.late { border-left-color: #ef4444; }
    .item.done { border-left-color: #10b981; }
    .main { min-width: 0; display: grid; gap: 6px; }
    .title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .title-row strong { font-size: 15px; overflow-wrap: anywhere; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px 16px; color: var(--muted); font-size: 12px; }
    .meta i { margin-right: 4px; font-size: 11px; }
    .pill { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border-radius: 999px; background: var(--primary-soft); color: var(--primary); font-size: 11px; font-weight: 800; }
    .pill.late { background: #fee2e2; color: #b91c1c; }
    .pill.done { background: var(--success-soft); color: var(--success); }
    .empty { display: grid; justify-items: start; gap: 6px; padding: 20px; border-radius: 14px; background: var(--surface); border: 1px dashed var(--line); color: var(--ink); }
    .empty i { color: var(--primary); font-size: 20px; }
    .empty p { margin: 0; max-width: 62ch; color: var(--muted); }
    .skeleton { display: grid; gap: 10px; margin-top: 14px; }
    .skeleton span { display: block; height: 72px; border-radius: 14px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.2s ease infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (max-width: 800px) { .tiles { grid-template-columns: 1fr 1fr; } .grid { grid-template-columns: 1fr; } .item { flex-direction: column; align-items: stretch; } }
  `]
})
export class HomeworkComponent implements OnInit {
  items = signal<any[]>([]);
  assignments = signal<any[]>([]);
  loading = signal(true);
  saving = signal(false);
  showForm = signal(false);
  filter = signal<Filter>('');
  error = signal<string | null>(null);
  notice = signal<string | null>(null);
  formError = signal<string | null>(null);
  assignmentId = '';
  title = '';
  instructions = '';
  query = '';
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
        next: a => this.assignments.set(a.filter((x: any) => x.canSetHomework !== false)),
        error: () => this.error.set('Could not load your teaching groups.')
      });
    }
  }

  toggleForm() { this.showForm.update(v => !v); this.formError.set(null); }
  setFilter(f: Filter) { this.filter.set(this.filter() === f ? '' : f); }

  private today() { return new Date().toISOString().slice(0, 10); }

  /** done = student submitted; for staff, closed once the due date has passed. */
  state(h: any): 'open' | 'overdue' | 'done' {
    const past = String(h.dueDate).slice(0, 10) < this.today();
    if (this.isStudent) return h.submitted ? 'done' : (past ? 'overdue' : 'open');
    return past ? 'done' : 'open';
  }

  count(s: 'open' | 'overdue' | 'done') { return this.items().filter(h => this.state(h) === s).length; }

  shown() {
    const q = this.query.trim().toLowerCase();
    return this.items().filter(h =>
      (!this.filter() || this.state(h) === this.filter()) && (!q || String(h.title).toLowerCase().includes(q)));
  }

  stateLabel(h: any) {
    const s = this.state(h);
    if (this.isStudent) return s === 'done' ? 'Submitted' : s === 'overdue' ? 'Overdue' : 'To do';
    return s === 'done' ? 'Closed' : 'Open';
  }

  stateIcon(h: any) {
    const s = this.state(h);
    return s === 'done' ? 'pi pi-check-circle' : s === 'overdue' ? 'pi pi-exclamation-circle' : 'pi pi-clock';
  }

  dueText(h: any) {
    const days = Math.round((Date.parse(String(h.dueDate).slice(0, 10)) - Date.parse(this.today())) / 86400000);
    if (days === 0) return 'due today';
    if (days === 1) return 'due tomorrow';
    return days > 0 ? `in ${days} days` : `${-days} day(s) ago`;
  }

  submit(item: any) {
    this.submitting.set(item.id);
    this.error.set(null);
    this.api.submitHomework(this.ctx.schoolId, item.id).subscribe({
      next: () => {
        this.items.update(list => list.map(x => x.id === item.id
          ? { ...x, submitted: true, submissionCount: (x.submissionCount || 0) + 1 } : x));
        this.submitting.set(null);
        this.notice.set('Homework marked as submitted.');
      },
      error: (e) => { this.error.set(e?.error?.error ?? 'Could not submit homework.'); this.submitting.set(null); }
    });
  }

  create() {
    this.formError.set(null);
    this.notice.set(null);
    if (!this.assignmentId || !this.title.trim()) { this.formError.set('Teaching group and title are required.'); return; }
    if (!this.issueDate || !this.dueDate) { this.formError.set('Issue date and due date are required.'); return; }
    if (this.dueDate < this.issueDate) { this.formError.set('The due date cannot be before the issue date.'); return; }
    this.saving.set(true);
    this.api.createHomework(this.ctx.schoolId, {
      teacherAssignmentId: this.assignmentId,
      title: this.title.trim(),
      instructions: this.instructions.trim() || null,
      issueDate: this.issueDate,
      dueDate: this.dueDate
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.title = '';
        this.instructions = '';
        this.assignmentId = '';
        this.showForm.set(false);
        this.notice.set('Homework published.');
        this.reload();
      },
      error: (e) => {
        this.formError.set(e?.error?.error ?? 'Could not publish. Teachers can only assign their own groups.');
        this.saving.set(false);
      }
    });
  }
}
