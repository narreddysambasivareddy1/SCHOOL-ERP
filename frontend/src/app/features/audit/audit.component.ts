import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">GOVERNANCE</div>
        <h1>Audit trail</h1>
        <p>Every sensitive change, with who made it and when. Entries cannot be edited.</p>
      </div>
    </div>

    <div class="tiles">
      <div class="tile" style="--c:#6d28d9"><i class="pi pi-history" aria-hidden="true"></i><span class="t-label">Events shown</span><strong>{{ items().length }}</strong></div>
      <div class="tile" style="--c:#0369a1"><i class="pi pi-users" aria-hidden="true"></i><span class="t-label">People involved</span><strong>{{ actorCount() }}</strong></div>
      <div class="tile" style="--c:#10b981"><i class="pi pi-calendar" aria-hidden="true"></i><span class="t-label">Today</span><strong>{{ todayCount() }}</strong></div>
      <div class="tile" style="--c:#ef4444"><i class="pi pi-trash" aria-hidden="true"></i><span class="t-label">Removals / rejections</span><strong>{{ riskyCount() }}</strong></div>
    </div>

    <form class="bar" (ngSubmit)="load()">
      <input [(ngModel)]="entityType" name="entityType" placeholder="Entity type, e.g. Student" aria-label="Entity type" />
      <input [(ngModel)]="actor" name="actor" placeholder="Who (email)" aria-label="Actor" />
      <button type="submit" class="go">Filter</button>
      <button type="button" class="mini" (click)="entityType=''; actor=''; load()">Clear</button>
    </form>

    @if (error()) { <div class="alert" role="alert">{{ error() }} <button type="button" class="mini" (click)="load()">Try again</button></div> }

    <div class="list">
      @if (loading()) { @for (n of [1,2,3,4]; track n) { <div class="skeleton"></div> } }
      @else if (!items().length && !error()) {
        <div class="empty"><i class="pi pi-history" aria-hidden="true"></i><strong>No audit events found</strong><p>Changes appear here as people use the system. Try clearing the filters.</p></div>
      }
      @for (e of items(); track e.id) {
        <article class="rowc" [class.bad]="isRisky(e.action)" [class.warn]="isUpdate(e.action)">
          <span class="ico"><i [class]="icon(e.action)" aria-hidden="true"></i></span>
          <div class="who">
            <strong>{{ pretty(e.action) }}</strong>
            <small>{{ e.entityType }}{{ e.entityId ? ' · ' + (e.entityId | slice:0:8) : '' }}</small>
          </div>
          <div class="when"><span class="by">{{ e.actor && e.actor !== 'unknown' ? e.actor : 'Not recorded' }}</span><small>{{ e.occurredAt | date:'medium' }}</small></div>
        </article>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 20px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .t-label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; padding: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
    .bar input { height: 38px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; flex: 1 1 200px; min-width: 0; background: var(--surface); color: var(--ink); }
    .go { height: 38px; padding: 0 16px; border: 0; border-radius: 10px; background: var(--page-accent, var(--primary)); color: #fff; font-weight: 700; cursor: pointer; }
    .mini { height: 36px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .list { display: grid; gap: 8px; }
    .rowc { display: grid; grid-template-columns: 42px minmax(0, 1fr) auto; gap: 12px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid #10b981; border-radius: 14px; padding: 10px 14px; box-shadow: var(--shadow-sm); }
    .rowc.warn { border-left-color: #3b82f6; } .rowc.bad { border-left-color: #ef4444; }
    .ico { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; color: #fff; background: #10b981; }
    .warn .ico { background: #3b82f6; } .bad .ico { background: #ef4444; }
    .who { display: grid; min-width: 0; } .who small, .when small { color: var(--muted); font-size: 12px; }
    .when { display: grid; text-align: right; } .by { font-weight: 650; font-size: 13px; }
    .empty { display: grid; justify-items: center; gap: 6px; padding: 32px 16px; text-align: center; color: var(--muted); background: var(--surface); border: 1px dashed var(--line); border-radius: 14px; }
    .empty i { font-size: 26px; color: var(--page-accent, var(--primary)); } .empty strong { color: var(--ink); } .empty p { margin: 0; }
    .skeleton { height: 58px; border-radius: 14px; background: linear-gradient(90deg, var(--line), var(--surface), var(--line)); background-size: 200% 100%; animation: shine 1.2s linear infinite; }
    @keyframes shine { to { background-position: -100% 0; } }
    .alert { display: flex; gap: 12px; align-items: center; background: var(--danger-soft); color: var(--danger); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; }
    @media (max-width: 900px) { .tiles { grid-template-columns: 1fr 1fr; } .rowc { grid-template-columns: 42px minmax(0, 1fr); } .when { grid-column: 2; text-align: left; } }
  `]
})
export class AuditComponent implements OnInit {
  items = signal<any[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  entityType = '';
  actor = '';

  constructor(private api: ApiService) {}

  actorCount() { return new Set(this.items().map(e => e.actor).filter(a => a && a !== 'unknown')).size; }
  todayCount() { const d = new Date().toDateString(); return this.items().filter(e => new Date(e.occurredAt).toDateString() === d).length; }
  isRisky(a: string) { return /delete|remov|reject|cancel|inactive|deactivat/i.test(a ?? ''); }
  isUpdate(a: string) { return /update|edit|change|assign|status/i.test(a ?? ''); }
  riskyCount() { return this.items().filter(e => this.isRisky(e.action)).length; }
  pretty(a: string) { return (a ?? '').replace(/([a-z])([A-Z])/g, '$1 $2'); }
  icon(a: string) { return this.isRisky(a) ? 'pi pi-trash' : this.isUpdate(a) ? 'pi pi-pencil' : 'pi pi-plus'; }

  ngOnInit() { this.load(); }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.api.getAuditLog(1, 50, this.entityType || undefined, this.actor || undefined).subscribe({
      next: d => { this.items.set(d.items ?? d); this.loading.set(false); },
      error: () => { this.error.set('Could not load audit log.'); this.loading.set(false); }
    });
  }
}
