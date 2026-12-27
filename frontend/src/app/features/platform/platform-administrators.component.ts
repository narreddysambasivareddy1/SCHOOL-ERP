import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-administrators',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <header class="platform-page-head">
      <div><div class="platform-kicker">ACCESS</div><h1>Administrators</h1><p>Invite organization administrators and follow invitation status. Password reset links are emailed and never shown here.</p></div>
    </header>
    <form class="platform-surface" (ngSubmit)="invite()">
      <h2>Invite an administrator</h2>
      <div class="platform-form-grid">
        <label class="platform-field">Organization
          <select [(ngModel)]="draft.organizationId" name="organizationId" required>
            <option value="">Select organization</option>
            @for (org of organizations(); track org.id) { <option [value]="org.id">{{ org.name }}</option> }
          </select>
        </label>
        <label class="platform-field">Role
          <select [(ngModel)]="draft.roleName" name="roleName">
            <option>OrganizationAdmin</option><option>SchoolAdmin</option><option>CampusAdmin</option>
            <option>HRManager</option><option>Accountant</option><option>AdmissionOfficer</option><option>FrontOffice</option>
          </select>
        </label>
        <label class="platform-field">Email<input type="email" [(ngModel)]="draft.email" name="email" required /></label>
        <label class="platform-field">Expires in days<input type="number" min="1" max="30" [(ngModel)]="draft.expiresInDays" name="expiresInDays" /></label>
        <label class="platform-field">First name<input [(ngModel)]="draft.firstName" name="firstName" required /></label>
        <label class="platform-field">Last name<input [(ngModel)]="draft.lastName" name="lastName" required /></label>
      </div>
      <button class="platform-btn" [disabled]="saving()">Send invitation</button>
      @if (inviteUrl()) { <div class="platform-note">Invitation link: {{ inviteUrl() }}</div> }
    </form>
    <div class="platform-toolbar" style="margin-top:14px">
      <input [(ngModel)]="search" name="search" placeholder="Search administrators" (keyup.enter)="load()" aria-label="Search administrators" />
      <select [(ngModel)]="status" name="status" (change)="load()" aria-label="Administrator status">
        <option value="">All</option><option value="active">Active</option><option value="suspended">Suspended</option>
      </select>
    </div>
    @if (loading()) { <div class="platform-loading">Loading administrators…</div> }
    @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
    <section class="platform-surface">
      <h2>Accounts</h2>
      @if (!administrators().length) { <div class="platform-empty">No organization administrators match this view.</div> }
      @for (admin of administrators(); track admin.id) {
        <article style="padding:10px 0;border-bottom:1px solid var(--line)">
          <strong>{{ admin.firstName }} {{ admin.lastName }}</strong> · {{ admin.email }}
          <div>{{ admin.organizationName }} · {{ (admin.roles || []).join(', ') }}</div>
          <span class="platform-pill" [class.off]="!admin.isActive">{{ admin.isActive ? 'Active' : 'Suspended' }}</span>
          <div class="platform-actions" style="margin-top:8px">
            <button class="platform-btn ghost" type="button" (click)="toggle(admin)">{{ admin.isActive ? 'Suspend' : 'Activate' }}</button>
            <button class="platform-btn ghost" type="button" (click)="reset(admin)">Send password reset</button>
            <button class="platform-btn ghost" type="button" (click)="activity(admin)">Activity</button>
          </div>
          @if (activityFor() === admin.id) {
            @for (item of activityItems(); track item.id) { <p><small>{{ item.action }} · {{ item.occurredAt | date:'medium' }}</small></p> }
            @if (!activityItems().length) { <p><small>No recorded activity for this administrator.</small></p> }
          }
        </article>
      }
    </section>
    <section class="platform-surface" style="margin-top:14px">
      <h2>Invitations</h2>
      @if (!invitations().length) { <div class="platform-empty">No invitations yet.</div> }
      @for (invite of invitations(); track invite.id) {
        <p>{{ invite.email }} · {{ invite.roleName }} · {{ invite.status }} · expires {{ invite.expiresAt | date:'mediumDate' }}
          @if (invite.status !== 'Accepted') { <button class="platform-btn ghost" type="button" (click)="resend(invite)">Resend</button> }
        </p>
      }
    </section>
    <section class="platform-surface" style="margin-top:14px">
      <h2>Platform operators</h2>
      <form class="platform-form-grid" (ngSubmit)="createOperator()">
        <label class="platform-field">Email<input type="email" [(ngModel)]="operator.email" name="opEmail" required /></label>
        <label class="platform-field">Password<input type="password" [(ngModel)]="operator.password" name="opPassword" required minlength="8" /></label>
        <label class="platform-field">First name<input [(ngModel)]="operator.firstName" name="opFirst" required /></label>
        <label class="platform-field">Last name<input [(ngModel)]="operator.lastName" name="opLast" required /></label>
        <button class="platform-btn secondary" type="submit">Add platform admin</button>
      </form>
      @for (admin of operators(); track admin.id) {
        <p>{{ admin.firstName }} {{ admin.lastName }} · {{ admin.email }}
          <span class="platform-pill" [class.off]="!admin.isActive">{{ admin.isActive ? 'Active' : 'Suspended' }}</span>
          <button class="platform-btn ghost" type="button" (click)="toggleOperator(admin)">{{ admin.isActive ? 'Suspend' : 'Activate' }}</button>
        </p>
      }
    </section>
  `
})
export class PlatformAdministratorsComponent implements OnInit {
  organizations = signal<any[]>([]);
  administrators = signal<any[]>([]);
  invitations = signal<any[]>([]);
  operators = signal<any[]>([]);
  loading = signal(true);
  saving = signal(false);
  error = signal('');
  search = '';
  status = '';
  inviteUrl = signal('');
  activityFor = signal('');
  activityItems = signal<any[]>([]);
  draft: any = { organizationId: '', roleName: 'OrganizationAdmin', email: '', firstName: '', lastName: '', expiresInDays: 7 };
  operator: any = { email: '', password: '', firstName: '', lastName: '' };

  constructor(private api: ApiService, private session: PlatformSessionService, private ui: PlatformUiService) {}

  ngOnInit() {
    this.api.getPlatformOrganizations(this.session.token()!, { page: 1, pageSize: 100 }).subscribe({
      next: res => this.organizations.set(res.items || [])
    });
    this.load();
    this.loadOperators();
  }

  load() {
    this.loading.set(true);
    this.api.getPlatformAdministrators(this.session.token()!, { search: this.search, status: this.status }).subscribe({
      next: res => { this.administrators.set(res.administrators || []); this.invitations.set(res.invitations || []); this.loading.set(false); },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Administrators could not be loaded.')); }
    });
  }

  loadOperators() {
    this.api.getPlatformAdmins(this.session.token()!).subscribe({ next: rows => this.operators.set(rows || []) });
  }

  invite() {
    this.saving.set(true);
    this.api.invitePlatformAdministrator(this.session.token()!, this.draft.organizationId, this.draft).subscribe({
      next: res => { this.saving.set(false); this.inviteUrl.set(res.inviteUrl); this.ui.toast('Invitation created.'); this.load(); },
      error: err => { this.saving.set(false); this.ui.toast(this.ui.errorMessage(err, 'Invitation failed.'), 'err'); }
    });
  }

  resend(invite: any) {
    this.api.resendPlatformInvitation(this.session.token()!, invite.tenantId, invite.id).subscribe({
      next: res => { this.inviteUrl.set(res.inviteUrl); this.ui.toast('Invitation resent.'); this.load(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Could not resend.'), 'err')
    });
  }

  async toggle(admin: any) {
    const ok = await this.ui.ask(admin.isActive ? 'Suspend administrator?' : 'Activate administrator?', admin.email, admin.isActive ? 'Suspend' : 'Activate', admin.isActive);
    if (!ok) return;
    const request = admin.isActive
      ? this.api.suspendPlatformAdministrator(this.session.token()!, admin.tenantId, admin.id)
      : this.api.activatePlatformAdministrator(this.session.token()!, admin.tenantId, admin.id);
    request.subscribe({
      next: () => { this.ui.toast('Administrator updated.'); this.load(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Could not update administrator.'), 'err')
    });
  }

  reset(admin: any) {
    this.api.resetPlatformAdministrator(this.session.token()!, admin.tenantId, admin.email).subscribe({
      next: res => this.ui.toast(res.note || 'Reset requested.'),
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Reset could not be created.'), 'err')
    });
  }

  activity(admin: any) {
    if (this.activityFor() === admin.id) { this.activityFor.set(''); return; }
    this.api.getPlatformAdministratorActivity(this.session.token()!, admin.tenantId, admin.id).subscribe({
      next: res => { this.activityFor.set(admin.id); this.activityItems.set(res.items || []); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Activity could not be loaded.'), 'err')
    });
  }

  createOperator() {
    this.api.createPlatformAdmin(this.session.token()!, this.operator).subscribe({
      next: () => { this.operator = { email: '', password: '', firstName: '', lastName: '' }; this.ui.toast('Platform administrator created.'); this.loadOperators(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Could not create platform administrator.'), 'err')
    });
  }

  async toggleOperator(admin: any) {
    const ok = await this.ui.ask(admin.isActive ? 'Suspend platform administrator?' : 'Activate platform administrator?', admin.email, admin.isActive ? 'Suspend' : 'Activate', admin.isActive);
    if (!ok) return;
    const request = admin.isActive ? this.api.suspendPlatformAdmin(this.session.token()!, admin.id) : this.api.activatePlatformAdmin(this.session.token()!, admin.id);
    request.subscribe({
      next: () => { this.ui.toast('Platform administrator updated.'); this.loadOperators(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Could not update platform administrator.'), 'err')
    });
  }
}
