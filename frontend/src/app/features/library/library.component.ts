import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-library',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div><div class="eyebrow">OPERATIONS</div><h1>Library</h1><p>Books, availability and who has what. Overdue issues are highlighted.</p></div>
    </div>
    @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }

    <div class="tiles">
      <div class="tile" style="--c:#0369a1"><i class="pi pi-book" aria-hidden="true"></i><span class="t-label">Titles</span><strong>{{ books().length }}</strong></div>
      <div class="tile" style="--c:#10b981"><i class="pi pi-check-circle" aria-hidden="true"></i><span class="t-label">Copies available</span><strong>{{ availableCopies() }}</strong></div>
      <button type="button" class="tile" style="--c:#8b5cf6" [class.on]="view === 'out'" (click)="view = view === 'out' ? 'all' : 'out'"><i class="pi pi-bookmark" aria-hidden="true"></i><span class="t-label">Currently issued</span><strong>{{ outCount() }}</strong></button>
      <button type="button" class="tile" style="--c:#ef4444" [class.on]="view === 'overdue'" (click)="view = view === 'overdue' ? 'all' : 'overdue'"><i class="pi pi-exclamation-circle" aria-hidden="true"></i><span class="t-label">Overdue</span><strong>{{ overdueCount() }}</strong></button>
    </div>

    <div class="cols">
      <div>
        <div class="bar">
          <div class="search"><i class="pi pi-search" aria-hidden="true"></i><input type="search" [(ngModel)]="query" placeholder="Search title, author or ISBN" aria-label="Search books" /></div>
        </div>
        <h3 class="sec">Books</h3>
        <div class="list">
          @if (loading()) { @for (n of [1,2,3]; track n) { <div class="skeleton"></div> } }
          @else if (!shownBooks().length) {
            <div class="empty"><i class="pi pi-book" aria-hidden="true"></i><strong>{{ books().length ? 'No books match your search' : 'No books have been added' }}</strong><p>{{ books().length ? 'Try another title or author.' : 'Add the first book using the form on the right.' }}</p></div>
          }
          @for (b of shownBooks(); track b.id) {
            <article class="rowc" [class.warn]="b.availableCopies === 0">
              <span class="ico"><i class="pi pi-book" aria-hidden="true"></i></span>
              <div class="who"><strong>{{ b.title }}</strong><small>{{ b.author || 'Unknown author' }}</small></div>
              <span class="pill" [class.bad]="b.availableCopies === 0">{{ b.availableCopies }} / {{ b.totalCopies }} available</span>
            </article>
          }
        </div>
      </div>

      <div>
        @if (canManage) {
          <section class="act">
            <h2>Add a book</h2>
            <form (ngSubmit)="saveBook()">
              <input name="title" [(ngModel)]="book.title" placeholder="Book title *" required aria-label="Book title">
              <input name="author" [(ngModel)]="book.author" placeholder="Author" aria-label="Author">
              <input name="isbn" [(ngModel)]="book.isbn" placeholder="ISBN" aria-label="ISBN">
              <input name="copies" type="number" min="1" [(ngModel)]="book.totalCopies" required aria-label="Copies">
              <button class="go" type="submit" [disabled]="saving() || !book.title.trim()">{{ saving() ? 'Saving…' : 'Add book' }}</button>
            </form>
          </section>
          <section class="act">
            <h2>Issue a book</h2>
            <form (ngSubmit)="issueBook()">
              <select name="bookId" [(ngModel)]="issue.bookId" required aria-label="Book">
                <option value="">Select book</option>
                @for (b of books(); track b.id) { <option [value]="b.id" [disabled]="b.availableCopies === 0">{{ b.title }}{{ b.availableCopies === 0 ? ' (none left)' : '' }}</option> }
              </select>
              <select name="studentId" [(ngModel)]="issue.studentId" required aria-label="Student">
                <option value="">Select student</option>
                @for (st of students(); track st.id) { <option [value]="st.id">{{ st.firstName }} {{ st.lastName }} · {{ st.studentCode }}</option> }
              </select>
              <input name="dueOn" type="date" [(ngModel)]="issue.dueOn" required aria-label="Due date">
              <button class="go" type="submit" [disabled]="!issue.bookId || !issue.studentId || !issue.dueOn">Issue book</button>
            </form>
          </section>
        }

        <h3 class="sec">Issue records</h3>
        <div class="list">
          @if (!shownIssues().length) {
            <div class="empty"><i class="pi pi-bookmark" aria-hidden="true"></i><strong>{{ view === 'all' ? 'No issue records yet' : 'Nothing in this view' }}</strong></div>
          }
          @for (i of shownIssues(); track i.id) {
            <article class="rowc" [class.bad]="isOverdue(i)" [class.warn]="!i.returnedOn && !isOverdue(i)" [style.--c]="i.returnedOn ? '#94a3b8' : null">
              <span class="ico"><i [class]="i.returnedOn ? 'pi pi-check' : 'pi pi-user'" aria-hidden="true"></i></span>
              <div class="who"><strong>{{ i.bookTitle }}</strong><small>{{ i.studentName }} · due {{ i.dueOn }}</small></div>
              @if (!i.returnedOn && canManage) { <button type="button" class="mini" (click)="returnBook(i.id)">Return</button> }
              @else { <span class="pill" [class.bad]="isOverdue(i)" [class.warn]="!i.returnedOn && !isOverdue(i)">{{ i.returnedOn ? 'Returned' : (isOverdue(i) ? 'Overdue' : 'Issued') }}</span> }
            </article>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; text-align: left; font: inherit; color: var(--ink);
      background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    button.tile { cursor: pointer; }
    .tile.on { outline: 2px solid var(--c); background: color-mix(in srgb, var(--c) 8%, var(--surface)); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 20px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .t-label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; padding: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
    .search { position: relative; flex: 1 1 240px; }
    .search i { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--muted); }
    .search input { width: 100%; padding-left: 36px; }
    .bar input, .bar select, .act input, .act select { height: 38px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; background: var(--surface); color: var(--ink); min-width: 0; }
    .chip { height: 34px; padding: 0 12px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font-weight: 650; font-size: 12px; cursor: pointer; }
    .chip.on { background: var(--page-accent, var(--primary)); border-color: var(--page-accent, var(--primary)); color: #fff; }
    .cols { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 16px; align-items: start; }
    .list { display: grid; gap: 10px; }
    .rowc { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 12px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c, #10b981); border-radius: 14px; padding: 12px 14px; box-shadow: var(--shadow-sm); }
    .rowc.warn { --c: #f59e0b; } .rowc.bad { --c: #ef4444; }
    .ico { width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; color: #fff; font-size: 16px; background: var(--c, #10b981); }
    .who { display: grid; gap: 2px; min-width: 0; } .who small { color: var(--muted); font-size: 12px; }
    .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: #d1fae5; color: #047857; white-space: nowrap; }
    .pill.warn { background: #fef3c7; color: #b45309; } .pill.bad { background: #fee2e2; color: #b91c1c; }
    .mini { height: 34px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .act { display: grid; gap: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); margin-bottom: 14px; }
    .act h2 { margin: 0; font-size: 14px; }
    .act form { display: grid; gap: 8px; }
    .go { height: 38px; border: 0; border-radius: 10px; background: var(--page-accent, var(--primary)); color: #fff; font-weight: 700; cursor: pointer; }
    .go:disabled { opacity: .55; cursor: not-allowed; }
    .empty { display: grid; justify-items: center; gap: 6px; padding: 32px 16px; text-align: center; color: var(--muted); background: var(--surface); border: 1px dashed var(--line); border-radius: 14px; }
    .empty i { font-size: 26px; color: var(--page-accent, var(--primary)); } .empty strong { color: var(--ink); } .empty p { margin: 0; }
    .skeleton { height: 64px; border-radius: 14px; background: linear-gradient(90deg, var(--line), var(--surface), var(--line)); background-size: 200% 100%; animation: shine 1.2s linear infinite; }
    @keyframes shine { to { background-position: -100% 0; } }
    .alert { background: var(--danger-soft); color: var(--danger); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; }
    h3.sec { margin: 0 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
    @media (max-width: 1000px) { .tiles { grid-template-columns: 1fr 1fr; } .cols { grid-template-columns: 1fr; } }
  `]
})
export class LibraryComponent implements OnInit {
  books = signal<any[]>([]);
  issues = signal<any[]>([]);
  students = signal<any[]>([]);
  loading = signal(true);
  saving = signal(false);
  error = signal<string | null>(null);
  view: 'all' | 'out' | 'overdue' = 'all';
  query = '';
  canManage = false;
  book = { title: '', author: '', isbn: '', totalCopies: 1 };
  issue = { bookId: '', studentId: '', dueOn: '' };

  constructor(private api: ApiService, private ctx: SchoolContextService, private auth: AuthService) {}

  private today() { return new Date().toISOString().slice(0, 10); }
  isOverdue(i: any) { return !i.returnedOn && !!i.dueOn && String(i.dueOn).slice(0, 10) < this.today(); }
  availableCopies() { return this.books().reduce((n, b) => n + (b.availableCopies ?? 0), 0); }
  outCount() { return this.issues().filter(i => !i.returnedOn).length; }
  overdueCount() { return this.issues().filter(i => this.isOverdue(i)).length; }
  shownBooks() {
    const q = this.query.trim().toLowerCase();
    return this.books().filter(b => !q || [b.title, b.author, b.isbn].some(v => (v ?? '').toString().toLowerCase().includes(q)));
  }
  shownIssues() {
    return this.issues().filter(i => this.view === 'all' || (this.view === 'out' ? !i.returnedOn : this.isOverdue(i)));
  }

  ngOnInit() {
    this.canManage = ['SchoolAdmin','OrganizationAdmin','CampusAdmin','PlatformSuperAdmin'].some(role => this.auth.hasRole(role));
    this.reload();
  }

  reload() {
    if (!this.ctx.schoolId) { this.error.set('School context is missing.'); this.loading.set(false); return; }
    this.loading.set(true);
    this.api.getLibraryBooks(this.ctx.schoolId).subscribe({
      next: books => { this.books.set(books); this.loading.set(false); },
      error: () => { this.error.set('Library books could not be loaded.'); this.loading.set(false); }
    });
    this.api.getLibraryIssues(this.ctx.schoolId).subscribe({ next: issues => this.issues.set(issues), error: () => this.error.set('Issue records could not be loaded.') });
    if (this.ctx.academicYearId) {
      this.api.getStudents(this.ctx.schoolId, this.ctx.academicYearId, 1, 100).subscribe({
        next: result => this.students.set(result.items ?? []),
        error: () => this.students.set([])
      });
    }
  }

  saveBook() {
    if (!this.ctx.schoolId || this.saving()) return;
    this.saving.set(true);
    this.api.saveLibraryBook(this.ctx.schoolId, this.book).subscribe({
      next: () => { this.book = { title: '', author: '', isbn: '', totalCopies: 1 }; this.saving.set(false); this.reload(); },
      error: e => { this.error.set(e?.error?.error || 'The book could not be saved.'); this.saving.set(false); }
    });
  }

  issueBook() {
    if (!this.ctx.schoolId || !this.issue.bookId || !this.issue.studentId || !this.issue.dueOn) return;
    this.api.issueLibraryBook(this.ctx.schoolId, this.issue).subscribe({
      next: () => { this.issue = { bookId: '', studentId: '', dueOn: '' }; this.reload(); },
      error: e => this.error.set(e?.error?.error || 'The book could not be issued.')
    });
  }

  returnBook(issueId: string) {
    if (!this.ctx.schoolId) return;
    this.api.returnLibraryBook(this.ctx.schoolId, issueId).subscribe({
      next: () => this.reload(),
      error: e => this.error.set(e?.error?.error || 'The book could not be returned.')
    });
  }
}
