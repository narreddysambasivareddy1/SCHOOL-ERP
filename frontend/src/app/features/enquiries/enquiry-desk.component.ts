import { Component, OnInit, effect, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { EnquiryAlertService } from '../../core/services/enquiry-alert.service';

type Tone = 'new' | 'contacted' | 'visit' | 'won' | 'lost';

@Component({
  selector: 'app-enquiry-desk',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div class="eyebrow">FRONT OFFICE</div>
      <h1>Enquiry management desk</h1>
      <p class="text-muted">OTP-verified website leads only. Track each lead from first call to admission.</p>
    </div>

    @if (alerts.latest()) {
      <div class="flash" role="status"><i class="pi pi-bell" aria-hidden="true"></i>
        New lead: <strong>{{ alerts.latest().parentName }}</strong> · {{ alerts.latest().kind }} · {{ alerts.latest().phone }}</div>
    }
    @if (error()) {
      <div class="alert" role="alert">{{ error() }} <button type="button" class="link" (click)="reload()">Try again</button></div>
    }

    <!-- Pipeline tiles: click one to filter -->
    <div class="tiles">
      @for (t of tiles; track t.status) {
        <button type="button" class="tile" [ngClass]="'t-' + t.tone" [class.on]="status === t.status" (click)="pickStatus(t.status)"
          [attr.aria-pressed]="status === t.status">
          <i [class]="t.icon" aria-hidden="true"></i>
          <span class="t-label">{{ t.label }}</span>
          <strong>{{ count(t.status) }}</strong>
        </button>
      }
      <div class="tile rate" title="Converted out of all enquiries">
        <i class="pi pi-chart-line" aria-hidden="true"></i>
        <span class="t-label">Conversion</span>
        <strong>{{ conversionRate() }}%</strong>
      </div>
    </div>

    <!-- Filters -->
    <div class="toolbar">
      <div class="search">
        <i class="pi pi-search" aria-hidden="true"></i>
        <input type="search" [(ngModel)]="query" placeholder="Search parent, student, phone or email" aria-label="Search enquiries" />
      </div>
      <select [(ngModel)]="status" (ngModelChange)="reload()" aria-label="Status">
        <option value="">All statuses</option>
        @for (s of statusOptions; track s) { <option [value]="s">{{ label(s) }}</option> }
      </select>
      <select [(ngModel)]="kind" (ngModelChange)="reload()" aria-label="Enquiry type">
        <option value="">All types</option>
        @for (k of kindOptions; track k) { <option [value]="k">{{ k }}</option> }
      </select>
      <div class="chips" role="group" aria-label="Quick filters">
        <button type="button" class="chip" [class.on]="quick === 'unassigned'" (click)="setQuick('unassigned')">Unassigned</button>
        <button type="button" class="chip" [class.on]="quick === 'due'" (click)="setQuick('due')">Follow-up due</button>
      </div>
      <button type="button" class="btn ghost small" (click)="reload()" [disabled]="loading()"><i class="pi pi-refresh" aria-hidden="true"></i> Refresh</button>
    </div>

    <!-- List -->
    <div class="list">
      @if (loading() && !rows().length) {
        @for (n of [1,2,3]; track n) { <div class="skeleton"></div> }
      } @else if (!filtered().length) {
        <div class="empty">
          <i class="pi pi-inbox" aria-hidden="true"></i>
          <strong>{{ rows().length ? 'No enquiries match these filters' : 'No verified enquiries yet' }}</strong>
          <p>{{ rows().length ? 'Clear the search or filters to see every lead.' : 'Leads appear here after a parent verifies the OTP on the school website.' }}</p>
          @if (rows().length) { <button type="button" class="btn ghost small" (click)="clearFilters()">Clear filters</button> }
        </div>
      } @else {
        @for (e of filtered(); track e.id) {
          <article class="lead" [ngClass]="'l-' + tone(e.status)" (click)="open(e.id)" tabindex="0" (keydown.enter)="open(e.id)">
            <div class="avatar">{{ initials(e.parentName) }}</div>
            <div class="who">
              <strong>{{ e.parentName }}</strong>
              <span class="sub">
                @if (e.studentName) { For {{ e.studentName }} }
                @if (e.gradeInterested) { · Grade {{ e.gradeInterested }} }
                @if (!e.studentName && !e.gradeInterested) { {{ e.kind }} enquiry }
              </span>
              <span class="msg">{{ e.message }}</span>
            </div>
            <div class="meta">
              <span class="pill" [ngClass]="'p-' + tone(e.status)">{{ label(e.status) }}</span>
              <span class="type">{{ e.kind }}</span>
              <span class="age" [title]="e.verifiedAt | date:'medium'">{{ ago(e.verifiedAt) }}</span>
            </div>
            <div class="owner">
              <span class="o-name"><i class="pi pi-user" aria-hidden="true"></i> {{ e.assignedToName || 'Unassigned' }}</span>
              @if (e.followUpOn) {
                <span class="due" [class.late]="isLate(e)"><i class="pi pi-calendar" aria-hidden="true"></i> {{ e.followUpOn }}{{ isLate(e) ? ' · overdue' : '' }}</span>
              } @else { <span class="due none">No follow-up set</span> }
            </div>
            <div class="reach" (click)="$event.stopPropagation()">
              <a class="rb" [href]="'tel:' + e.phone" [attr.aria-label]="'Call ' + e.parentName" title="Call"><i class="pi pi-phone"></i></a>
              <a class="rb wa" [href]="whatsapp(e)" target="_blank" rel="noopener" [attr.aria-label]="'WhatsApp ' + e.parentName" title="WhatsApp"><i class="pi pi-whatsapp"></i></a>
              @if (e.email) { <a class="rb" [href]="'mailto:' + e.email" [attr.aria-label]="'Email ' + e.parentName" title="Email"><i class="pi pi-envelope"></i></a> }
            </div>
          </article>
        }
        <p class="count">Showing {{ filtered().length }} of {{ rows().length }} enquiries</p>
      }
    </div>

    <!-- Detail drawer -->
    @if (detail()) {
      <div class="drawer-root" (click)="close()">
        <aside class="drawer" (click)="$event.stopPropagation()" role="dialog" aria-modal="true" aria-label="Enquiry details">
          <header>
            <div class="avatar big">{{ initials(detail().enquiry.parentName) }}</div>
            <div class="h-text">
              <h3>{{ detail().enquiry.parentName }}</h3>
              <p>{{ detail().enquiry.kind }} enquiry · via {{ detail().enquiry.source }} · {{ detail().enquiry.verifiedAt | date:'medium' }}</p>
            </div>
            <button type="button" class="close" (click)="close()" aria-label="Close">×</button>
          </header>

          <div class="body">
            <!-- Pipeline stepper -->
            <ol class="steps" aria-label="Pipeline">
              @for (s of pipeline; track s) {
                <li [class.done]="stepIndex(nextStatus) > $index" [class.now]="stepIndex(nextStatus) === $index"
                    [class.lost]="nextStatus === 'Rejected'">
                  <button type="button" (click)="nextStatus = s">{{ label(s) }}</button>
                </li>
              }
            </ol>
            <button type="button" class="reject" [class.on]="nextStatus === 'Rejected'" (click)="nextStatus = 'Rejected'">
              <i class="pi pi-times-circle" aria-hidden="true"></i> Mark as not interested / rejected
            </button>

            <section class="card">
              <h4>Contact</h4>
              <div class="grid2">
                <div><span class="k">Phone</span><a [href]="'tel:' + detail().enquiry.phone">{{ detail().enquiry.phone }}</a></div>
                <div><span class="k">Email</span>@if (detail().enquiry.email) { <a [href]="'mailto:' + detail().enquiry.email">{{ detail().enquiry.email }}</a> } @else { — }</div>
                <div><span class="k">Student</span>{{ detail().enquiry.studentName || '—' }}</div>
                <div><span class="k">Grade interested</span>{{ detail().enquiry.gradeInterested || '—' }}</div>
              </div>
              <blockquote>{{ detail().enquiry.message }}</blockquote>
            </section>

            <section class="card">
              <h4>Follow up</h4>
              <label for="enq-counsellor">Counsellor</label>
              <select id="enq-counsellor" [(ngModel)]="assignee" (ngModelChange)="assign()">
                <option value="">Select counsellor</option>
                @for (s of staff(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
              </select>

              <label for="enq-follow">Next follow-up date</label>
              <div class="quick">
                <button type="button" class="chip" (click)="setFollow(0)">Today</button>
                <button type="button" class="chip" (click)="setFollow(1)">Tomorrow</button>
                <button type="button" class="chip" (click)="setFollow(3)">In 3 days</button>
                <button type="button" class="chip" (click)="setFollow(7)">Next week</button>
              </div>
              <input id="enq-follow" type="date" [(ngModel)]="followUp" />

              <button type="button" class="btn" (click)="saveStatus()" [disabled]="busy()">
                {{ busy() ? 'Saving…' : 'Save status: ' + label(nextStatus) }}
              </button>
            </section>

            <section class="card">
              <h4>Log an interaction</h4>
              <div class="quick">
                @for (a of actions; track a) {
                  <button type="button" class="chip" [class.on]="action === a" (click)="action = a">{{ a }}</button>
                }
              </div>
              <textarea id="enq-note" [(ngModel)]="note" rows="3" placeholder="What was discussed? Next steps?" aria-label="Interaction note"></textarea>
              <button type="button" class="btn ghost" (click)="saveNote()" [disabled]="!note.trim() || busy()">Add to timeline</button>
            </section>

            <section class="card">
              <h4>Timeline</h4>
              @if (!detail().activities?.length) { <p class="text-muted">No activity yet.</p> }
              <ul class="timeline">
                @for (a of detail().activities; track a.id) {
                  <li>
                    <span class="dot"></span>
                    <div>
                      <strong>{{ a.action }}</strong>
                      @if (a.oldStatus && a.newStatus) { <span class="shift">{{ label(a.oldStatus) }} → {{ label(a.newStatus) }}</span> }
                      @if (a.note) { <p>{{ a.note }}</p> }
                      <small>{{ a.actorName }} · {{ a.createdAt | date:'medium' }}</small>
                    </div>
                  </li>
                }
              </ul>
            </section>
          </div>
        </aside>
      </div>
    }
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .flash { display: flex; gap: 8px; align-items: center; background: var(--success-soft); color: var(--success); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; }
    .alert { background: var(--warn-soft); color: var(--warn); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; display: flex; gap: 12px; align-items: center; }
    .link { background: none; border: 0; color: inherit; text-decoration: underline; cursor: pointer; font: inherit; font-weight: 700; }

    .tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
    .tile { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; text-align: left;
      background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px; cursor: pointer; color: var(--ink); font: inherit;
      box-shadow: var(--shadow-sm); border-left: 5px solid var(--c, var(--primary)); transition: transform .12s, box-shadow .12s; }
    .tile.rate { cursor: default; }
    .tile:not(.rate):hover { transform: translateY(-2px); }
    .tile.on { outline: 2px solid var(--c, var(--primary)); background: color-mix(in srgb, var(--c, var(--primary)) 8%, var(--surface)); }
    .tile i { grid-row: span 2; font-size: 20px; color: var(--c, var(--primary)); background: color-mix(in srgb, var(--c, var(--primary)) 14%, transparent); width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; }
    .t-label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .t-new { --c: #f59e0b; } .t-contacted { --c: #3b82f6; } .t-visit { --c: #8b5cf6; } .t-won { --c: #10b981; } .rate { --c: #0ea5a4; }

    .toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 10px; }
    .search { position: relative; flex: 1 1 260px; }
    .search i { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--muted); }
    .search input { width: 100%; padding-left: 36px; }
    .toolbar input, .toolbar select, .drawer select, .drawer input[type=date], .drawer textarea {
      height: 38px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; font: inherit; background: var(--surface); color: var(--ink); box-sizing: border-box; }
    .drawer textarea { height: auto; padding: 10px 12px; width: 100%; resize: vertical; }
    .drawer select, .drawer input[type=date] { width: 100%; }
    .chips, .quick { display: flex; gap: 6px; flex-wrap: wrap; }
    .chip { border: 1px solid var(--line); background: var(--surface); color: var(--ink); border-radius: 999px; padding: 6px 12px; font: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
    .chip.on { background: var(--primary); border-color: var(--primary); color: #fff; }
    .btn { width: 100%; margin-top: 10px; height: 40px; background: var(--primary); color: #fff; border: 0; border-radius: 10px; font: inherit; font-weight: 700; cursor: pointer; }
    .btn.ghost { background: var(--surface); color: var(--ink); border: 1px solid var(--line); }
    .btn.small { width: auto; margin: 0; height: 36px; padding: 0 12px; font-size: 13px; }
    .btn:disabled { opacity: .55; cursor: not-allowed; }

    .list { display: grid; gap: 10px; }
    .lead { display: grid; grid-template-columns: 48px minmax(0, 2.2fr) minmax(130px, .9fr) minmax(150px, 1fr) auto; gap: 14px; align-items: center;
      background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c, var(--line)); border-radius: 14px; padding: 12px 14px; cursor: pointer; box-shadow: var(--shadow-sm); }
    .lead:hover, .lead:focus-visible { border-color: var(--c); outline: none; box-shadow: 0 6px 18px rgba(15, 39, 68, .10); }
    .l-new { --c: #f59e0b; } .l-contacted { --c: #3b82f6; } .l-visit { --c: #8b5cf6; } .l-won { --c: #10b981; } .l-lost { --c: #ef4444; }
    .avatar { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; font-weight: 800; color: #fff; background: linear-gradient(135deg, var(--c, var(--primary)), color-mix(in srgb, var(--c, var(--primary)) 55%, #000)); }
    .avatar.big { width: 52px; height: 52px; --c: var(--primary); }
    .who { display: grid; gap: 2px; min-width: 0; }
    .who strong { font-size: 15px; }
    .sub { font-size: 12px; color: var(--muted); }
    .msg { font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .meta { display: grid; gap: 4px; justify-items: start; }
    .pill { font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: 999px; background: color-mix(in srgb, var(--c) 15%, transparent); color: var(--c); }
    .p-new { --c: #b45309; } .p-contacted { --c: #1d4ed8; } .p-visit { --c: #6d28d9; } .p-won { --c: #047857; } .p-lost { --c: #b91c1c; }
    .type, .age { font-size: 11px; color: var(--muted); }
    .owner { display: grid; gap: 4px; font-size: 12px; min-width: 0; }
    .o-name { font-weight: 650; }
    .due { color: var(--muted); } .due.late { color: #b91c1c; font-weight: 700; } .due.none { opacity: .7; }
    .reach { display: flex; gap: 6px; }
    .rb { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; border: 1px solid var(--line); color: var(--primary); background: var(--surface); text-decoration: none; }
    .rb.wa { color: #16a34a; }
    .rb:hover { background: var(--primary-soft); }
    .count { text-align: center; color: var(--muted); font-size: 12px; margin: 4px 0 0; }
    .empty { display: grid; justify-items: center; gap: 6px; padding: 40px 16px; text-align: center; background: var(--surface); border: 1px dashed var(--line); border-radius: 14px; color: var(--muted); }
    .empty i { font-size: 28px; color: var(--primary); } .empty strong { color: var(--ink); } .empty p { margin: 0; max-width: 46ch; }
    .skeleton { height: 76px; border-radius: 14px; background: linear-gradient(90deg, var(--line), var(--surface), var(--line)); background-size: 200% 100%; animation: shine 1.2s linear infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }

    .drawer-root { position: fixed; inset: 0; z-index: 4000; background: rgba(15, 39, 68, .45); display: flex; justify-content: flex-end; }
    .drawer { width: min(520px, 100%); height: 100%; background: var(--bg, var(--surface)); color: var(--ink); display: flex; flex-direction: column; box-shadow: -24px 0 80px rgba(15, 39, 68, .28); }
    .drawer header { display: flex; gap: 12px; align-items: center; padding: 16px 18px; background: var(--surface); border-bottom: 1px solid var(--line); }
    .h-text { flex: 1; min-width: 0; } .h-text h3 { margin: 0; font-size: 18px; } .h-text p { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
    .close { border: 0; background: var(--primary-soft); color: var(--ink); width: 34px; height: 34px; border-radius: 10px; font-size: 22px; cursor: pointer; line-height: 1; }
    .body { padding: 14px 18px 28px; overflow: auto; display: grid; gap: 12px; }
    .card { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px; display: grid; gap: 8px; }
    .card h4 { margin: 0; font-size: 13px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
    .card label { font-size: 12px; font-weight: 700; margin-top: 4px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 13px; }
    .k { display: block; font-size: 11px; font-weight: 700; color: var(--muted); }
    blockquote { margin: 4px 0 0; padding: 10px 12px; border-left: 4px solid var(--primary); background: var(--primary-soft); border-radius: 8px; font-size: 13px; }
    .steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .steps li button { width: 100%; border: 0; border-radius: 10px; padding: 9px 4px; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; background: var(--surface); color: var(--muted); border: 1px solid var(--line); }
    .steps li.done button { background: #d1fae5; color: #047857; border-color: #a7f3d0; }
    .steps li.now button { background: var(--primary); color: #fff; border-color: var(--primary); }
    .steps li.lost button { opacity: .5; }
    .reject { border: 1px dashed #fca5a5; background: transparent; color: #b91c1c; border-radius: 10px; padding: 8px; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
    .reject.on { background: #fee2e2; }
    .timeline { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
    .timeline li { display: grid; grid-template-columns: 14px 1fr; gap: 10px; font-size: 13px; }
    .timeline p { margin: 2px 0; }
    .timeline small { color: var(--muted); }
    .shift { margin-left: 6px; font-size: 11px; color: var(--primary); font-weight: 700; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--primary); margin-top: 5px; box-shadow: 0 0 0 4px var(--primary-soft); }

    @media (max-width: 1100px) { .lead { grid-template-columns: 48px minmax(0, 1fr) auto; } .meta, .owner { grid-column: 2; } .reach { grid-column: 3; grid-row: 1; } }
    @media (max-width: 800px) { .tiles { grid-template-columns: 1fr 1fr; } }
    @media (max-width: 520px) { .grid2 { grid-template-columns: 1fr; } .tiles { grid-template-columns: 1fr; } }
  `]
})
export class EnquiryDeskComponent implements OnInit {
  rows = signal<any[]>([]);
  detail = signal<any>(null);
  selected = signal<any>(null);
  staff = signal<any[]>([]);
  error = signal<string | null>(null);
  loading = signal(true);
  busy = signal(false);

  status = '';
  kind = '';
  quick: '' | 'unassigned' | 'due' = '';
  queryText = signal('');
  assignee = '';
  nextStatus = 'Contacted';
  followUp = '';
  note = '';
  action = 'Call';

  statusOptions = ['Verified/New', 'Contacted', 'SiteVisit', 'Converted', 'Rejected'];
  kindOptions = ['Admission', 'Fees', 'General'];
  pipeline = ['New', 'Contacted', 'SiteVisit', 'Converted'];
  actions = ['Call', 'WhatsApp', 'Email', 'Site visit', 'Meeting'];

  tiles = [
    { status: 'Verified/New', label: 'New', tone: 'new', icon: 'pi pi-star' },
    { status: 'Contacted', label: 'Contacted', tone: 'contacted', icon: 'pi pi-phone' },
    { status: 'SiteVisit', label: 'Site visit', tone: 'visit', icon: 'pi pi-map-marker' },
    { status: 'Converted', label: 'Converted', tone: 'won', icon: 'pi pi-check-circle' }
  ];

  get query() { return this.queryText(); }
  set query(v: string) { this.queryText.set(v); }

  private quickSig = signal<'' | 'unassigned' | 'due'>('');

  filtered = computed(() => {
    const q = this.queryText().trim().toLowerCase();
    const quick = this.quickSig();
    const today = new Date().toISOString().slice(0, 10);
    return this.rows().filter(r => {
      if (quick === 'unassigned' && r.assignedToUserId) return false;
      if (quick === 'due' && !(r.followUpOn && r.followUpOn <= today && r.status !== 'Converted' && r.status !== 'Rejected')) return false;
      if (!q) return true;
      return [r.parentName, r.studentName, r.phone, r.email, r.message].some(v => (v ?? '').toString().toLowerCase().includes(q));
    });
  });

  conversionRate = computed(() => {
    const all = this.rows().length;
    return all ? Math.round(this.rows().filter(r => r.status === 'Converted').length * 100 / all) : 0;
  });

  constructor(private api: ApiService, private ctx: SchoolContextService, public alerts: EnquiryAlertService) {
    effect(() => {
      if (this.alerts.latest()) this.reload();
    });
  }

  ngOnInit() {
    this.alerts.start();
    this.reload();
    if (this.ctx.schoolId) this.api.getEnquiryStaff(this.ctx.schoolId).subscribe({ next: s => this.staff.set(s) });
  }

  // ── helpers ──
  count(status: string) { return this.allRows.filter(r => r.status === status).length; }
  // Tile counts come from the full list, not the status-filtered one.
  private allRows: any[] = [];

  label(s: string) { return s === 'Verified/New' || s === 'New' ? 'New' : s === 'SiteVisit' ? 'Site visit' : s; }

  tone(s: string): Tone {
    if (s === 'Converted') return 'won';
    if (s === 'Rejected') return 'lost';
    if (s === 'Contacted') return 'contacted';
    if (s === 'SiteVisit') return 'visit';
    return 'new';
  }

  initials(name: string) {
    return (name || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase()).join('') || '?';
  }

  ago(iso: string) {
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const h = Math.round(mins / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24);
    return d === 1 ? 'yesterday' : `${d} days ago`;
  }

  isLate(e: any) {
    return !!e.followUpOn && e.followUpOn < new Date().toISOString().slice(0, 10) && e.status !== 'Converted' && e.status !== 'Rejected';
  }

  whatsapp(e: any) {
    const digits = String(e.phone || '').replace(/\D/g, '');
    return `https://wa.me/${digits.length === 10 ? '91' + digits : digits}`;
  }

  stepIndex(s: string) { return this.pipeline.indexOf(s === 'Verified/New' ? 'New' : s); }

  setQuick(q: 'unassigned' | 'due') {
    this.quick = this.quick === q ? '' : q;
    this.quickSig.set(this.quick);
  }

  pickStatus(s: string) {
    this.status = this.status === s ? '' : s;
    this.reload();
  }

  clearFilters() {
    this.status = ''; this.kind = ''; this.quick = ''; this.quickSig.set(''); this.queryText.set('');
    this.reload();
  }

  setFollow(days: number) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    this.followUp = d.toISOString().slice(0, 10);
  }

  // ── data ──
  reload() {
    if (!this.ctx.schoolId) { this.loading.set(false); return; }
    this.loading.set(true);
    this.error.set(null);
    const st = this.status === 'Verified/New' ? 'New' : (this.status || undefined);
    this.api.getEnquiries(this.ctx.schoolId, st, this.kind || undefined).subscribe({
      next: rows => {
        this.rows.set(rows);
        // Keep tile counts stable while a status filter is on.
        if (!this.status) this.allRows = rows;
        else if (!this.allRows.length) this.allRows = rows;
        this.loading.set(false);
        if (this.status) this.refreshTiles();
      },
      error: () => { this.error.set('Could not load enquiries.'); this.loading.set(false); }
    });
  }

  private refreshTiles() {
    this.api.getEnquiries(this.ctx.schoolId, undefined, this.kind || undefined).subscribe({ next: rows => (this.allRows = rows) });
  }

  open(id: string) {
    this.api.getEnquiry(this.ctx.schoolId, id).subscribe({
      next: d => {
        this.detail.set(d);
        this.selected.set(d.enquiry);
        this.assignee = d.enquiry.assignedToUserId || '';
        this.nextStatus = d.enquiry.status === 'Verified/New' ? 'New' : d.enquiry.status;
        this.followUp = d.enquiry.followUpOn || '';
      },
      error: () => this.error.set('Could not open this enquiry.')
    });
  }

  close() {
    this.detail.set(null);
    this.selected.set(null);
  }

  assign() {
    if (!this.assignee || !this.selected()) return;
    this.api.assignEnquiry(this.ctx.schoolId, this.selected().id, this.assignee).subscribe({
      next: () => { this.reload(); this.open(this.selected().id); },
      error: () => this.error.set('Could not assign the counsellor.')
    });
  }

  saveStatus() {
    if (!this.selected()) return;
    this.busy.set(true);
    this.api.updateEnquiryStatus(this.ctx.schoolId, this.selected().id, this.nextStatus, this.followUp || undefined).subscribe({
      next: () => { this.busy.set(false); this.reload(); this.open(this.selected().id); },
      error: () => { this.busy.set(false); this.error.set('Could not update the status.'); }
    });
  }

  saveNote() {
    if (!this.note.trim() || !this.selected()) return;
    this.busy.set(true);
    this.api.addEnquiryNote(this.ctx.schoolId, this.selected().id, this.note.trim(), this.action).subscribe({
      next: () => { this.busy.set(false); this.note = ''; this.open(this.selected().id); },
      error: () => { this.busy.set(false); this.error.set('Could not save the note.'); }
    });
  }
}
