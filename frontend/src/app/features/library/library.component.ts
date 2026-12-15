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
    <div class="page-header"><div><div class="eyebrow">LIBRARY</div><h1>Library</h1><p>Book inventory and issue records.</p></div></div>
    @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }
    <div class="grid">
      <section class="card"><div class="panel-head"><div><h2>Books</h2><p>{{ books().length }} titles</p></div></div>
        @if (loading()) { <div class="empty">Loading books...</div> } @else if (books().length === 0) { <div class="empty">No books have been added.</div> }
        @for (book of books(); track book.id) {
          <div class="row"><div><strong>{{ book.title }}</strong><small>{{ book.author || 'Unknown author' }}</small></div><span>{{ book.availableCopies }} / {{ book.totalCopies }} available</span></div>
        }
        @if (canManage) {
          <form class="form" (ngSubmit)="saveBook()">
            <input name="title" [(ngModel)]="book.title" placeholder="Book title" required>
            <input name="author" [(ngModel)]="book.author" placeholder="Author">
            <input name="isbn" [(ngModel)]="book.isbn" placeholder="ISBN">
            <input name="copies" type="number" min="0" [(ngModel)]="book.totalCopies" required>
            <button type="submit" [disabled]="saving()">Add book</button>
          </form>
        }
      </section>
      <section class="card"><div class="panel-head"><div><h2>Issued books</h2><p>Outstanding and returned issues</p></div></div>
        @if (issues().length === 0) { <div class="empty">No issue records are available.</div> }
        @for (issue of issues(); track issue.id) {
          <div class="row"><div><strong>{{ issue.bookTitle }}</strong><small>{{ issue.studentName }} · due {{ issue.dueOn }}</small></div>
            @if (!issue.returnedOn && canManage) { <button type="button" (click)="returnBook(issue.id)">Return</button> } @else { <span>{{ issue.returnedOn ? 'Returned' : 'Issued' }}</span> }
          </div>
        }
        @if (canManage) {
          <form class="form issue-form" (ngSubmit)="issueBook()">
            <select name="bookId" [(ngModel)]="issue.bookId" required>
              <option value="">Select book</option>
              @for (book of books(); track book.id) { <option [value]="book.id">{{ book.title }}</option> }
            </select>
            <select name="studentId" [(ngModel)]="issue.studentId" required>
              <option value="">Select student</option>
              @for (student of students(); track student.id) { <option [value]="student.id">{{ student.firstName }} {{ student.lastName }}</option> }
            </select>
            <input name="dueOn" type="date" [(ngModel)]="issue.dueOn" required>
            <button type="submit">Issue book</button>
          </form>
        }
      </section>
    </div>
  `,
  styles: [`
    h1,h2,p { margin: 0 } h1 { color: var(--ink) } h2 { color: var(--ink); font-size: 16px } p { color: var(--muted) }
    .grid { display:grid; grid-template-columns:1fr 1fr; gap:16px }
    .card { border:1px solid var(--line); border-radius:14px; background:var(--surface); padding:18px; box-shadow:var(--shadow-sm) }
    .panel-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:12px }
    .row { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:10px 0; border-bottom:1px solid var(--line); color:var(--ink) }
    .row div { display:grid } .row small { color:var(--muted) }
    .row button,.form button { border:0; border-radius:8px; background:var(--primary); color:white; padding:8px 10px; cursor:pointer }
    .form { display:grid; grid-template-columns:2fr 1fr 1fr 90px auto; gap:8px; margin-top:14px }
    .issue-form { grid-template-columns:2fr 2fr 1fr auto }
    input { min-width:0; border:1px solid var(--line); border-radius:8px; background:var(--surface); color:var(--ink); padding:9px }
    .empty,.alert { color:var(--muted); padding:16px 0 }.alert { color:var(--error) }
    @media(max-width:900px){.grid{grid-template-columns:1fr}.form{grid-template-columns:1fr 1fr}}
  `]
})
export class LibraryComponent implements OnInit {
  books = signal<any[]>([]);
  issues = signal<any[]>([]);
  students = signal<any[]>([]);
  loading = signal(true);
  saving = signal(false);
  error = signal<string | null>(null);
  canManage = false;
  book = { title: '', author: '', isbn: '', totalCopies: 1 };
  issue = { bookId: '', studentId: '', dueOn: '' };

  constructor(private api: ApiService, private ctx: SchoolContextService, private auth: AuthService) {}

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
