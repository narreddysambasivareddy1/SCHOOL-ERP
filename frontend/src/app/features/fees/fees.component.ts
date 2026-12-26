import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { SchoolContextService } from '../../core/services/school-context.service';
import { MoneyPipe } from '../../shared/money.pipe';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/auth/auth.service';

interface Payment { id: string; amount: number; status: string; method: string; receiptNumber: string; paidAt: string; }
interface StudentOption { id: string; firstName: string; lastName: string; studentCode: string; className?: string; sectionName?: string; }
interface Schedule { items: { category: string; amount: number }[]; total: number; paid: number; outstanding: number; }
interface DueRow {
  studentId: string; studentCode: string; studentName: string; className: string; sectionName: string;
  scheduled: number; paid: number; outstanding: number;
}
type Tab = 'collect' | 'dues' | 'structure';

@Component({
  selector: 'app-fees',
  standalone: true,
  imports: [CommonModule, FormsModule, TableModule, TagModule, MoneyPipe],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">FEES & PAYMENTS</div>
        <h1>Fee collection</h1>
        <p>Outstanding is this academic year's class fee schedule minus the receipts recorded for that year. A receipt marked Successful means it was recorded at the counter; no card gateway is charged.</p>
      </div>
    </div>

    @if (canCollect) {
      <div class="fee-tabs" role="tablist">
        <button type="button" role="tab" [class.on]="tab() === 'collect'" [attr.aria-selected]="tab() === 'collect'" (click)="tab.set('collect')"><i class="pi pi-wallet" aria-hidden="true"></i> Collect payment</button>
        <button type="button" role="tab" [class.on]="tab() === 'dues'" [attr.aria-selected]="tab() === 'dues'" (click)="openDues()"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> Dues</button>
        <button type="button" role="tab" [class.on]="tab() === 'structure'" [attr.aria-selected]="tab() === 'structure'" (click)="openStructure()"><i class="pi pi-sitemap" aria-hidden="true"></i> Fee structure</button>
      </div>
    } @else if (children().length > 1) {
      <div class="fee-toolbar">
        <label>Student
          <select [ngModel]="studentId" (ngModelChange)="chooseChild($event)">
            @for (c of children(); track c.studentId) {
              <option [value]="c.studentId">{{ c.firstName }} {{ c.lastName }}</option>
            }
          </select>
        </label>
      </div>
    }

    @if (notice()) { <p class="ok" role="status">{{ notice() }}</p> }
    @if (error()) {
      <p class="alert" role="alert">{{ error() }}
        @if (studentId && tab() === 'collect') { <button type="button" (click)="loadPayments()">Try again</button> }
      </p>
    }

    <!-- Collect payment (and read-only view for students and parents) -->
    @if (!canCollect || tab() === 'collect') {
      @if (canCollect) {
        <section class="fee-card">
          <label class="fee-label" for="fee-search">Find a student by name or admission number</label>
          <input id="fee-search" class="fee-input wide" type="search" autocomplete="off"
            [ngModel]="search" (ngModelChange)="onSearch($event)" name="search"
            placeholder="e.g. Ananya, Reddy or S1" />
          @if (searching()) {
            <p class="muted">Searching…</p>
          } @else if (search.trim() && !students().length) {
            <p class="muted">No student matches “{{ search.trim() }}” in this academic year.</p>
          } @else if (students().length) {
            <ul class="fee-results" role="listbox" aria-label="Matching students">
              @for (s of students(); track s.id) {
                <li>
                  <button type="button" role="option" [attr.aria-selected]="s.id === studentId" [class.on]="s.id === studentId" (click)="choose(s)">
                    <b class="av">{{ (s.firstName || '?').charAt(0) }}{{ (s.lastName || '').charAt(0) }}</b>
                    <strong>{{ s.firstName }} {{ s.lastName }}</strong>
                    <span>{{ s.studentCode }}@if (s.className) { · {{ s.className }} {{ s.sectionName }} }</span>
                  </button>
                </li>
              }
            </ul>
          }
        </section>
      }

      @if (studentId) {
        <section class="fee-card">
          <div class="fee-student">
            <div>
              <strong>{{ selected() ? selected()!.firstName + ' ' + selected()!.lastName : 'Selected student' }}</strong>
              @if (selected()) { <span class="muted">{{ selected()!.studentCode }}@if (selected()!.className) { · {{ selected()!.className }} {{ selected()!.sectionName }} }</span> }
            </div>
          </div>

          @if (scheduleLoading()) {
            <div class="skeleton" aria-busy="true" aria-label="Loading fee schedule"><span></span></div>
          } @else if (schedule()) {
            @if (!schedule()!.items.length) {
              <p class="muted">No class fee amounts are saved for this academic year, so no balance can be shown.</p>
            } @else {
              <div class="fee-sums">
                <div class="ft ft-blue"><i class="pi pi-list" aria-hidden="true"></i><small>Scheduled</small><strong>{{ schedule()!.total | money }}</strong></div>
                <div class="ft ft-green"><i class="pi pi-check-circle" aria-hidden="true"></i><small>Paid</small><strong>{{ schedule()!.paid | money }}</strong></div>
                <div class="ft" [class.ft-amber]="schedule()!.outstanding > 0" [class.ft-green]="schedule()!.outstanding <= 0">
                  <i class="pi pi-wallet" aria-hidden="true"></i><small>Outstanding</small><strong>{{ schedule()!.outstanding | money }}</strong>
                </div>
              </div>
              <div class="fee-lines">
                @for (row of schedule()!.items; track row.category) {
                  <div class="line"><span>{{ row.category }}</span><span>{{ row.amount | money }}</span></div>
                }
              </div>
            }
          }

          @if (canCollect) {
            <form class="fee-form" (ngSubmit)="record()">
              <label>Amount
                <input class="fee-input" type="number" min="0.01" step="0.01" [(ngModel)]="amount" name="amount" required />
              </label>
              <label>Method
                <select class="fee-input" [(ngModel)]="method" name="method">
                  @for (m of methods; track m) { <option>{{ m }}</option> }
                </select>
              </label>
              <button class="btn-primary" type="submit" [disabled]="saving() || !canSubmit()">
                {{ saving() ? 'Recording…' : 'Record payment' }}
              </button>
              @if (schedule() && schedule()!.items.length && schedule()!.outstanding > 0) {
                <button class="btn-ghost" type="button" (click)="amount = schedule()!.outstanding">Pay full balance</button>
              }
            </form>
            @if (amountProblem()) { <p class="hint" role="alert">{{ amountProblem() }}</p> }
          }
        </section>

        @if (loading()) {
          <div class="skeleton" aria-busy="true" aria-label="Loading receipts">
            @for (row of [1, 2, 3]; track row) { <span></span> }
          </div>
        } @else if (payments().length) {
          <p class="total">Recorded {{ recorded() | money }} · {{ payments().length }} receipt(s)</p>
          <div class="table-scroll">
            <p-table [value]="payments()" styleClass="p-datatable-sm">
              <ng-template pTemplate="header">
                <tr><th>Receipt</th><th class="num">Amount</th><th>Method</th><th>Status</th><th>Date</th></tr>
              </ng-template>
              <ng-template pTemplate="body" let-p>
                <tr>
                  <td><strong>{{ p.receiptNumber || 'Pending' }}</strong></td>
                  <td class="num">{{ p.amount | money }}</td>
                  <td>{{ p.method }}</td>
                  <td><p-tag [value]="p.status" [severity]="p.status === 'Successful' ? 'success' : 'warn'" /></td>
                  <td>{{ p.paidAt | date:'dd MMM yyyy' }}</td>
                </tr>
              </ng-template>
            </p-table>
          </div>
        } @else if (!error()) {
          <div class="empty">
            <i class="pi pi-wallet" aria-hidden="true"></i>
            <strong>No receipts for this student yet</strong>
            <p>Payments recorded for this student will show here.</p>
          </div>
        }
      } @else if (canCollect) {
        <div class="empty">
          <i class="pi pi-search" aria-hidden="true"></i>
          <strong>Search for a student to collect a payment</strong>
          <p>Type part of a name or the admission number. The student's fee balance appears once you pick them.</p>
        </div>
      } @else if (!error() && !loading()) {
        <div class="empty">
          <i class="pi pi-wallet" aria-hidden="true"></i>
          <strong>No fee record to show</strong>
          <p>Fees appear here once a student is linked to your login.</p>
        </div>
      }
    }

    <!-- Dues -->
    @if (canCollect && tab() === 'dues') {
      <section class="fee-card">
        <div class="fee-toolbar">
          <label>Class
            <select class="fee-input" [(ngModel)]="duesClassId" (ngModelChange)="loadDues()" name="duesClass">
              <option value="">All classes</option>
              @for (c of classes(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </label>
          <button type="button" class="btn-ghost" (click)="loadDues()" [disabled]="duesLoading()">Refresh</button>
        </div>
        @if (duesLoading()) {
          <div class="skeleton" aria-busy="true" aria-label="Loading dues">
            @for (row of [1, 2, 3]; track row) { <span></span> }
          </div>
        } @else if (dues()) {
          <div class="fee-sums">
            <div class="ft ft-violet"><i class="pi pi-users" aria-hidden="true"></i><small>Students with dues</small><strong>{{ dues()!.students.length }}</strong></div>
            <div class="ft ft-blue"><i class="pi pi-list" aria-hidden="true"></i><small>Scheduled</small><strong>{{ dues()!.totalScheduled | money }}</strong></div>
            <div class="ft ft-amber"><i class="pi pi-exclamation-circle" aria-hidden="true"></i><small>Outstanding</small><strong>{{ dues()!.totalOutstanding | money }}</strong></div>
          </div>
          @if (!dues()!.students.length) {
            <div class="empty">
              <i class="pi pi-check-circle" aria-hidden="true"></i>
              <strong>No outstanding dues</strong>
              <p>Either every enrolled student has paid in full, or no class fee amounts are saved yet (see the Fee structure tab).</p>
            </div>
          } @else {
            <div class="table-scroll">
              <p-table [value]="dues()!.students" styleClass="p-datatable-sm">
                <ng-template pTemplate="header">
                  <tr><th>Student</th><th>Class</th><th class="num">Scheduled</th><th class="num">Paid</th><th class="num">Outstanding</th><th></th></tr>
                </ng-template>
                <ng-template pTemplate="body" let-d>
                  <tr>
                    <td><strong>{{ d.studentName }}</strong><br /><span class="muted">{{ d.studentCode }}</span></td>
                    <td>{{ d.className }} {{ d.sectionName }}</td>
                    <td class="num">{{ d.scheduled | money }}</td>
                    <td class="num">{{ d.paid | money }}</td>
                    <td class="num due-text">{{ d.outstanding | money }}</td>
                    <td><button type="button" class="btn-primary sm" (click)="collectFor(d)"><i class="pi pi-wallet" aria-hidden="true"></i> Collect</button></td>
                  </tr>
                </ng-template>
              </p-table>
            </div>
          }
        }
      </section>
    }

    <!-- Fee structure -->
    @if (canCollect && tab() === 'structure') {
      <section class="fee-card">
        <strong>Class fee amounts for this academic year</strong>
        <form class="fee-form" (ngSubmit)="saveStructure()">
          <label>Class
            <select class="fee-input" [(ngModel)]="structure.classId" name="feeClass">
              <option value="">Select class</option>
              @for (c of classes(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </label>
          <label>Category
            <select class="fee-input" [(ngModel)]="structure.categoryId" name="feeCategory">
              <option value="">Select category</option>
              @for (c of categories(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </label>
          <label>Amount
            <input class="fee-input" type="number" min="1" step="0.01" [(ngModel)]="structure.amount" name="feeAmount" />
          </label>
          <button class="btn-primary" type="submit" [disabled]="savingStructure()">Save fee amount</button>
        </form>
        <form class="fee-form" (ngSubmit)="addCategory()">
          <label>New category
            <input class="fee-input" [(ngModel)]="newCategory" name="newCategory" placeholder="e.g. Transport" />
          </label>
          <button class="btn-ghost" type="submit" [disabled]="savingStructure() || !newCategory.trim()">Add category</button>
        </form>
        @if (structures().length) {
          <div class="fee-lines">
            @for (row of structures(); track row.id) {
              <div class="line"><span>{{ row.className }} · {{ row.category }}</span><span>{{ row.amount | money }}</span></div>
            }
          </div>
        } @else {
          <p class="muted">No fee amounts saved yet for this academic year.</p>
        }
      </section>
    }
  `,
  styles: [`
    :host { display: block; }
    .fee-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .fee-tabs button { display: inline-flex; align-items: center; gap: 7px; height: 38px; padding: 0 16px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; box-shadow: var(--shadow-sm); }
    .fee-tabs button.on { background: var(--page-accent, var(--primary)); border-color: var(--page-accent, var(--primary)); color: #fff; }
    .fee-card { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; box-shadow: var(--shadow-sm); padding: 16px; margin-bottom: 14px; display: grid; gap: 12px; }
    .fee-label, label { display: grid; gap: 4px; font-size: 12px; font-weight: 650; color: var(--muted); }
    .fee-input, select.fee-input { height: 38px; border: 1px solid var(--line); border-radius: 8px; padding: 0 10px; background: var(--surface); color: var(--ink); min-width: 0; font: inherit; font-size: 13px; }
    .fee-input.wide { width: 100%; max-width: 520px; }
    .fee-toolbar { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; margin-bottom: 10px; }
    .fee-results { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; max-height: 280px; overflow: auto; }
    .fee-results button { display: flex; justify-content: space-between; gap: 12px; width: 100%; text-align: left; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); padding: 9px 12px; cursor: pointer; font: inherit; font-size: 13px; }
    .fee-results button span { color: var(--muted); }
    .fee-results button:hover, .fee-results button.on { border-color: var(--primary); background: var(--primary-soft); }
    .fee-student { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: baseline; }
    .fee-student strong { font-size: 16px; }
    .fee-sums { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .ft { --c: var(--primary); display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; padding: 14px; border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow-sm); }
    .ft i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 18px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .ft small { color: var(--muted); font-size: 12px; font-weight: 700; }
    .ft strong { font-size: 22px; line-height: 1.1; }
    .ft-blue { --c: #2563eb; } .ft-green { --c: #059669; } .ft-amber { --c: #d97706; } .ft-violet { --c: #7c3aed; }
    .av { display: inline-grid; place-items: center; flex: 0 0 auto; width: 32px; height: 32px; border-radius: 50%; background: var(--primary-soft); color: var(--primary); font-size: 12px; font-weight: 800; text-transform: uppercase; }
    .fee-results button { align-items: center; }
    .btn-primary.sm { height: 32px; padding: 0 12px; font-size: 12px; display: inline-flex; align-items: center; gap: 6px; }
    .fee-lines .line, .line { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid var(--line); font-size: 13px; }
    .fee-form { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; }
    .btn-primary, .btn-ghost { height: 38px; border-radius: 8px; padding: 0 14px; font: inherit; font-weight: 650; cursor: pointer; }
    .btn-primary { border: 0; background: var(--primary); color: #fff; }
    .btn-primary:disabled { opacity: .55; cursor: not-allowed; }
    .btn-ghost { border: 1px solid var(--line); background: transparent; color: var(--ink); }
    .total { font-weight: 700; color: var(--navy); margin: 4px 0 8px; }
    .num { text-align: right; }
    .due-text { color: var(--warn); font-weight: 700; }
    .muted { color: var(--muted); font-size: 12px; margin: 0; }
    .hint { margin: 0; color: var(--warn); font-size: 12px; }
    .table-scroll { overflow-x: auto; }
    .ok { background: var(--success-soft); color: var(--success); padding: 10px 12px; border-radius: 8px; }
    .alert { display: flex; gap: 12px; align-items: center; background: var(--warn-soft); color: var(--warn); padding: 10px 12px; border-radius: 8px; }
    .alert button { margin-left: auto; border: 1px solid var(--warn); background: transparent; color: var(--warn); border-radius: 8px; padding: 6px 10px; cursor: pointer; }
    .skeleton { display: grid; gap: 8px; margin-top: 6px; }
    .skeleton span { display: block; height: 36px; border-radius: 8px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.4s linear infinite; }
    .empty { display: grid; justify-items: start; gap: 6px; margin-top: 12px; padding: 20px; border-radius: 12px; background: var(--surface); box-shadow: var(--shadow-sm); }
    .empty i { color: var(--primary); }
    .empty p { margin: 0; max-width: 62ch; color: var(--muted); }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (max-width: 640px) { .fee-form > * { flex: 1 1 100%; } .fee-results button { flex-direction: column; gap: 2px; } }
  `]
})
export class FeesComponent implements OnInit, OnDestroy {
  readonly methods = ['Cash', 'UPI', 'Card', 'Cheque', 'Bank transfer'];

  tab = signal<Tab>('collect');
  payments = signal<Payment[]>([]);
  students = signal<StudentOption[]>([]);
  selected = signal<StudentOption | null>(null);
  children = signal<any[]>([]);
  loading = signal(false);
  searching = signal(false);
  scheduleLoading = signal(false);
  saving = signal(false);
  studentId = '';
  search = '';
  amount: number | null = null;
  method = 'Cash';
  notice = signal<string | null>(null);
  error = signal<string | null>(null);
  schedule = signal<Schedule | null>(null);
  classes = signal<any[]>([]);
  categories = signal<any[]>([]);
  structures = signal<any[]>([]);
  savingStructure = signal(false);
  newCategory = '';
  structure = { classId: '', categoryId: '', amount: 0 };
  dues = signal<{ students: DueRow[]; totalScheduled: number; totalPaid: number; totalOutstanding: number } | null>(null);
  duesLoading = signal(false);
  duesClassId = '';
  canCollect = false;
  recorded = computed(() => this.payments()
    .filter(p => p.status === 'Successful')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0));

  private family = false;
  private self = false;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchSeq = 0;

  constructor(private api: ApiService, public ctx: SchoolContextService, auth: AuthService) {
    // Same roles the API allows to record payments (FeesStaff).
    this.canCollect = ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'Accountant'].some(r => auth.hasRole(r));
    this.family = auth.hasRole('Parent');
    this.self = auth.hasRole('Student') && !this.canCollect;
  }

  ngOnInit() {
    if (!this.ctx.schoolId) { this.error.set('No school is selected.'); return; }
    if (this.canCollect) {
      this.api.getClasses(this.ctx.schoolId).subscribe({ next: rows => this.classes.set(rows ?? []) });
      return;
    }
    if (this.self) {
      this.loading.set(true);
      this.api.getMyStudent(this.ctx.schoolId).subscribe({
        next: me => { this.studentId = me.id; this.selected.set({ id: me.id, firstName: me.firstName, lastName: me.lastName, studentCode: me.studentCode }); this.loadPayments(); },
        error: () => { this.loading.set(false); this.error.set('Your student record is not linked to this login.'); }
      });
      return;
    }
    if (this.family) {
      this.loading.set(true);
      this.api.getParentChildren().subscribe({
        next: rows => {
          this.children.set(rows ?? []);
          if (rows?.[0]) this.chooseChild(rows[0].studentId);
          else this.loading.set(false);
        },
        error: () => { this.loading.set(false); this.error.set('Could not load linked students.'); }
      });
    }
  }

  ngOnDestroy() { if (this.searchTimer) clearTimeout(this.searchTimer); }

  onSearch(value: string) {
    this.search = value;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (!value.trim()) { this.students.set([]); this.searching.set(false); return; }
    this.searching.set(true);
    this.searchTimer = setTimeout(() => this.findStudents(), 300);
  }

  private findStudents() {
    const seq = ++this.searchSeq;
    this.api.getStudents(this.ctx.schoolId, this.ctx.academicYearId, 1, 20, this.search.trim()).subscribe({
      next: page => { if (seq === this.searchSeq) { this.students.set(page.items ?? []); this.searching.set(false); } },
      error: () => { if (seq === this.searchSeq) { this.searching.set(false); this.error.set('Could not search students.'); } }
    });
  }

  choose(s: StudentOption) {
    this.selected.set(s);
    this.studentId = s.id;
    this.notice.set(null);
    this.amount = null;
    this.loadPayments();
  }

  chooseChild(id: string) {
    const c = this.children().find(x => x.studentId === id);
    this.selected.set(c ? { id, firstName: c.firstName, lastName: c.lastName, studentCode: c.studentCode ?? '' } : null);
    this.studentId = id;
    this.loadPayments();
  }

  collectFor(d: DueRow) {
    const [firstName, ...rest] = d.studentName.split(' ');
    this.tab.set('collect');
    this.choose({ id: d.studentId, firstName, lastName: rest.join(' '), studentCode: d.studentCode, className: d.className, sectionName: d.sectionName });
  }

  loadPayments() {
    if (!this.studentId || !this.ctx.schoolId) return;
    this.loading.set(true);
    this.error.set(null);
    this.schedule.set(null);
    this.api.getStudentPayments(this.ctx.schoolId, this.studentId).subscribe({
      next: p => { this.payments.set(p); this.loading.set(false); },
      error: (e) => { this.loading.set(false); this.error.set(e?.status === 403 ? 'You do not have access to this student\u2019s fees.' : 'Could not load receipts.'); }
    });
    if (this.ctx.academicYearId) {
      this.scheduleLoading.set(true);
      this.api.getFeeSchedule(this.ctx.schoolId, this.studentId, this.ctx.academicYearId).subscribe({
        next: s => { this.schedule.set(s); this.scheduleLoading.set(false); if (this.canCollect && s.outstanding > 0 && !this.amount) this.amount = s.outstanding; },
        error: () => { this.scheduleLoading.set(false); this.error.set('Could not load the fee schedule.'); }
      });
    }
  }

  amountProblem(): string | null {
    const value = Number(this.amount);
    if (this.amount === null || this.amount === undefined || this.amount === ('' as any)) return null;
    if (!(value > 0)) return 'Enter an amount greater than zero.';
    if (Math.round(value * 100) !== value * 100 && Math.abs(Math.round(value * 100) - value * 100) > 1e-6) return 'Use at most two decimal places.';
    const s = this.schedule();
    if (s && s.items.length && value > s.outstanding) return `This is more than the outstanding balance (${s.outstanding.toFixed(2)}).`;
    return null;
  }

  canSubmit(): boolean {
    return !!this.studentId && !!this.ctx.academicYearId && Number(this.amount) > 0 && !this.amountProblem();
  }

  record() {
    if (!this.canSubmit()) return;
    this.saving.set(true);
    this.notice.set(null);
    this.error.set(null);
    this.api.recordPayment(this.ctx.schoolId, {
      studentId: this.studentId,
      academicYearId: this.ctx.academicYearId,
      amount: Number(this.amount),
      method: this.method
    }).subscribe({
      next: r => {
        this.saving.set(false);
        this.notice.set(`Receipt ${r.receiptNumber} recorded for ${Number(r.amount).toFixed(2)}.`);
        this.amount = null;
        this.loadPayments();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(e?.error?.error ?? 'Could not record the payment.');
      }
    });
  }

  openDues() { this.tab.set('dues'); if (!this.dues()) this.loadDues(); }

  loadDues() {
    if (!this.ctx.academicYearId) { this.error.set('Select an academic year first.'); return; }
    this.duesLoading.set(true);
    this.error.set(null);
    this.api.getFeeDues(this.ctx.schoolId, this.ctx.academicYearId, this.duesClassId || undefined).subscribe({
      next: d => { this.dues.set(d); this.duesLoading.set(false); },
      error: () => { this.duesLoading.set(false); this.error.set('Could not load dues.'); }
    });
  }

  openStructure() { this.tab.set('structure'); this.loadStructures(); }

  loadStructures() {
    this.api.getFeeCategories(this.ctx.schoolId).subscribe({ next: rows => this.categories.set(rows ?? []) });
    if (!this.ctx.academicYearId) return;
    this.api.getFeeStructures(this.ctx.schoolId, this.ctx.academicYearId).subscribe({ next: rows => this.structures.set(rows ?? []) });
  }

  addCategory() {
    if (!this.newCategory.trim()) return;
    this.savingStructure.set(true);
    this.api.saveFeeCategory(this.ctx.schoolId, this.newCategory.trim()).subscribe({
      next: () => { this.savingStructure.set(false); this.newCategory = ''; this.notice.set('Fee category saved.'); this.loadStructures(); },
      error: (e) => { this.savingStructure.set(false); this.error.set(e?.error?.error || 'Could not save the category.'); }
    });
  }

  saveStructure() {
    const amount = Number(this.structure.amount);
    if (!this.structure.classId || !this.structure.categoryId || !(amount > 0) || !this.ctx.academicYearId) {
      this.error.set('Choose a class, a category and an amount greater than zero.');
      return;
    }
    this.savingStructure.set(true);
    this.error.set(null);
    this.api.saveFeeStructure(this.ctx.schoolId, {
      academicYearId: this.ctx.academicYearId,
      classId: this.structure.classId,
      feeCategoryId: this.structure.categoryId,
      amount
    }).subscribe({
      next: () => { this.savingStructure.set(false); this.notice.set('Fee amount saved.'); this.structure.amount = 0; this.dues.set(null); this.loadStructures(); },
      error: (e) => { this.savingStructure.set(false); this.error.set(e?.error?.error || 'Could not save the fee amount.'); }
    });
  }
}
