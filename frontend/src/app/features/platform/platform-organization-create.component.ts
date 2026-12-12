import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-organization-create',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <header class="platform-page-head">
      <div><div class="platform-kicker">ONBOARDING</div><h1>Register an organization</h1><p>Creates the organization, first school, main campus, and the first administrator invitation in one transaction.</p></div>
      <a class="platform-btn ghost" routerLink="/platform/organizations">Back</a>
    </header>
    <form class="platform-surface" (ngSubmit)="create()">
      <div class="platform-form-grid">
        <label class="platform-field">Organization name<input [(ngModel)]="draft.organizationName" name="organizationName" required /></label>
        <label class="platform-field">Slug <small>optional</small><input [(ngModel)]="draft.slug" name="slug" placeholder="Generated from the name" /></label>
        <label class="platform-field">Organization code <small>optional</small><input [(ngModel)]="draft.organizationCode" name="organizationCode" placeholder="Generated if left blank" /></label>
        <label class="platform-field">Initial school<input [(ngModel)]="draft.schoolName" name="schoolName" required /></label>
        <label class="platform-field">Time zone<input [(ngModel)]="draft.timeZone" name="timeZone" /></label>
        <label class="platform-field">Locale<input [(ngModel)]="draft.locale" name="locale" /></label>
        <label class="platform-field">Currency<input [(ngModel)]="draft.currency" name="currency" /></label>
        <label class="platform-field">Admin email<input type="email" [(ngModel)]="draft.adminEmail" name="adminEmail" required /></label>
        <label class="platform-field">Admin first name<input [(ngModel)]="draft.adminFirstName" name="adminFirstName" required /></label>
        <label class="platform-field">Admin last name<input [(ngModel)]="draft.adminLastName" name="adminLastName" required /></label>
      </div>
      @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
      @if (result()) {
        <div class="platform-note">
          <strong>{{ result().name }}</strong> · {{ result().code }}<br>
          Invitation for {{ result().adminEmail }} expires {{ result().expiresAt | date:'medium' }}.
          Email {{ result().emailSent ? 'was sent' : 'is not configured' }}.
          <div>Invitation link: {{ result().inviteUrl }}</div>
        </div>
      }
      <button class="platform-btn" [disabled]="loading()">{{ loading() ? 'Creating…' : 'Create and invite' }}</button>
    </form>
  `
})
export class PlatformOrganizationCreateComponent {
  loading = signal(false);
  error = signal('');
  result = signal<any>(null);
  draft: any = {
    organizationName: '', slug: '', organizationCode: '', schoolName: '',
    timeZone: 'Asia/Kolkata', locale: 'en-IN', currency: 'INR',
    adminEmail: '', adminFirstName: '', adminLastName: ''
  };

  constructor(private api: ApiService, private session: PlatformSessionService, private ui: PlatformUiService, private router: Router) {}

  create() {
    this.loading.set(true);
    this.error.set('');
    this.api.createPlatformOrganization(this.session.token()!, this.draft).subscribe({
      next: res => {
        this.loading.set(false);
        this.result.set(res);
        this.ui.toast('Organization created and invitation issued.');
        this.router.navigate(['/platform/organizations', res.id], { state: { inviteUrl: res.inviteUrl } });
      },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Organization could not be created.')); }
    });
  }
}
