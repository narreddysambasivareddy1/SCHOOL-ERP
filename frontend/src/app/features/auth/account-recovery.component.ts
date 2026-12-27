import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-account-recovery',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main class="recovery-page">
      <section class="recovery-card">
        <a routerLink="/login" class="back">← Back to sign in</a>
        <span class="eyebrow">ACCOUNT SECURITY</span>
        <h1>{{ title() }}</h1>
        <p>{{ description() }}</p>
        @if (mode() === 'forgot') {
          <form (ngSubmit)="forgot()">
            <label>Organization / school code<input [(ngModel)]="schoolCode" name="schoolCode" required placeholder="bright-future" /></label>
            <label>Email<input type="email" [(ngModel)]="email" name="email" required /></label>
            <button [disabled]="busy()">Request reset link</button>
          </form>
        } @else {
          <form (ngSubmit)="submit()">
            <label>Password<input type="password" [(ngModel)]="password" name="password" minlength="8" required /></label>
            <label>Confirm password<input type="password" [(ngModel)]="confirmPassword" name="confirmPassword" minlength="8" required /></label>
            <button [disabled]="busy()">{{ mode() === 'accept' ? 'Create account' : 'Reset password' }}</button>
          </form>
        }
        @if (error()) { <div class="notice error">{{ error() }}</div> }
        @if (success()) { <div class="notice success">{{ success() }}</div> }
      </section>
    </main>
  `,
  styles: [`
    :host{display:block}.recovery-page{min-height:100vh;display:grid;place-items:center;padding:24px;background:linear-gradient(145deg,#eef3ff,#f8fafc);color:#17233f}.recovery-card{width:min(440px,100%);box-sizing:border-box;border:1px solid #e1e7f0;border-radius:22px;background:#fff;padding:30px;box-shadow:0 24px 70px rgba(31,45,74,.12)}.back{display:inline-block;margin-bottom:20px;color:#5865e8;text-decoration:none;font-size:12px;font-weight:700}.eyebrow{display:block;color:#5865e8;font-size:10px;font-weight:800;letter-spacing:.14em}h1{margin:7px 0}.recovery-card p{color:#758197;font-size:13px}form{display:grid;gap:12px;margin-top:18px}label{display:grid;gap:7px;font-size:12px;font-weight:700}input{box-sizing:border-box;width:100%;border:1px solid #dfe5ef;border-radius:10px;padding:12px}button{min-height:43px;border:0;border-radius:10px;background:#5865e8;color:#fff;font-weight:800}.notice{margin-top:12px;padding:10px;border-radius:10px;font-size:12px}.error{background:#fff0f0;color:#a33}.success{background:#e9f7ef;color:#19734b}
  `]
})
export class AccountRecoveryComponent implements OnInit {
  mode = signal<'accept' | 'forgot' | 'reset'>('forgot');
  title = signal('Forgot password');
  description = signal('Request a secure, expiring password reset link.');
  busy = signal(false);
  error = signal('');
  success = signal('');
  schoolCode = '';
  email = '';
  password = '';
  confirmPassword = '';
  private token = '';

  constructor(private route: ActivatedRoute, private api: ApiService) {}

  ngOnInit() {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    const path = this.route.snapshot.routeConfig?.path || '';
    if (path.startsWith('accept-invitation')) {
      this.mode.set('accept');
      this.title.set('Accept invitation');
      this.description.set('Create your School ERP password to activate the invited account.');
    } else if (path.startsWith('reset-password')) {
      this.mode.set('reset');
      this.title.set('Reset password');
      this.description.set('Choose a new password for your account.');
    }
  }

  forgot() {
    if (!this.schoolCode.trim() || !this.email.trim()) return;
    this.busy.set(true); this.error.set('');
    this.api.forgotPassword({ email: this.email.trim(), schoolCode: this.schoolCode.trim() }).subscribe({
      next: res => { this.busy.set(false); this.success.set(res?.message || 'If that account exists, a reset link has been sent.'); },
      error: err => { this.busy.set(false); this.error.set(err?.error?.error || 'Reset request could not be completed.'); }
    });
  }

  submit() {
    if (!this.token) { this.error.set('This link is missing or invalid.'); return; }
    if (this.password.length < 8) { this.error.set('Password must contain at least 8 characters.'); return; }
    if (this.password !== this.confirmPassword) { this.error.set('Passwords do not match.'); return; }
    this.busy.set(true); this.error.set('');
    const request = this.mode() === 'accept'
      ? this.api.acceptInvitation({ token: this.token, password: this.password })
      : this.api.resetPassword({ token: this.token, newPassword: this.password });
    request.subscribe({
      next: res => { this.busy.set(false); this.success.set(res?.message || 'Account security updated successfully.'); },
      error: err => { this.busy.set(false); this.error.set(err?.error?.error || 'The link is invalid or has expired.'); }
    });
  }
}
