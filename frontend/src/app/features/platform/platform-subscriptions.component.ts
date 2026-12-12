import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-subscriptions',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <header class="platform-page-head">
      <div>
        <div class="platform-kicker">SAAS ADMINISTRATION</div>
        <h1>Subscriptions</h1>
        <p>Plan assignment and limits only. This screen does not record payments or mark invoices as paid.</p>
      </div>
    </header>
    <div class="platform-note">Payment processing is not connected. Assigning a plan does not create a billing record.</div>
    @if (loading()) { <div class="platform-loading">Loading subscriptions…</div> }
    @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
    <div class="platform-grid-2">
      <section class="platform-surface">
        <h2>Plans</h2>
        @for (plan of plans(); track plan.id) {
          <article style="padding:8px 0;border-bottom:1px solid var(--line)">
            <strong>{{ plan.name }}</strong> · {{ plan.code }}
            <div>Students {{ plan.maxStudents || 'Unlimited' }} · Users {{ plan.maxUsers || 'Unlimited' }} · Schools {{ plan.maxSchools || 'Unlimited' }} · Campuses {{ plan.maxCampuses || 'Unlimited' }}</div>
          </article>
        }
        @if (!plans().length) { <div class="platform-empty">No plans have been configured.</div> }
        <form (ngSubmit)="savePlan()" style="margin-top:12px">
          <div class="platform-form-grid">
            <label class="platform-field">Code<input [(ngModel)]="plan.code" name="code" required /></label>
            <label class="platform-field">Name<input [(ngModel)]="plan.name" name="name" required /></label>
            <label class="platform-field">Max students<input type="number" [(ngModel)]="plan.maxStudents" name="maxStudents" /></label>
            <label class="platform-field">Max users<input type="number" [(ngModel)]="plan.maxUsers" name="maxUsers" /></label>
            <label class="platform-field">Max schools<input type="number" [(ngModel)]="plan.maxSchools" name="maxSchools" /></label>
            <label class="platform-field">Max campuses<input type="number" [(ngModel)]="plan.maxCampuses" name="maxCampuses" /></label>
          </div>
          <button class="platform-btn secondary" type="submit">Save plan</button>
        </form>
      </section>
      <section class="platform-surface">
        <h2>Assign to an organization</h2>
        <form (ngSubmit)="assign()">
          <label class="platform-field">Organization
            <select [(ngModel)]="assignment.organizationId" name="organizationId" required>
              <option value="">Select</option>
              @for (org of organizations(); track org.id) { <option [value]="org.id">{{ org.name }}</option> }
            </select>
          </label>
          <label class="platform-field">Plan
            <select [(ngModel)]="assignment.planId" name="planId" required>
              <option value="">Select</option>
              @for (plan of plans(); track plan.id) { <option [value]="plan.id">{{ plan.name }}</option> }
            </select>
          </label>
          <label class="platform-field">Status
            <select [(ngModel)]="assignment.status" name="status">
              <option>Active</option><option>Suspended</option><option>Expired</option><option>Cancelled</option>
            </select>
          </label>
          <label class="platform-field">Starts<input type="date" [(ngModel)]="assignment.startsOn" name="startsOn" required /></label>
          <label class="platform-field">Expires<input type="date" [(ngModel)]="assignment.expiresOn" name="expiresOn" /></label>
          <button class="platform-btn" type="submit">Assign plan</button>
        </form>
      </section>
    </div>
    <section class="platform-surface" style="margin-top:14px">
      <h2>Current assignments</h2>
      @if (!subscriptions().length) { <div class="platform-empty">No current assignments.</div> }
      <table class="platform-table" *ngIf="subscriptions().length">
        <thead><tr><th>Organization</th><th>Plan</th><th>Status</th><th>Window</th><th></th></tr></thead>
        <tbody>
          @for (row of subscriptions(); track row.id) {
            <tr>
              <td>{{ row.organizationName }}<div>{{ row.organizationCode }}</div></td>
              <td>{{ row.planName }}</td>
              <td>{{ row.status }}</td>
              <td>{{ row.startsAt | date:'mediumDate' }} – {{ row.expiresAt ? (row.expiresAt | date:'mediumDate') : 'Open' }}</td>
              <td><button class="platform-btn ghost" type="button" (click)="history(row)">History</button></td>
            </tr>
          }
        </tbody>
      </table>
      @if (historyItems().length) {
        <h2>History</h2>
        @for (item of historyItems(); track item.id) {
          <p>{{ item.plan?.name }} · {{ item.status }} · {{ item.startsAt | date:'mediumDate' }} · {{ item.isCurrent ? 'Current' : 'Previous' }}</p>
        }
      }
    </section>
  `
})
export class PlatformSubscriptionsComponent implements OnInit {
  plans = signal<any[]>([]);
  organizations = signal<any[]>([]);
  subscriptions = signal<any[]>([]);
  historyItems = signal<any[]>([]);
  loading = signal(true);
  error = signal('');
  plan: any = { code: '', name: '', maxStudents: null, maxUsers: null, maxSchools: null, maxCampuses: null, isActive: true };
  assignment: any = { organizationId: '', planId: '', status: 'Active', startsOn: new Date().toISOString().slice(0, 10), expiresOn: '' };

  constructor(private api: ApiService, private session: PlatformSessionService, private ui: PlatformUiService) {}

  ngOnInit() { this.reload(); }

  reload() {
    this.loading.set(true);
    const token = this.session.token()!;
    this.api.getPlatformPlans(token).subscribe({
      next: plans => this.plans.set(plans || []),
      error: err => this.error.set(this.ui.errorMessage(err, 'Plans could not be loaded.'))
    });
    this.api.getPlatformOrganizations(token, { page: 1, pageSize: 100 }).subscribe({ next: res => this.organizations.set(res.items || []) });
    this.api.getPlatformSubscriptions(token, { page: 1, pageSize: 50 }).subscribe({
      next: res => { this.subscriptions.set(res.items || []); this.loading.set(false); },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Subscriptions could not be loaded.')); }
    });
  }

  savePlan() {
    const body = { ...this.plan, isActive: true, description: 'Administrative plan. No payment is collected.' };
    ['maxStudents', 'maxUsers', 'maxSchools', 'maxCampuses'].forEach(key => { if (body[key] === '' || body[key] === null) body[key] = null; else body[key] = Number(body[key]); });
    this.api.savePlatformPlan(this.session.token()!, body).subscribe({
      next: () => { this.ui.toast('Plan saved.'); this.plan = { code: '', name: '', maxStudents: null, maxUsers: null, maxSchools: null, maxCampuses: null, isActive: true }; this.reload(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Plan could not be saved.'), 'err')
    });
  }

  assign() {
    const body = {
      planId: this.assignment.planId,
      status: this.assignment.status,
      startsAt: new Date(this.assignment.startsOn).toISOString(),
      expiresAt: this.assignment.expiresOn ? new Date(this.assignment.expiresOn).toISOString() : null,
      notes: 'Administrative assignment. No payment was collected or recorded.'
    };
    this.api.assignPlatformSubscription(this.session.token()!, this.assignment.organizationId, body).subscribe({
      next: () => { this.ui.toast('Subscription assigned. No payment was recorded.'); this.reload(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Subscription could not be assigned.'), 'err')
    });
  }

  history(row: any) {
    this.api.getPlatformSubscriptionHistory(this.session.token()!, row.tenantId).subscribe({
      next: res => this.historyItems.set(res.items || []),
      error: err => this.ui.toast(this.ui.errorMessage(err, 'History could not be loaded.'), 'err')
    });
  }
}
