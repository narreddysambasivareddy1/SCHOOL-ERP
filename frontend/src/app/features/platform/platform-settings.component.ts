import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <header class="platform-page-head">
      <div><div class="platform-kicker">CONTROL</div><h1>Platform settings</h1><p>Invitation lifetime and the name shown to platform operators. Database credentials are not edited here.</p></div>
    </header>
    @if (loading()) { <div class="platform-loading">Loading settings…</div> }
    @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
    @if (!loading()) {
      <form class="platform-surface" (ngSubmit)="save()">
        <div class="platform-form-grid">
          <label class="platform-field">Platform name<input [(ngModel)]="form.platformName" name="platformName" required /></label>
          <label class="platform-field">Support email<input type="email" [(ngModel)]="form.supportEmail" name="supportEmail" /></label>
          <label class="platform-field">Invitation expiry (days)<input type="number" min="1" max="30" [(ngModel)]="form.invitationExpiryDays" name="invitationExpiryDays" required /></label>
          <label class="platform-field">Password reset expiry (hours)<input type="number" min="1" max="48" [(ngModel)]="form.passwordResetExpiryHours" name="passwordResetExpiryHours" required /></label>
        </div>
        <p>Payment processing: not connected.</p>
        <button class="platform-btn" type="submit">Save settings</button>
      </form>
    }
  `
})
export class PlatformSettingsComponent implements OnInit {
  loading = signal(true);
  error = signal('');
  form: any = { platformName: '', supportEmail: '', invitationExpiryDays: 7, passwordResetExpiryHours: 2 };

  constructor(private api: ApiService, private session: PlatformSessionService, private ui: PlatformUiService) {}

  ngOnInit() {
    this.api.getPlatformSettings(this.session.token()!).subscribe({
      next: settings => { this.form = { ...settings }; this.loading.set(false); },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Settings could not be loaded.')); }
    });
  }

  save() {
    this.api.updatePlatformSettings(this.session.token()!, this.form).subscribe({
      next: settings => { this.form = { ...settings }; this.ui.toast('Settings saved.'); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Settings could not be saved.'), 'err')
    });
  }
}
