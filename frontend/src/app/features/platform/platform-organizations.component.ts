import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-organizations',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <header class="platform-page-head">
      <div><div class="platform-kicker">TENANTS</div><h1>Organizations</h1><p>Search, suspend, and open any organization.</p></div>
      <a class="platform-btn" routerLink="/platform/organizations/create">New organization</a>
    </header>
    <div class="platform-toolbar">
      <input [(ngModel)]="search" name="search" placeholder="Search name, slug, or code" (keyup.enter)="load(1)" aria-label="Search organizations" />
      <select [(ngModel)]="status" name="status" (change)="load(1)" aria-label="Filter by status">
        <option value="">All statuses</option>
        <option value="active">Active</option>
        <option value="suspended">Suspended</option>
      </select>
      <button class="platform-btn secondary" type="button" (click)="load(1)">Search</button>
    </div>
    @if (loading()) { <div class="platform-loading">Loading organizations…</div> }
    @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
    @if (!loading() && !items().length) { <div class="platform-surface platform-empty">No organizations match this view.</div> }
    @if (items().length) {
      <div class="platform-surface">
        <table class="platform-table">
          <thead><tr><th>Organization</th><th>Schools</th><th>Campuses</th><th>Users</th><th>Plan</th><th></th></tr></thead>
          <tbody>
            @for (org of items(); track org.id) {
              <tr>
                <td><a class="platform-link" [routerLink]="['/platform/organizations', org.id]">{{ org.name }}</a><div>{{ org.code }} · {{ org.slug }}</div></td>
                <td>{{ org.schoolCount }}</td>
                <td>{{ org.campusCount }}</td>
                <td>{{ org.userCount }}</td>
                <td><span class="platform-pill" [class.off]="!org.isActive">{{ org.isActive ? 'Active' : 'Suspended' }}</span><div>{{ org.subscriptionStatus || 'No plan' }}</div></td>
                <td><button class="platform-btn ghost" type="button" (click)="toggle(org)">{{ org.isActive ? 'Suspend' : 'Reactivate' }}</button></td>
              </tr>
            }
          </tbody>
        </table>
        <div class="platform-pager">
          <span>{{ total() }} organizations</span>
          <div class="platform-actions">
            <button class="platform-btn ghost" type="button" [disabled]="page() <= 1" (click)="load(page() - 1)">Previous</button>
            <button class="platform-btn ghost" type="button" [disabled]="page() * 20 >= total()" (click)="load(page() + 1)">Next</button>
          </div>
        </div>
      </div>
    }
  `
})
export class PlatformOrganizationsComponent implements OnInit {
  items = signal<any[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(true);
  error = signal('');
  search = '';
  status = '';

  constructor(private api: ApiService, private session: PlatformSessionService, private ui: PlatformUiService) {}

  ngOnInit() { this.load(1); }

  load(page: number) {
    this.loading.set(true);
    this.error.set('');
    this.api.getPlatformOrganizations(this.session.token()!, { search: this.search, status: this.status, page, pageSize: 20 }).subscribe({
      next: res => { this.items.set(res.items || []); this.total.set(res.total || 0); this.page.set(res.page || page); this.loading.set(false); },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Organizations could not be loaded.')); }
    });
  }

  async toggle(org: any) {
    const suspending = org.isActive;
    const ok = await this.ui.ask(
      suspending ? 'Suspend organization?' : 'Reactivate organization?',
      suspending ? `${org.name} will be unable to sign in until reactivated.` : `${org.name} will be able to sign in again.`,
      suspending ? 'Suspend' : 'Reactivate',
      suspending);
    if (!ok) return;
    const request = suspending
      ? this.api.suspendPlatformOrganization(this.session.token()!, org.id)
      : this.api.activatePlatformOrganization(this.session.token()!, org.id);
    request.subscribe({
      next: () => { this.ui.toast(suspending ? 'Organization suspended.' : 'Organization reactivated.'); this.load(this.page()); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Status could not be changed.'), 'err')
    });
  }
}
