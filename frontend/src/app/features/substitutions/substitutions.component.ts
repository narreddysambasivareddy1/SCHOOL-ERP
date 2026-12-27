import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';

@Component({
  selector: 'app-substitutions',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div class="eyebrow">ACADEMIC OPERATIONS</div>
      <h1>Substitutions</h1>
      <p class="text-muted">Approved leave flags those periods as unassigned. Assign a teacher who is free in the same slot.</p>
    </div>
    @if (notice()) { <div class="ok" role="status">{{ notice() }}</div> }
    @if (error()) { <div class="alert" role="alert">{{ error() }} <button type="button" class="ghost" (click)="load()">Try again</button></div> }

    <div class="tiles">
      <div class="tile t-all"><i class="pi pi-calendar" aria-hidden="true"></i><span>Impacted periods</span><strong>{{ rows().length }}</strong></div>
      <div class="tile t-open"><i class="pi pi-exclamation-circle" aria-hidden="true"></i><span>Need a substitute</span><strong>{{ openCount() }}</strong></div>
      <div class="tile t-done"><i class="pi pi-check-circle" aria-hidden="true"></i><span>Covered</span><strong>{{ rows().length - openCount() }}</strong></div>
    </div>

    <div class="bar">
      <label>Date <input type="date" [(ngModel)]="date" (ngModelChange)="load()" /></label>
      <button type="button" class="ghost" (click)="load()" [disabled]="loading()"><i class="pi pi-refresh" aria-hidden="true"></i> Refresh</button>
    </div>

    @if (loading()) {
      <div class="skeleton" aria-busy="true"><span></span><span></span></div>
    } @else {
      <div class="list">
        @for (n of rows(); track n.id) {
          <article class="item" [class.open]="n.status === 'Open'">
            <div class="info">
              <strong>{{ n.period }} · {{ n.className }} {{ n.sectionName }}</strong>
              <small>{{ n.subject }} · Absent: {{ n.original }}</small>
            </div>
            <span class="pill" [class.open]="n.status === 'Open'">{{ n.status === 'Open' ? 'Needs substitute' : 'Covered' }}</span>
            @if (n.status === 'Open') {
              <div class="assign">
                <select aria-label="Available substitute teacher" [(ngModel)]="pick[n.id]">
                  <option value="">{{ (free()[n.periodId] || []).length ? 'Choose a free teacher' : 'No free teacher found' }}</option>
                  @for (teacher of free()[n.periodId] || []; track teacher.id) { <option [value]="teacher.id">{{ teacher.name }}</option> }
                </select>
                <button type="button" class="btn-primary" (click)="assign(n)" [disabled]="!pick[n.id]">Assign</button>
                <button type="button" class="ghost" (click)="loadFree(n)">Refresh list</button>
              </div>
            } @else {
              <div class="assign"><span class="cover"><i class="pi pi-user-plus" aria-hidden="true"></i> Covered by {{ n.substitute }}</span></div>
            }
          </article>
        } @empty {
          @if (!error()) {
            <div class="empty"><i class="pi pi-check-circle" aria-hidden="true"></i><strong>No impacted periods on this date</strong><p>Periods appear here when a teacher's leave is approved.</p></div>
          }
        }
      </div>
    }
  `,
  styles: [`
    .tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { --c: #047857; display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 19px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .tile span { font-size: 12px; font-weight: 700; color: var(--muted); } .tile strong { font-size: 26px; line-height: 1; }
    .t-all { --c: #0369a1; } .t-open { --c: #f59e0b; } .t-done { --c: #10b981; }
    .bar { display: flex; gap: 12px; align-items: flex-end; margin-bottom: 14px; padding: 10px 12px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
    .bar label { display: grid; gap: 5px; font-size: 12px; font-weight: 700; color: var(--muted); }
    input, select { font: inherit; font-size: 14px; height: 40px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); box-sizing: border-box; }
    .ghost { display: inline-flex; gap: 6px; align-items: center; height: 38px; padding: 0 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .btn-primary { height: 38px; }
    .list { display: grid; gap: 10px; }
    .item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 14px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid #10b981; border-radius: 14px; padding: 14px 16px; box-shadow: var(--shadow-sm); }
    .item.open { border-left-color: #f59e0b; }
    .info { display: grid; gap: 3px; min-width: 0; } .info small { color: var(--muted); }
    .assign { grid-column: 1 / -1; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .assign select { flex: 1 1 240px; min-width: 0; }
    .cover { color: var(--success); font-weight: 650; font-size: 13px; }
    .pill { padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: var(--success-soft); color: var(--success); white-space: nowrap; }
    .pill.open { background: #fef3c7; color: #b45309; }
    .ok { background: var(--success-soft); color: var(--success); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; font-size: 13px; }
    .alert { display: flex; gap: 12px; align-items: center; background: var(--warn-soft); color: var(--warn); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; font-size: 13px; }
    .empty { display: grid; justify-items: start; gap: 6px; padding: 20px; border-radius: 14px; background: var(--surface); border: 1px dashed var(--line); }
    .empty i { color: var(--primary); font-size: 20px; } .empty p { margin: 0; color: var(--muted); }
    .skeleton { display: grid; gap: 10px; } .skeleton span { height: 84px; border-radius: 14px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.2s ease infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (max-width: 700px) { .tiles { grid-template-columns: 1fr; } .item { grid-template-columns: 1fr; } }
  `]
})
export class SubstitutionsComponent implements OnInit {
  date = new Date().toISOString().slice(0, 10);
  rows = signal<any[]>([]);
  free = signal<Record<string, any[]>>({});
  pick: Record<string, string> = {};
  loading = signal(true);
  notice = signal<string | null>(null);
  error = signal<string | null>(null);

  constructor(private api: ApiService, public ctx: SchoolContextService) {}

  ngOnInit() { this.load(); }

  openCount() { return this.rows().filter(r => r.status === 'Open').length; }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.api.getSubstitutions(this.ctx.schoolId, this.date).subscribe({
      next: rows => {
        this.loading.set(false);
        this.rows.set(rows);
        rows.filter((r: any) => r.status === 'Open').forEach((r: any) => this.loadFree(r));
      },
      error: () => { this.loading.set(false); this.error.set('Could not load substitutions.'); }
    });
  }

  loadFree(n: any) {
    this.api.getAvailableSubstitutes(this.ctx.schoolId, this.ctx.academicYearId, this.date, n.periodId).subscribe({
      next: list => this.free.set({ ...this.free(), [n.periodId]: list })
    });
  }

  assign(n: any) {
    const id = this.pick[n.id];
    if (!id) return;
    this.api.assignSubstitute(this.ctx.schoolId, n.id, id).subscribe({
      next: () => { this.load(); this.notice.set('Substitute assigned.'); },
      error: e => this.error.set(e?.error?.error || 'Could not assign.')
    });
  }
}
