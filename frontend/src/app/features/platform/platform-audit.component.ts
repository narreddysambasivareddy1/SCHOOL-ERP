import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-audit',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <header class="platform-page-head">
      <div><div class="platform-kicker">SECURITY</div><h1>Audit logs</h1><p>Platform administration events. School operational records are not listed here.</p></div>
    </header>
    <div class="platform-toolbar">
      <input [(ngModel)]="search" name="search" placeholder="Search actor or action" (keyup.enter)="load(1)" aria-label="Search audit logs" />
      <button class="platform-btn secondary" type="button" (click)="load(1)">Search</button>
    </div>
    @if (loading()) { <div class="platform-loading">Loading audit logs…</div> }
    @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
    @if (!loading() && !items().length) { <div class="platform-surface platform-empty">No platform audit events yet.</div> }
    @if (items().length) {
      <div class="platform-surface">
        <table class="platform-table">
          <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th></tr></thead>
          <tbody>
            @for (item of items(); track item.id) {
              <tr>
                <td>{{ item.occurredAt | date:'medium' }}</td>
                <td>{{ item.actor }}</td>
                <td>{{ item.action }}<div>{{ item.details }}</div></td>
                <td>{{ item.entityType }}</td>
              </tr>
            }
          </tbody>
        </table>
        <div class="platform-pager">
          <span>{{ total() }} events</span>
          <div class="platform-actions">
            <button class="platform-btn ghost" [disabled]="page()<=1" (click)="load(page()-1)">Previous</button>
            <button class="platform-btn ghost" [disabled]="page()*50>=total()" (click)="load(page()+1)">Next</button>
          </div>
        </div>
      </div>
    }
  `
})
export class PlatformAuditComponent implements OnInit {
  items = signal<any[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(true);
  error = signal('');
  search = '';

  constructor(private api: ApiService, private session: PlatformSessionService, private ui: PlatformUiService) {}
  ngOnInit() { this.load(1); }

  load(page: number) {
    this.loading.set(true);
    this.api.getPlatformAudit(this.session.token()!, { page, pageSize: 50, search: this.search }).subscribe({
      next: res => { this.items.set(res.items || []); this.total.set(res.total || 0); this.page.set(res.page || page); this.loading.set(false); },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Audit logs could not be loaded.')); }
    });
  }
}
