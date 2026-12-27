import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';

@Component({
  selector: 'app-platform-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="platform-login">
      <section class="platform-login-hero">
        <div>
          <span>EDUCAMPUS PLATFORM</span>
          <h1>Run every organization from one control plane.</h1>
          <p>Register schools, invite organization administrators, and govern subscriptions without entering a school’s daily operations.</p>
        </div>
        <small>Separate from the school workspace. Platform access never opens student or fee records.</small>
      </section>
      <section class="platform-login-panel">
        <form class="platform-card platform-login-card" (ngSubmit)="login()">
          <div class="platform-kicker">SOFTWARE PROVIDER</div>
          <h2>Platform sign in</h2>
          <p>Use your platform administrator account.</p>
          <label class="platform-field">Email<input type="email" name="email" [(ngModel)]="email" required autocomplete="username" /></label>
          <label class="platform-field">Password<input type="password" name="password" [(ngModel)]="password" required autocomplete="current-password" /></label>
          @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
          <button class="platform-btn" type="submit" [disabled]="loading()">{{ loading() ? 'Signing in…' : 'Sign in' }}</button>
        </form>
      </section>
    </main>
  `
})
export class PlatformLoginComponent {
  email = '';
  password = '';
  loading = signal(false);
  error = signal('');

  constructor(private api: ApiService, private session: PlatformSessionService, private router: Router) {}

  login() {
    this.loading.set(true);
    this.error.set('');
    this.api.platformLogin({ email: this.email, password: this.password }).subscribe({
      next: res => {
        this.session.establish(res);
        this.loading.set(false);
        this.router.navigateByUrl('/platform/dashboard');
      },
      error: err => {
        this.loading.set(false);
        this.error.set(err?.error?.error || 'Platform sign-in failed.');
      }
    });
  }
}
