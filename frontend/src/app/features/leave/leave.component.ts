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

    <div class="card">
      <strong>Leave types</strong>
      @if (loading() && !types().length) {
        <div class="skeleton" aria-busy="true" aria-label="Loading leave types">
          <span></span>
        </div>
      } @else if (!types().length && !error()) {
        <div class="empty">
          <i class="pi pi-calendar" aria-hidden="true"></i>
          <strong>No leave types yet</strong>
          <p>Types HR configures for this school will show up here with their yearly limit.</p>
        </div>
      } @else if (types().length) {
        <ul>
          @for (t of types(); track t.id) {
            <li>{{ t.name }} · max {{ t.maxDaysPerYear }} days</li>
          }
        </ul>
      }
    </div>

    <form class="card" (ngSubmit)="apply()">
      <strong>Apply for leave</strong>
      <div class="row">
        @if (canApprove) {
          <select [(ngModel)]="employeeId" name="employee" required>
            <option value="">Staff member</option>
            @for (e of employees(); track e.id) {
              <option [value]="e.id">{{ e.firstName }} {{ e.lastName }}</option>
            }
          </select>
        }
        <select [(ngModel)]="leaveTypeId" name="type" required>
          <option value="">Leave type</option>
          @for (t of types(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }
        </select>
        <input type="date" [(ngModel)]="fromDate" name="from" required />
        <input type="date" [(ngModel)]="toDate" name="to" required />
        <input [(ngModel)]="reason" name="reason" placeholder="Reason" />
        <button class="btn-primary" type="submit" [disabled]="saving()">Submit</button>
      </div>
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
        @for (r of requests(); track r.id) {
          <div class="item">
            <div>
              <div class="title-row">
                <strong>{{ r.employee }}</strong>
                <span [class]="'pill ' + leaveClass(r.status)">
                  <i [class]="leaveIcon(r.status)" aria-hidden="true"></i>
                  {{ r.status }}
                </span>
              </div>
              <small>{{ r.leaveType }} · {{ r.fromDate }} → {{ r.toDate }}</small>
            </div>
            @if (canApprove && r.status === 'Pending') {
              <div class="actions">
                <button class="btn-primary" type="button" (click)="act(r.id, true)">Approve</button>
                <button type="button" class="ghost" (click)="act(r.id, false)">Reject</button>
              </div>
            }
          </div>
        }
      </div>
    }
  `,
  styles: [`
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
    this.canApprove = this.auth.hasRole('SchoolAdmin') || this.auth.hasRole('PlatformSuperAdmin') || this.auth.hasRole('HRManager');
  }

  ngOnInit() {
    if (!this.ctx.schoolId) { this.loading.set(false); return; }
    if (this.canApprove) {
      this.api.getEmployees(this.ctx.schoolId, 1, 100).subscribe({
        next: page => this.employees.set(page.items ?? [])
      });
    }
    this.reload();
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
        this.notice.set('Leave request submitted.');
        this.reason = '';
        this.reload();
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
    call.subscribe({ next: () => this.reload(), error: (e) => this.error.set(e?.error?.error ?? 'Action failed.') });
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
