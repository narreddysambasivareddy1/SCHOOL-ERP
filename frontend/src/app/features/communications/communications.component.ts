import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';

@Component({
  selector: 'app-communications',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">SCHOOL COMMUNICATIONS</div>
        <h1>Messages</h1>
        <p>Compose announcements and review the notification history.</p>
      </div>
    </div>
    @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }
    @if (notice()) { <div class="ok" role="status">{{ notice() }}</div> }

    <div class="tiles">
      <div class="tile t-all"><i class="pi pi-send" aria-hidden="true"></i><span>In history</span><strong>{{ outbox().length }}</strong></div>
      <div class="tile t-done"><i class="pi pi-check-circle" aria-hidden="true"></i><span>Sent / stored</span><strong>{{ okCount() }}</strong></div>
      <div class="tile t-wait"><i class="pi pi-clock" aria-hidden="true"></i><span>Queued / other</span><strong>{{ outbox().length - okCount() }}</strong></div>
    </div>

    <div class="grid-2">
      <form class="card" (ngSubmit)="send()">
        <h2>Compose announcement</h2>
        <label class="field">Title *
          <input name="title" [(ngModel)]="title" maxlength="150" placeholder="e.g. Parent-teacher meeting" />
        </label>
        <label class="field">Audience
          <select name="audience" [(ngModel)]="audience">
            @for (a of audiences; track a) { <option [value]="a">{{ a }}</option> }
          </select>
        </label>
        <div class="field">
          <span class="lbl">Channels</span>
          <div class="ch">
            @for (c of channelOptions; track c.value) {
              <button type="button" class="chip" [class.on]="channels.includes(c.value)" (click)="toggle(c.value)" [attr.aria-pressed]="channels.includes(c.value)">{{ c.label }}</button>
            }
          </div>
          @if (!channels.length) { <small class="warn">Choose at least one channel.</small> }
        </div>
        <label class="field">Message *
          <textarea name="body" [(ngModel)]="body" rows="5" placeholder="Write the message families and staff will read"></textarea>
        </label>
        <div class="actions">
          <button type="submit" class="btn-primary" [disabled]="sending() || !title.trim() || !body.trim() || !channels.length">
            <i class="pi pi-send" aria-hidden="true"></i> {{ sending() ? 'Sending…' : 'Send via sandbox providers' }}
          </button>
        </div>
      </form>

      <div class="card">
        <div class="head"><h2>Outbox</h2><button type="button" class="ghost" (click)="loadOutbox()"><i class="pi pi-refresh" aria-hidden="true"></i> Refresh</button></div>
        <p class="text-muted">Sandbox deliveries are stored here until live provider keys are added.</p>
        <div class="rows">
          @for (n of outbox(); track n.id) {
            <div class="row">
              <div class="info"><strong>{{ n.title }}</strong><small>{{ n.channel }}</small></div>
              <span class="pill" [class.ok]="isOk(n)">{{ n.status }}</span>
            </div>
          } @empty {
            <div class="empty"><i class="pi pi-inbox" aria-hidden="true"></i><strong>No messages yet</strong><p>Sent announcements will be listed here.</p></div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .tile { --c: #be185d; display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 19px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .tile span { font-size: 12px; font-weight: 700; color: var(--muted); } .tile strong { font-size: 26px; line-height: 1; }
    .t-all { --c: #0369a1; } .t-done { --c: #10b981; } .t-wait { --c: #f59e0b; }
    .grid-2 { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
    .card { display: grid; gap: 14px; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--page-accent, #be185d); border-radius: 14px; padding: 18px; box-shadow: var(--shadow-sm); }
    .card h2 { margin: 0; font-size: 16px; }
    .field { display: grid; gap: 6px; font-size: 12px; font-weight: 700; color: var(--muted); }
    .lbl { font-size: 12px; font-weight: 700; color: var(--muted); }
    input, select, textarea { width: 100%; box-sizing: border-box; font: inherit; font-size: 14px; font-weight: 400; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; height: 40px; background: var(--surface); color: var(--ink); }
    textarea { height: auto; padding: 10px 12px; resize: vertical; }
    .ch { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { padding: 7px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
    .chip.on { background: var(--page-accent, #be185d); border-color: var(--page-accent, #be185d); color: #fff; }
    .warn { color: var(--warn); }
    .actions { display: flex; justify-content: flex-end; }
    .btn-primary { display: inline-flex; gap: 6px; align-items: center; }
    .btn-primary:disabled { opacity: .55; cursor: not-allowed; }
    .head { display: flex; justify-content: space-between; align-items: center; }
    .ghost { display: inline-flex; gap: 6px; align-items: center; height: 34px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .rows { display: grid; gap: 8px; max-height: 520px; overflow: auto; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; }
    .info { display: grid; gap: 2px; min-width: 0; } .info small { color: var(--muted); }
    .pill { padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: #fef3c7; color: #b45309; white-space: nowrap; }
    .pill.ok { background: var(--success-soft); color: var(--success); }
    .empty { display: grid; justify-items: start; gap: 6px; padding: 18px; border: 1px dashed var(--line); border-radius: 12px; }
    .empty i { color: var(--primary); font-size: 20px; } .empty p { margin: 0; color: var(--muted); }
    .alert { background: var(--warn-soft); color: var(--warn); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; }
    .ok { background: var(--success-soft); color: var(--success); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; }
    @media (max-width: 800px) { .grid-2 { grid-template-columns: 1fr; } .tiles { grid-template-columns: 1fr; } }
  `]
})
export class CommunicationsComponent implements OnInit {
  title = '';
  body = '';
  audience = 'All parents';
  channels = ['InApp', 'Email'];
  audiences = ['All parents', 'Teaching staff', 'All students'];
  channelOptions = [
    { value: 'InApp', label: 'In-app' },
    { value: 'Email', label: 'Email' },
    { value: 'Sms', label: 'SMS' },
    { value: 'WhatsApp', label: 'WhatsApp' },
    { value: 'WebPush', label: 'Web push' },
  ];
  outbox = signal<any[]>([]);
  sending = signal(false);
  error = signal<string | null>(null);
  notice = signal<string | null>(null);

  constructor(private api: ApiService, private ctx: SchoolContextService) {}

  ngOnInit() { this.loadOutbox(); }

  isOk(n: any) { return /sent|stored|deliver|sandbox/i.test(String(n.status)); }
  okCount() { return this.outbox().filter(n => this.isOk(n)).length; }

  toggle(value: string) {
    this.channels = this.channels.includes(value)
      ? this.channels.filter(c => c !== value)
      : [...this.channels, value];
  }

  loadOutbox() {
    if (!this.ctx.schoolId) return;
    this.api.getNotificationOutbox(this.ctx.schoolId).subscribe({
      next: rows => this.outbox.set(rows),
      error: () => this.error.set('Could not load the outbox.')
    });
  }

  send() {
    if (!this.title.trim() || !this.body.trim() || !this.channels.length || !this.ctx.schoolId) return;
    this.sending.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.api.sendAnnouncement(this.ctx.schoolId, {
      title: this.title, body: this.body, audience: this.audience, channels: this.channels
    }).subscribe({
      next: r => {
        this.notice.set(`Stored ${r.dispatched} sandbox messages for ${r.recipients} recipients. Messages were stored and not delivered to a phone or email provider.`);
        this.title = ''; this.body = '';
        this.sending.set(false);
        this.loadOutbox();
      },
      error: () => { this.error.set('Could not send announcement.'); this.sending.set(false); }
    });
  }
}
