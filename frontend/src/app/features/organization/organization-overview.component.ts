import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/auth/auth.service';
import { SchoolContextService } from '../../core/services/school-context.service';

@Component({
  selector: 'app-organization-overview',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">PRINCIPAL</div>
        <h1>All branches</h1>
        <p class="text-muted">Every school in your organization side by side. Open a branch to work inside it.</p>
      </div>
      <button type="button" class="ghost" (click)="load()" [disabled]="loading()"><i class="pi pi-refresh" aria-hidden="true"></i> Refresh</button>
    </div>

    @if (error()) {
      <div class="alert" role="alert">{{ error() }} <button type="button" class="ghost" (click)="load()">Try again</button></div>
    }

    @if (loading() && !data()) {
      <div class="skeleton" aria-busy="true"><span></span><span></span><span></span></div>
    } @else if (data()) {
      <div class="tiles">
        <div class="tile" style="--c:#6d28d9"><i class="pi pi-building" aria-hidden="true"></i><span>Branches</span><strong>{{ data().totals.schools }}</strong></div>
        <div class="tile" style="--c:#0369a1"><i class="pi pi-users" aria-hidden="true"></i><span>Active students</span><strong>{{ data().totals.students }}</strong></div>
        <div class="tile" style="--c:#047857"><i class="pi pi-id-card" aria-hidden="true"></i><span>Staff</span><strong>{{ data().totals.staff }}</strong></div>
        <div class="tile" style="--c:#c2410c"><i class="pi pi-wallet" aria-hidden="true"></i><span>Fees this month</span><strong>{{ money(data().totals.feesCollectedThisMonth) }}</strong></div>
        <div class="tile" style="--c:#be185d"><i class="pi pi-inbox" aria-hidden="true"></i><span>Open enquiries</span><strong>{{ data().totals.openEnquiries }}</strong></div>
      </div>

      <div class="branches">
        @for (b of data().schools; track b.id) {
          <article class="branch" [class.current]="b.id === ctx.schoolId" [style.--bc]="b.primaryColor || '#0369a1'">
            <header>
              <div class="mark">{{ b.name[0] }}</div>
              <div class="title">
                <strong>{{ b.name }}</strong>
                <small>{{ b.campuses }} {{ b.campuses === 1 ? 'campus' : 'campuses' }}</small>
              </div>
              @if (b.id === ctx.schoolId) { <span class="pill">You are here</span> }
            </header>
            <dl>
              <div><dt>Students</dt><dd>{{ b.students }}</dd></div>
              <div><dt>Staff</dt><dd>{{ b.staff }}</dd></div>
              <div><dt>Open enquiries</dt><dd>{{ b.openEnquiries }}</dd></div>
              <div><dt>Fees this month</dt><dd>{{ money(b.feesCollectedThisMonth) }}</dd></div>
            </dl>
            <div class="att">
              <div class="att-head">
                <span>Attendance today</span>
                <strong>{{ b.attendancePercent === null ? 'Not marked yet' : b.attendancePercent + '%' }}</strong>
              </div>
              <div class="bar"><i [style.width.%]="b.attendancePercent || 0"></i></div>
              @if (b.attendancePercent !== null) { <small>{{ b.attendancePresent }} of {{ b.attendanceMarked }} marked present or late</small> }
            </div>
            <footer>
              @if (b.id === ctx.schoolId) {
                <button type="button" class="ghost" (click)="go('/dashboard')">Open dashboard</button>
              } @else {
                <button type="button" class="btn-primary" (click)="open(b)" [disabled]="switching() === b.id">
                  {{ switching() === b.id ? 'Opening…' : 'Open this branch' }}
                </button>
              }
            </footer>
          </article>
        } @empty {
          <div class="empty"><i class="pi pi-building" aria-hidden="true"></i><strong>No branches yet</strong><p>Add a school under Organization & campuses.</p></div>
        }
      </div>
    }
  `,
  styles: [`
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
    .page-header p { margin: 4px 0 0; }
    .ghost { display: inline-flex; gap: 6px; align-items: center; height: 38px; padding: 0 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .ghost:disabled { opacity: .55; cursor: not-allowed; }
    .tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin: 14px 0; }
    .tile { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 19px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .tile span { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 22px; line-height: 1.1; }
    .branches { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 14px; }
    .branch { --bc: #0369a1; display: grid; gap: 14px; background: var(--surface); border: 1px solid var(--line); border-top: 5px solid var(--bc); border-radius: 14px; padding: 16px; box-shadow: var(--shadow-sm); }
    .branch.current { outline: 2px solid var(--bc); }
    .branch header { display: flex; align-items: center; gap: 12px; }
    .mark { width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center; color: #fff; font-weight: 800; background: var(--bc); flex: none; }
    .title { display: grid; min-width: 0; flex: 1; } .title strong { overflow-wrap: anywhere; } .title small { color: var(--muted); }
    .pill { padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: var(--primary-soft); color: var(--primary); white-space: nowrap; }
    dl { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 0; }
    dl div { padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; }
    dt { font-size: 11px; font-weight: 700; color: var(--muted); }
    dd { margin: 2px 0 0; font-size: 18px; font-weight: 800; }
    .att { display: grid; gap: 6px; }
    .att-head { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); font-weight: 700; }
    .att-head strong { color: var(--ink); }
    .bar { height: 8px; border-radius: 999px; background: var(--line); overflow: hidden; }
    .bar i { display: block; height: 100%; background: var(--bc); border-radius: 999px; }
    .att small { color: var(--muted); }
    footer { display: flex; justify-content: flex-end; }
    .alert { display: flex; gap: 12px; align-items: center; background: var(--warn-soft); color: var(--warn); padding: 10px 14px; border-radius: 10px; margin: 12px 0; font-size: 13px; }
    .empty { display: grid; gap: 6px; padding: 20px; border: 1px dashed var(--line); border-radius: 14px; background: var(--surface); }
    .empty i { color: var(--primary); font-size: 20px; } .empty p { margin: 0; color: var(--muted); }
    .skeleton { display: grid; gap: 10px; margin-top: 14px; } .skeleton span { height: 90px; border-radius: 14px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.2s ease infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (max-width: 1100px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `]
})
export class OrganizationOverviewComponent implements OnInit {
  data = signal<any>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  switching = signal<string | null>(null);

  constructor(private api: ApiService, private auth: AuthService, public ctx: SchoolContextService, private router: Router) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.api.getOrganizationOverview().subscribe({
      next: d => { this.data.set(d); this.loading.set(false); },
      error: () => { this.error.set('Could not load the branch overview.'); this.loading.set(false); }
    });
  }

  money(value: number) {
    return new Intl.NumberFormat(this.ctx.locale, { style: 'currency', currency: this.ctx.currency, maximumFractionDigits: 0 }).format(value || 0);
  }

  go(path: string) { this.router.navigateByUrl(path); }

  open(branch: any) {
    this.switching.set(branch.id);
    this.auth.switchSchool(branch.id).subscribe({
      next: () => window.location.assign('/dashboard'),
      error: () => { this.switching.set(null); this.error.set('Could not open that branch.'); }
    });
  }
}
