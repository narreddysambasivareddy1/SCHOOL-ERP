import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';

@Component({
  selector: 'app-integrations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div class="eyebrow">GOVERNANCE</div>
      <h1>School integrations</h1>
      <p class="text-muted">Saved secrets are never shown. Leave a secret field empty to keep the stored value, or type a new one to replace it.</p>
    </div>

    @if (error()) { <div class="alert" role="alert">{{ error() }} <button type="button" class="ghost" (click)="reload()">Try again</button></div> }
    @if (notice()) { <div class="ok" role="status">{{ notice() }}</div> }
    @if (loading()) { <p class="text-muted">Loading…</p> }
    @else if (!items().length && !error()) { <div class="empty">No integrations are available for this school.</div> }

    <div class="grid">
      @for (item of items(); track item.providerKey) {
        <article class="card">
          <header>
            <strong>{{ item.providerName }}</strong>
            <span class="pill" [class.on]="item.isSandbox">{{ item.isSandbox ? 'Sandbox' : 'Live' }}</span>
          </header>
          <p class="key">{{ item.providerKey }}</p>
          <label class="chk"><input type="checkbox" [(ngModel)]="item.isEnabled" /> Enabled</label>
          <label class="chk"><input type="checkbox" [(ngModel)]="item.isSandbox" /> Sandbox (no live provider calls)</label>
          @for (f of fields(item); track f.key) {
            <label class="fld">{{ f.key }}
              @if (f.secret) {
                <input type="password" autocomplete="new-password" [ngModel]="edits[item.providerKey + '|' + f.key] ?? ''"
                  (ngModelChange)="edits[item.providerKey + '|' + f.key] = $event"
                  [placeholder]="f.value ? 'Stored (' + f.value + ') — type to replace' : 'Not set'" />
              } @else {
                <input type="text" [ngModel]="edits[item.providerKey + '|' + f.key] ?? f.value"
                  (ngModelChange)="edits[item.providerKey + '|' + f.key] = $event" />
              }
            </label>
          } @empty {
            <textarea [(ngModel)]="drafts[item.providerKey]" rows="4" spellcheck="false" placeholder='Optional settings as JSON, e.g. {"host":"smtp.example.com"}'></textarea>
          }
          <div class="row">
            <button type="button" (click)="save(item)" [disabled]="busy() === item.providerKey">{{ busy() === item.providerKey ? 'Working…' : 'Save' }}</button>
            <button type="button" class="ghost" (click)="test(item)" [disabled]="busy() === item.providerKey">Send test</button>
          </div>
        </article>
      }
    </div>
  `,
  styles: [`
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; }
    .card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
    header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .key { font-size: 11px; color: var(--muted); margin: 0; }
    .pill { font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 999px; background: #fff2d7; color: #9a6900; }
    .pill.on { background: #e5f8f1; color: #087d68; }
    pre { background: var(--bg); border-radius: 8px; padding: 8px; font-size: 11px; overflow: auto; max-height: 120px; }
    textarea { width: 100%; font-family: ui-monospace, monospace; font-size: 11px; border: 1px solid var(--line); border-radius: 8px; padding: 8px; }
    .fld { display: grid; gap: 4px; font-size: 11px; font-weight: 700; color: var(--muted); }
    .fld input { height: 34px; border: 1px solid var(--line); border-radius: 8px; padding: 0 10px; font: inherit; font-size: 12px; font-weight: 500; color: var(--ink); background: var(--surface); }
    .empty { padding: 20px; text-align: center; color: var(--muted); border: 1px dashed var(--line); border-radius: 12px; }
    button:disabled { opacity: .55; cursor: not-allowed; }
    .chk { font-size: 12px; display: flex; gap: 6px; align-items: center; }
    .row { display: flex; gap: 8px; }
    button { border: 0; background: var(--primary); color: white; border-radius: 8px; padding: 8px 10px; cursor: pointer; font-size: 12px; }
    .ghost { background: var(--surface); color: var(--ink); border: 1px solid var(--line); }
    .alert { background: var(--warn-soft); color: var(--warn); padding: 10px; border-radius: 8px; margin-bottom: 12px; }
    .ok { background: #e5f8f1; color: #087d68; padding: 10px; border-radius: 8px; margin-bottom: 12px; }
  `]
})
export class IntegrationsComponent implements OnInit {
  items = signal<any[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  notice = signal<string | null>(null);
  drafts: Record<string, string> = {};
  edits: Record<string, string> = {};
  busy = signal<string | null>(null);

  constructor(private api: ApiService, private ctx: SchoolContextService) {}

  ngOnInit() { this.reload(); }

  reload() {
    if (!this.ctx.schoolId) { this.loading.set(false); return; }
    this.api.getIntegrations(this.ctx.schoolId).subscribe({
      next: rows => {
        this.items.set(rows);
        this.loading.set(false);
      },
      error: () => { this.error.set('Could not load integrations.'); this.loading.set(false); }
    });
  }

  /** Fields shown as inputs: every key in the saved config. A masked value (contains •) is a secret. */
  fields(item: any): { key: string; value: string; secret: boolean }[] {
    const cfg = item.config && typeof item.config === 'object' ? item.config : {};
    return Object.keys(cfg).map(key => {
      const value = cfg[key] === null || cfg[key] === undefined ? '' : String(cfg[key]);
      return { key, value, secret: value.includes('•') };
    });
  }

  save(item: any) {
    this.notice.set(null);
    this.error.set(null);
    const changes: Record<string, string> = {};
    for (const f of this.fields(item)) {
      const edited = this.edits[item.providerKey + '|' + f.key];
      if (edited === undefined) continue;
      if (f.secret) { if (edited.trim()) changes[f.key] = edited.trim(); }
      else if (edited !== f.value) changes[f.key] = edited;
    }
    const extra = (this.drafts[item.providerKey] || '').trim();
    if (extra) {
      try { Object.assign(changes, JSON.parse(extra)); } catch { this.error.set('Settings must be valid JSON.'); return; }
    }
    this.busy.set(item.providerKey);
    this.api.updateIntegration(this.ctx.schoolId, item.providerKey, {
      isEnabled: item.isEnabled,
      isSandbox: item.isSandbox,
      configJson: Object.keys(changes).length ? JSON.stringify(changes) : ''
    }).subscribe({
      next: () => {
        this.busy.set(null);
        for (const k of Object.keys(this.edits)) if (k.startsWith(item.providerKey + '|')) delete this.edits[k];
        delete this.drafts[item.providerKey];
        this.notice.set(`${item.providerName} saved. Stored secrets were kept unless you typed a new value.`);
        this.reload();
      },
      error: (e) => { this.busy.set(null); this.error.set(e?.error?.error ?? `Could not save ${item.providerName}.`); }
    });
  }

  test(item: any) {
    this.notice.set(null);
    this.error.set(null);
    this.busy.set(item.providerKey);
    this.api.testIntegration(this.ctx.schoolId, item.providerKey).subscribe({
      next: r => { this.busy.set(null); this.notice.set(r.message || 'Test logged to the notification outbox.'); },
      error: (e) => { this.busy.set(null); this.error.set(e?.error?.error ?? 'Test failed.'); }
    });
  }
}
