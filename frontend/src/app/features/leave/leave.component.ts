import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-leave',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div class="eyebrow">HRMS</div>
      <h1>Leave</h1>
      <p class="text-muted">Apply, approve and track staff leave. Payroll and salary remain restricted to HR roles.</p>
    </div>

    @if (error()) {
      <div class="alert" role="alert">{{ error() }} <button type="button" class="retry" (click)="reload()">Try again</button></div>
    }

    <div class="tiles">
      <button type="button" class="tile" style="--c:#f59e0b" [class.on]="filter === 'Pending'" (click)="setFilter('Pending')"><i class="pi pi-clock" aria-hidden="true"></i><span class="t-label">Pending</span><strong>{{ countBy('Pending') }}</strong></button>
      <button type="button" class="tile" style="--c:#10b981" [class.on]="filter === 'Approved'" (click)="setFilter('Approved')"><i class="pi pi-check-circle" aria-hidden="true"></i><span class="t-label">Approved</span><strong>{{ countBy('Approved') }}</strong></button>
      <button type="button" class="tile" style="--c:#ef4444" [class.on]="filter === 'Rejected'" (click)="setFilter('Rejected')"><i class="pi pi-times-circle" aria-hidden="true"></i><span class="t-label">Rejected</span><strong>{{ countBy('Rejected') }}</strong></button>
      <button type="button" class="tile" style="--c:#0369a1" [class.on]="filter === ''" (click)="setFilter('')"><i class="pi pi-list" aria-hidden="true"></i><span class="t-label">All requests</span><strong>{{ requests().length }}</strong></button>
    </div>

    <div class="card">
      <strong>Leave balance {{ balance()?.year ?? '' }}</strong>
      @if (loading() && !balance() && !types().length) {
        <div class="skeleton" aria-busy="true" aria-label="Loading leave balance"><span></span></div>
      } @else if (balance() && balance().linked === false) {
        <div class="empty">
          <i class="pi pi-link" aria-hidden="true"></i>
          <strong>Your login is not linked to a staff record</strong>
          <p>Ask HR to link your account so leave can be applied for and balances shown.</p>
        </div>
      } @else if (canApprove && !employeeId) {
        <p class="muted">Select a staff member in the form below to see their balance.</p>
        @if (types().length) {
          <ul>@for (t of types(); track t.id) { <li>{{ t.name }} · allowance {{ t.maxDaysPerYear }} days a year</li> }</ul>
        }
      } @else if (balance()?.items?.length) {
        <div class="bal">
          @for (b of balance().items; track b.leaveTypeId) {
            <div class="bal-card">
              <span class="bal-name">{{ b.name }}</span>
              <span class="bal-left">{{ b.remaining }}<small> of {{ b.allowance }} left</small></span>
              <span class="bal-sub">{{ b.approved }} taken · {{ b.pending }} pending</span>
            </div>
          }
        </div>
      } @else if (!error()) {
        <div class="empty">
          <i class="pi pi-calendar" aria-hidden="true"></i>
          <strong>No leave types yet</strong>
          <p>Types HR configures for this school will show up here with their yearly limit.</p>
        </div>
      }
    </div>

    <form class="card" (ngSubmit)="apply()">
      <strong>Apply for leave</strong>
      <div class="row">
        @if (canApprove) {
          <select [(ngModel)]="employeeId" (ngModelChange)="loadBalance()" name="employee" required aria-label="Staff member">
            <option value="">Staff member</option>
            @for (e of employees(); track e.id) {
              <option [value]="e.id">{{ e.firstName }} {{ e.lastName }}</option>
            }
          </select>
        }
        <select [(ngModel)]="leaveTypeId" name="type" required aria-label="Leave type">
          <option value="">Leave type</option>
          @for (t of types(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }
        </select>
        <input type="date" [(ngModel)]="fromDate" name="from" required aria-label="From date" />
        <input type="date" [(ngModel)]="toDate" name="to" [min]="fromDate" required aria-label="To date" />
        <input [(ngModel)]="reason" name="reason" placeholder="Reason" aria-label="Reason" />
        <button class="btn-primary" type="submit" [disabled]="saving() || !canSubmit()">{{ saving() ? 'Submitting…' : 'Submit' }}</button>
      </div>
      @if (days() > 0) { <p class="muted">{{ days() }} day(s) requested{{ selectedLeft() !== null ? ' · ' + selectedLeft() + ' left in this leave type' : '' }}.</p> }
      @if (days() < 0) { <p class="err" role="alert">The end date is before the start date.</p> }
      @if (notice()) { <p class="ok" role="status"><i class="pi pi-check-circle" aria-hidden="true"></i> {{ notice() }}</p> }
    </form>

    @if (loading() && !requests().length) {
      <div class="skeleton" aria-busy="true" aria-label="Loading leave requests">
        @for (row of [1, 2]; track row) { <span></span> }
      </div>
    } @else {
      <div class="card">
        <strong>{{ canApprove ? 'Requests' : 'My requests' }}</strong>
        @if (!requests().length && !error()) {
          <div class="empty">
            <i class="pi pi-inbox" aria-hidden="true"></i>
            <strong>No leave requests yet</strong>
            <p>{{ canApprove ? 'Staff requests will show up here with a status you can approve or reject.' : 'After you submit leave, the request will show up here with its status.' }}</p>
          </div>
        }
        @for (r of shownRequests(); track r.id) {
          <article class="req" [ngClass]="'s-' + r.status.toLowerCase()">
            <span class="av">{{ initials(r.employee) }}</span>
            <div class="rw">
              <div class="title-row">
                <strong>{{ r.employee }}</strong>
                <span [class]="'pill ' + leaveClass(r.status)"><i [class]="leaveIcon(r.status)" aria-hidden="true"></i> {{ r.status }}</span>
              </div>
              <small>{{ r.leaveType }} · {{ r.fromDate }} → {{ r.toDate }} · {{ dayCount(r) }} day(s){{ r.reason ? ' · ' + r.reason : '' }}</small>
            </div>
            @if (canApprove && r.status === 'Pending') {
              <div class="actions">
                <button class="btn-primary" type="button" (click)="act(r.id, true)">Approve</button>
                <button type="button" class="ghost" (click)="act(r.id, false)">Reject</button>
              </div>
            }
          </article>
        } @empty {
          @if (requests().length) { <p class="muted">No {{ filter.toLowerCase() }} requests.</p> }
        }
      </div>
    }
  `,
  styles: [`
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; text-align: left; font: inherit; color: var(--ink); cursor: pointer; margin: 0;
      background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .tile.on { outline: 2px solid var(--c); background: color-mix(in srgb, var(--c) 8%, var(--surface)); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 20px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .t-label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .req { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 12px; align-items: center; margin-top: 10px; padding: 12px 14px; border: 1px solid var(--line); border-left: 5px solid #f59e0b; border-radius: 14px; background: var(--surface); }
    .req.s-approved { border-left-color: #10b981; } .req.s-rejected { border-left-color: #ef4444; }
    .av { width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; color: #fff; font-weight: 800; font-size: 13px; background: var(--page-accent, var(--primary)); }
    .rw small { display: block; color: var(--muted); font-size: 12px; margin-top: 4px; }
    @media (max-width: 900px) { .tiles { grid-template-columns: 1fr 1fr; } .req { grid-template-columns: 44px minmax(0, 1fr); } .req .actions { grid-column: 2; } }
    .muted { color: var(--muted); font-size: 12px; margin: 8px 0 0; }
    .err { color: var(--danger); font-size: 12px; margin: 8px 0 0; }
    .bal { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-top: 10px; }
    .bal-card { display: grid; gap: 2px; border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; }
    .bal-name { font-size: 12px; font-weight: 700; color: var(--muted); }
    .bal-left { font-size: 22px; font-weight: 800; color: var(--ink); }
    .bal-left small { font-size: 12px; font-weight: 600; color: var(--muted); }
    .bal-sub { font-size: 11px; color: var(--muted); }
    .card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 16px; margin-bottom: 14px; box-shadow: var(--shadow-sm); }
    ul { margin: 8px 0 0; padding-left: 18px; font-size: 13px; color: var(--ink); }
    .title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .item { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line); }
    .item small { display: block; color: var(--muted); font-size: 11px; margin-top: 4px; }
    .pill { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; background: var(--warn-soft); color: var(--warn); font-size: 12px; font-weight: 700; }
    .pill.done { background: var(--success-soft); color: var(--success); }
    .pill.bad { background: var(--danger-soft); color: var(--danger); }
    button { margin-left: 6px; }
    .ghost { background: var(--surface); color: var(--navy); border: 1px solid var(--line); }
    .row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    input, select { height: 36px; border: 1px solid var(--line); border-radius: 8px; padding: 0 10px; background: var(--surface); color: var(--ink); }
    .ok { display: flex; align-items: center; gap: 8px; background: var(--success-soft); color: var(--success); padding: 10px 12px; border-radius: 8px; margin: 8px 0 0; }
    .alert { display: flex; gap: 12px; align-items: center; background: var(--warn-soft); color: var(--warn); padding: 10px 12px; border-radius: 8px; margin-bottom: 12px; }
    .retry { margin-left: auto; height: 32px; padding: 0 12px; border-radius: 8px; background: transparent; color: var(--warn); border: 1px solid var(--warn); cursor: pointer; }
    .empty { display: grid; justify-items: start; gap: 6px; margin-top: 10px; padding: 14px; border: 1px dashed var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); }
    .empty i { color: var(--primary); }
    .empty p { margin: 0; max-width: 62ch; color: var(--muted); }
    .skeleton { display: grid; gap: 10px; margin-top: 10px; }
    .skeleton span { display: block; height: 64px; border-radius: 12px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.2s ease infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
  `]
})
export class LeaveComponent implements OnInit {
  types = signal<any[]>([]);
  balance = signal<any>(null);
  filter = '';
  countBy(status: string) { return this.requests().filter(r => r.status === status).length; }
  setFilter(f: string) { this.filter = this.filter === f ? '' : f; }
  shownRequests() { return this.filter ? this.requests().filter(r => r.status === this.filter) : this.requests(); }
  initials(name: string) { return (name || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase()).join(''); }
  requests = signal<any[]>([]);
  error = signal<string | null>(null);
  notice = signal<string | null>(null);
  saving = signal(false);
  loading = signal(true);
  canApprove = false;
  employees = signal<any[]>([]);
  employeeId = '';
  leaveTypeId = '';
  fromDate = '';
  toDate = '';
  reason = '';

  constructor(private api: ApiService, public ctx: SchoolContextService, private auth: AuthService) {
    this.canApprove = ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'HRManager'].some(r => this.auth.hasRole(r));
  }

  ngOnInit() {
    if (!this.ctx.schoolId) { this.loading.set(false); return; }
    if (this.canApprove) {
      this.api.getEmployees(this.ctx.schoolId, 1, 100).subscribe({
        next: page => this.employees.set(page.items ?? [])
      });
    }
    this.reload();
    this.loadBalance();
  }

  days(): number {
    if (!this.fromDate || !this.toDate) return 0;
    const ms = new Date(this.toDate).getTime() - new Date(this.fromDate).getTime();
    return Math.round(ms / 86400000) + 1;
  }

  dayCount(r: any): number {
    return Math.round((new Date(r.toDate).getTime() - new Date(r.fromDate).getTime()) / 86400000) + 1;
  }

  selectedLeft(): number | null {
    const row = this.balance()?.items?.find((b: any) => b.leaveTypeId === this.leaveTypeId);
    return row ? row.remaining : null;
  }

  canSubmit(): boolean {
    return !!this.leaveTypeId && this.days() > 0 && (!this.canApprove || !!this.employeeId);
  }

  loadBalance() {
    if (!this.ctx.schoolId) return;
    if (this.canApprove && !this.employeeId) { this.balance.set(null); return; }
    this.api.getLeaveBalance(this.ctx.schoolId, this.canApprove ? this.employeeId : undefined).subscribe({
      next: b => this.balance.set(b),
      error: () => this.error.set('Could not load the leave balance.')
    });
  }

  apply() {
    if (!this.leaveTypeId || !this.fromDate || !this.toDate) return;
    if (this.canApprove && !this.employeeId) {
      this.error.set('Select the staff member this leave is for.');
      return;
    }
    this.saving.set(true);
    this.notice.set(null);
    this.error.set(null);
    this.api.applyLeave(this.ctx.schoolId, {
      employeeId: this.canApprove ? this.employeeId : null,
      leaveTypeId: this.leaveTypeId,
      fromDate: this.fromDate,
      toDate: this.toDate,
      reason: this.reason || null
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.notice.set('Leave request submitted. It is now pending approval.');
        this.reason = '';
        this.reload();
        this.loadBalance();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(e?.error?.error ?? 'Could not submit leave. Your staff record must be linked to this login.');
      }
    });
  }

  act(id: string, approve: boolean) {
    const call = approve
      ? this.api.approveLeave(this.ctx.schoolId, id)
      : this.api.rejectLeave(this.ctx.schoolId, id);
    call.subscribe({ next: () => { this.reload(); this.loadBalance(); }, error: (e) => this.error.set(e?.error?.error ?? 'Action failed.') });
  }

  leaveClass(status: string) {
    if (status === 'Approved') return 'done';
    if (status === 'Rejected') return 'bad';
    return 'wait';
  }

  leaveIcon(status: string) {
    if (status === 'Approved') return 'pi pi-check-circle';
    if (status === 'Rejected') return 'pi pi-times-circle';
    return 'pi pi-clock';
  }

  reload() {
    if (!this.ctx.schoolId) { this.loading.set(false); return; }
    this.loading.set(true);
    this.error.set(null);
    let pending = 2;
    const finish = () => {
      pending -= 1;
      if (pending <= 0) this.loading.set(false);
    };
    this.api.getLeaveTypes(this.ctx.schoolId).subscribe({
      next: t => { this.types.set(t); finish(); },
      error: () => { this.error.set('Could not load leave types.'); finish(); }
    });
    this.api.getLeaveRequests(this.ctx.schoolId).subscribe({
      next: r => { this.requests.set(r); finish(); },
      error: () => { this.error.set('Could not load leave requests.'); finish(); }
    });
  }
}
