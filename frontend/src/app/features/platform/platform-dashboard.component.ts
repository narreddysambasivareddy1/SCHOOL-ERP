import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <header class="platform-page-head">
      <div>
        <div class="platform-kicker">LIVE PLATFORM DATA</div>
        <h1>Good day, {{ session.admin()?.firstName || 'there' }}.</h1>
        <p>Organization, campus, and subscription health from PostgreSQL.</p>
      </div>
      <a class="platform-btn" routerLink="/platform/organizations/create">Register organization</a>
    </header>
    @if (loading()) { <div class="platform-loading" aria-busy="true">Loading platform metrics…</div> }
    @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
    @if (data(); as dash) {
      <section class="platform-metrics" aria-label="Platform metrics">
        @for (metric of metrics(dash); track metric.label) {
          <article class="platform-surface platform-metric">
            <span>{{ metric.label }}</span>
            <strong>{{ metric.value }}</strong>
            <small>{{ metric.hint }}</small>
          </article>
        }
      </section>
      <div class="platform-grid-2">
        <section class="platform-surface">
          <h2>Organization growth</h2>
          <div class="platform-bars" role="img" aria-label="Organizations created in the last six months">
            @for (point of dash.growth; track point.month) {
              <div>
                <i [style.height.%]="bar(point.count, dash.growth)"></i>
                <strong>{{ point.count }}</strong>
                <small>{{ point.label }}</small>
              </div>
            }
          </div>
        </section>
        <section class="platform-surface">
          <h2>Activation</h2>
          <p><strong>{{ dash.activation.active }}</strong> active · <strong>{{ dash.activation.suspended }}</strong> suspended</p>
          <p>{{ dash.activation.activatedLast30Days }} activated and {{ dash.activation.suspendedLast30Days }} suspended in the last 30 days.</p>
          <div class="platform-quick">
            <a routerLink="/platform/organizations">Review organizations <i class="pi pi-arrow-right"></i></a>
            <a routerLink="/platform/administrators">Manage administrators <i class="pi pi-arrow-right"></i></a>
            <a routerLink="/platform/subscriptions">Subscription assignments <i class="pi pi-arrow-right"></i></a>
            <a routerLink="/platform/audit-logs">Recent audit <i class="pi pi-arrow-right"></i></a>
          </div>
        </section>
      </div>
      <div class="platform-grid-2">
        <section class="platform-surface">
          <h2>Recent organizations</h2>
          @if (!dash.recentOrganizations.length) { <div class="platform-empty">No organizations have been registered yet.</div> }
          <table class="platform-table" *ngIf="dash.recentOrganizations.length">
            <thead><tr><th>Organization</th><th>Code</th><th>Status</th></tr></thead>
            <tbody>
              @for (org of dash.recentOrganizations; track org.id) {
                <tr>
                  <td><a class="platform-link" [routerLink]="['/platform/organizations', org.id]">{{ org.name }}</a><div>{{ org.slug }}</div></td>
                  <td>{{ org.code }}</td>
                  <td><span class="platform-pill" [class.off]="!org.isActive">{{ org.isActive ? 'Active' : 'Suspended' }}</span></td>
                </tr>
              }
            </tbody>
          </table>
        </section>
        <section class="platform-surface">
          <h2>Recent activity</h2>
          @if (!dash.recentActivity.length) { <div class="platform-empty">Administrative actions will appear here.</div> }
          @for (item of dash.recentActivity; track item.id) {
            <p><strong>{{ item.action }}</strong><br><small>{{ item.actor }} · {{ item.occurredAt | date:'medium' }}</small></p>
          }
        </section>
      </div>
    }
  `
})
export class PlatformDashboardComponent implements OnInit {
  loading = signal(true);
  error = signal('');
  data = signal<any>(null);

  constructor(private api: ApiService, public session: PlatformSessionService, private ui: PlatformUiService) {}

  ngOnInit() {
    this.api.getPlatformDashboard(this.session.token()!).subscribe({
      next: data => { this.data.set(data); this.loading.set(false); },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Dashboard could not be loaded.')); }
    });
  }

  metrics(dash: any) {
    return [
      { label: 'Organizations', value: dash.totalOrganizations, hint: 'All registered tenants' },
      { label: 'Active', value: dash.activeOrganizations, hint: 'Able to sign in' },
      { label: 'Suspended', value: dash.suspendedOrganizations, hint: 'Access held' },
      { label: 'Schools', value: dash.totalSchools, hint: 'Across organizations' },
      { label: 'Campuses', value: dash.totalCampuses, hint: 'Across schools' },
      { label: 'Org admins', value: dash.totalOrganizationAdministrators, hint: 'Organization super admins' },
      { label: 'Users', value: dash.totalRegisteredUsers, hint: 'Registered accounts' },
      { label: 'New', value: dash.recentOrganizations.length, hint: 'Latest registrations shown' }
    ];
  }

  bar(count: number, growth: Array<{ count: number }>) {
    const max = Math.max(1, ...growth.map(g => g.count));
    return Math.max(8, Math.round((count / max) * 100));
  }
}
