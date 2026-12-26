import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';

@Component({
  selector: 'app-admissions',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">ADMISSIONS</div>
        <h1>Admissions office</h1>
        <p>Walk-in registration, document review, fee collection and seat confirmation. Every figure is read from this school's records.</p>
      </div>
      <a routerLink="/registrations" [queryParams]="{ section: 'register' }" class="cta"><i class="pi pi-plus" aria-hidden="true"></i> New walk-in registration</a>
    </div>

    @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }

    @if (loading()) {
      <div class="tiles">@for (n of [1,2,3,4,5,6]; track n) { <div class="skeleton"></div> }</div>
    } @else {
      <div class="tiles">
        @for (t of tiles(); track t.label) {
          <a class="tile" [style.--c]="t.color" [routerLink]="t.link" [queryParams]="t.section ? { section: t.section } : {}">
            <i [class]="t.icon" aria-hidden="true"></i>
            <span class="t-label">{{ t.label }}</span>
            <strong>{{ t.value }}</strong>
          </a>
        }
      </div>
    }

    <div class="shortcuts" aria-label="Quick actions">
      <a routerLink="/enquiries"><i class="pi pi-inbox" aria-hidden="true"></i><span><strong>Enquiry desk</strong><small>Follow up website leads</small></span></a>
      <a routerLink="/registrations" [queryParams]="{ section: 'documents', link: '/registrations' }"><i class="pi pi-file" aria-hidden="true"></i><span><strong>Verify documents</strong><small>{{ summary().pendingDocuments ?? 0 }} waiting</small></span></a>
      <a routerLink="/registrations" [queryParams]="{ section: 'fees', link: '/registrations' }"><i class="pi pi-wallet" aria-hidden="true"></i><span><strong>Collect admission fee</strong><small>{{ summary().feePending ?? 0 }} pending</small></span></a>
      <a routerLink="/registrations" [queryParams]="{ section: 'confirm', link: '/registrations' }"><i class="pi pi-check-circle" aria-hidden="true"></i><span><strong>Confirm seats</strong><small>{{ summary().confirmed ?? 0 }} confirmed</small></span></a>
      <a routerLink="/students"><i class="pi pi-users" aria-hidden="true"></i><span><strong>Student records</strong><small>Profiles and guardians</small></span></a>
    </div>

    <div class="panel">
      <div class="p-head">
        <h2>Recent student records</h2>
        <a routerLink="/students" class="more">View all</a>
      </div>
      @if (!students().length && !loading()) {
        <div class="empty"><i class="pi pi-users" aria-hidden="true"></i><strong>No student records yet</strong><p>Records appear here once students are admitted for the selected year.</p></div>
      } @else {
        <div class="people">
          @for (s of students(); track s.id) {
            <a class="person" routerLink="/students">
              <span class="avatar">{{ (s.firstName || '?')[0] }}{{ (s.lastName || '')[0] }}</span>
              <span class="who"><strong>{{ s.firstName }} {{ s.lastName }}</strong><small>{{ s.studentCode }} · {{ s.className }} {{ s.sectionName }}</small></span>
              <span class="pill" [class.on]="s.status === 'Active'">{{ s.status }}</span>
            </a>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .cta { display: inline-flex; align-items: center; gap: 8px; background: var(--page-accent, var(--primary)); color: #fff !important; text-decoration: none; border-radius: 12px; padding: 11px 16px; font-weight: 700; }
    .tiles { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; text-decoration: none; color: var(--ink) !important;
      background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); transition: transform .12s; }
    .tile:hover { transform: translateY(-2px); }
    .tile i { grid-row: span 2; width: 38px; height: 38px; display: grid; place-items: center; border-radius: 12px; font-size: 18px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .t-label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .skeleton { height: 76px; border-radius: 14px; background: linear-gradient(90deg, var(--line), var(--surface), var(--line)); background-size: 200% 100%; animation: shine 1.2s linear infinite; }
    @keyframes shine { to { background-position: -100% 0; } }
    .shortcuts { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .shortcuts a { display: flex; gap: 12px; align-items: center; text-decoration: none; color: var(--ink) !important; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; box-shadow: var(--shadow-sm); }
    .shortcuts a:hover { border-color: var(--page-accent, var(--primary)); }
    .shortcuts i { font-size: 18px; color: var(--page-accent, var(--primary)); }
    .shortcuts span { display: grid; }
    .shortcuts small { color: var(--muted); font-size: 12px; }
    .panel { background: var(--surface); padding: 16px; }
    .p-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .p-head h2 { margin: 0; font-size: 15px; }
    .more { font-size: 13px; font-weight: 700; text-decoration: none; }
    .people { display: grid; gap: 8px; }
    .person { display: grid; grid-template-columns: 42px minmax(0, 1fr) auto; gap: 12px; align-items: center; text-decoration: none; color: var(--ink) !important; border: 1px solid var(--line); border-left: 5px solid #10b981; border-radius: 12px; padding: 10px 12px; }
    .person:hover { background: var(--primary-soft); }
    .avatar { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; font-weight: 800; font-size: 12px; color: #fff; background: var(--page-accent, var(--primary)); }
    .who { display: grid; min-width: 0; } .who small { color: var(--muted); font-size: 12px; }
    .pill { padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: #fef3c7; color: #b45309; }
    .pill.on { background: #d1fae5; color: #047857; }
    .empty { display: grid; justify-items: center; gap: 6px; padding: 28px; text-align: center; color: var(--muted); }
    .empty i { font-size: 24px; } .empty strong { color: var(--ink); } .empty p { margin: 0; }
    .alert { background: var(--danger-soft); color: var(--danger); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; }
    @media (max-width: 1100px) { .tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); } .shortcuts { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 600px) { .tiles { grid-template-columns: 1fr 1fr; } .shortcuts { grid-template-columns: 1fr; } }
  `]
})
export class AdmissionsComponent implements OnInit {
  students = signal<any[]>([]);
  summary = signal<any>({});
  enquiries = signal<number | string>('—');
  tiles = computed(() => {
    const d = this.summary();
    return [
      { label: 'Total registrations', value: d.total ?? 0, icon: 'pi pi-users', color: '#0e7490', section: 'list', link: '/registrations' },
      { label: 'New today', value: d.newToday ?? 0, icon: 'pi pi-calendar', color: '#3b82f6', section: 'list', link: '/registrations' },
      { label: 'Pending documents', value: d.pendingDocuments ?? 0, icon: 'pi pi-file', color: '#f59e0b', section: 'documents', link: '/registrations' },
      { label: 'Fee pending', value: d.feePending ?? 0, icon: 'pi pi-wallet', color: '#ef4444', section: 'fees', link: '/registrations' },
      { label: 'Confirmed admissions', value: d.confirmed ?? 0, icon: 'pi pi-check-circle', color: '#10b981', section: 'confirm', link: '/registrations' },
      { label: 'Open enquiries', value: this.enquiries(), icon: 'pi pi-inbox', color: '#8b5cf6', section: '', link: '/enquiries' }
    ];
  });
  loading = signal(true);
  error = signal<string | null>(null);

  constructor(private api: ApiService, public ctx: SchoolContextService) {}

  ngOnInit() {
    if (!this.ctx.schoolId) { this.loading.set(false); return; }
    this.api.getRegistrationSummary(this.ctx.schoolId, this.ctx.academicYearId || undefined).subscribe({
      next: data => this.summary.set(data ?? {}),
      error: () => this.error.set('Could not load the admissions summary.')
    });
    this.api.getEnquiries(this.ctx.schoolId).subscribe({
      next: rows => this.enquiries.set((rows ?? []).filter((e: any) => e.status !== 'Converted' && e.status !== 'Rejected').length)
    });
    if (!this.ctx.academicYearId) { this.loading.set(false); return; }
    this.api.getStudents(this.ctx.schoolId, this.ctx.academicYearId, 1, 8).subscribe({
      next: data => { this.students.set(data.items ?? []); this.loading.set(false); },
      error: () => { this.error.set('Could not load student records.'); this.loading.set(false); }
    });
  }
}
