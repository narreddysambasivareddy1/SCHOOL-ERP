import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';

@Component({
  selector: 'app-announcements',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page-header">
      <div class="eyebrow">COMMUNICATIONS</div>
      <h1>Announcements</h1>
      <p class="text-muted">School circulars published to parents, students and staff.</p>
    </div>
    @if (error()) {
      <div class="alert" role="alert">{{ error() }} <button type="button" (click)="ngOnInit()">Try again</button></div>
    }
    @if (loading()) {
      <p class="text-muted" aria-busy="true">Loading announcements…</p>
    } @else {
    @for (a of items(); track a.id) {
      <article class="card">
        <h3>{{ a.title }}</h3>
        <p>{{ a.body }}</p>
        <small>{{ a.audience }} · {{ a.channels }} · {{ a.publishedAt | date:'medium' }}</small>
      </article>
    } @empty {
      @if (!error()) { <div class="empty">No announcements yet this term.</div> }
    }
    }
    @if (canCompose) {
      <p><a routerLink="/communications">Compose a message</a></p>
    }
  `,
  styles: [`
    .empty { padding: 32px; text-align: center; color: var(--muted); background: var(--surface); border: 1px dashed var(--line); border-radius: 12px; }
    a { font-size: 13px; color: var(--primary); }
    .card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 14px; margin-bottom: 10px; }
    h3 { margin: 0 0 6px; font-size: 16px; }
    small { color: var(--muted); }
  `]
})
export class AnnouncementsComponent implements OnInit {
  items = signal<any[]>([]);
  canCompose = false;
  loading = signal(true);
  error = signal<string | null>(null);
  constructor(public auth: AuthService, private api: ApiService, private ctx: SchoolContextService) {}
  ngOnInit() {
    this.canCompose = ['SchoolAdmin', 'OrganizationAdmin', 'PlatformSuperAdmin', 'Teacher'].some(r => this.auth.hasRole(r));
    if (!this.ctx.schoolId) { this.loading.set(false); return; }
    this.loading.set(true);
    this.error.set(null);
    this.api.getAnnouncements(this.ctx.schoolId).subscribe({
      next: rows => { this.items.set(rows); this.loading.set(false); },
      error: () => { this.error.set('Could not load announcements.'); this.loading.set(false); }
    });
  }
}
