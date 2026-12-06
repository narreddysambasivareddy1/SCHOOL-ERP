import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-platform-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="platform-page">
      <header><div><span>SOFTWARE PROVIDER</span><h1>Platform Administration</h1></div></header>
      @if (!token()) {
        <section class="card login-card">
          <h2>Platform sign in</h2>
          <form (ngSubmit)="login()">
            <label>Email<input type="email" [(ngModel)]="email" name="email" required /></label>
            <label>Password<input type="password" [(ngModel)]="password" name="password" required /></label>
            <button [disabled]="loading()">Sign in</button>
          </form>
        </section>
      } @else {
        <section class="card">
          <div class="card-head"><h2>Organizations</h2><button (click)="showCreate.set(!showCreate())">New organization</button></div>
          @if (showCreate()) {
            <form class="create-grid" (ngSubmit)="create()">
              <input [(ngModel)]="draft.organizationName" name="organizationName" placeholder="Organization name" required />
              <input [(ngModel)]="draft.slug" name="slug" placeholder="slug" required />
              <input [(ngModel)]="draft.schoolName" name="schoolName" placeholder="Initial school name" required />
              <input [(ngModel)]="draft.adminEmail" name="adminEmail" type="email" placeholder="Super admin email" required />
              <input [(ngModel)]="draft.adminFirstName" name="adminFirstName" placeholder="First name" />
              <input [(ngModel)]="draft.adminLastName" name="adminLastName" placeholder="Last name" />
              <button [disabled]="loading()">Create & invite</button>
            </form>
          }
          @if (message()) { <div class="notice">{{ message() }}</div> }
          <div class="org-list">
            @for (org of organizations(); track org.id) {
              <article>
                <div><strong>{{ org.name }}</strong><small>{{ org.slug }} · {{ org.schoolCount }} schools · {{ org.userCount }} users</small></div>
                <span [class.off]="!org.isActive">{{ org.isActive ? 'Active' : 'Suspended' }}</span>
                <button (click)="toggle(org)">{{ org.isActive ? 'Suspend' : 'Activate' }}</button>
              </article>
            } @empty { <p>No organizations yet.</p> }
          </div>
        </section>
      }
      @if (error()) { <div class="notice error">{{ error() }}</div> }
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:#f4f7fb;color:#17233f}.platform-page{max-width:1100px;margin:auto;padding:36px 20px}.platform-page header{margin-bottom:20px}.platform-page header span{font-size:10px;font-weight:800;letter-spacing:.16em;color:#5b67e8}.card{border:1px solid #e5eaf3;border-radius:18px;background:#fff;padding:22px;box-shadow:0 18px 50px rgba(31,45,74,.08)}h1,h2{margin:6px 0}form label{display:grid;gap:7px;margin:12px 0;font-size:12px;font-weight:700}input{box-sizing:border-box;width:100%;border:1px solid #dfe5ef;border-radius:10px;padding:11px 12px}button{border:0;border-radius:10px;padding:10px 14px;background:#5865e8;color:#fff;font-weight:750;cursor:pointer}.login-card{max-width:420px}.card-head{display:flex;justify-content:space-between;align-items:center}.create-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:14px 0}.org-list{display:grid;gap:8px;margin-top:14px}.org-list article{display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:12px;border:1px solid #edf0f5;border-radius:12px;padding:13px}.org-list article div{display:grid}.org-list small{color:#77849a;margin-top:3px}.org-list span{padding:5px 8px;border-radius:20px;background:#e7f7ef;color:#19734b;font-size:11px}.org-list span.off{background:#fff0f0;color:#a33}.notice{margin:10px 0;padding:10px;border-radius:10px;background:#eef0ff;color:#4d57a8}.error{background:#fff0f0;color:#a33}@media(max-width:700px){.create-grid{grid-template-columns:1fr}.org-list article{grid-template-columns:1fr auto}.org-list article button{grid-column:1/-1}}
  `]
})
export class PlatformAdminComponent {
  token = signal(sessionStorage.getItem('platform_token'));
  organizations = signal<any[]>([]);
  loading = signal(false);
  error = signal('');
  message = signal('');
  showCreate = signal(false);
  email = '';
  password = '';
  draft: any = { organizationName: '', slug: '', schoolName: '', adminEmail: '', adminFirstName: '', adminLastName: '', timeZone: 'Asia/Kolkata', locale: 'en-IN', currency: 'INR' };

  constructor(private api: ApiService) {
    if (this.token()) this.load();
  }

  login() {
    this.loading.set(true); this.error.set('');
    this.api.platformLogin({ email: this.email, password: this.password }).subscribe({
      next: res => { sessionStorage.setItem('platform_token', res.accessToken); this.token.set(res.accessToken); this.loading.set(false); this.load(); },
      error: err => { this.loading.set(false); this.error.set(err?.error?.error || 'Platform sign-in failed.'); }
    });
  }
  load() {
    this.api.getPlatformOrganizations(this.token()!).subscribe({
      next: rows => this.organizations.set(rows ?? []),
      error: err => this.error.set(err?.error?.error || 'Could not load organizations.')
    });
  }
  create() {
    this.loading.set(true); this.error.set('');
    this.api.createPlatformOrganization(this.token()!, this.draft).subscribe({
      next: res => { this.loading.set(false); this.showCreate.set(false); this.message.set(`Organization created. Secure invitation URL: ${res.inviteUrl}`); this.load(); },
      error: err => { this.loading.set(false); this.error.set(err?.error?.error || 'Organization could not be created.'); }
    });
  }
  toggle(org: any) {
    const request = org.isActive ? this.api.suspendPlatformOrganization(this.token()!, org.id) : this.api.activatePlatformOrganization(this.token()!, org.id);
    request.subscribe({ next: () => this.load(), error: err => this.error.set(err?.error?.error || 'Status could not be changed.') });
  }
}
