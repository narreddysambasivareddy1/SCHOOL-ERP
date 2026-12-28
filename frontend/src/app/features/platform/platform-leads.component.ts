import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

const STATUS_LABEL: Record<string, string> = {
  New: 'New', Contacted: 'Contacted', DemoScheduled: 'Demo scheduled', DemoDone: 'Demo done', Won: 'Won', Lost: 'Lost'
};

@Component({
  selector: 'app-platform-leads',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <header class="platform-page-head">
      <div>
        <div class="platform-kicker">SALES</div>
        <h1>Leads</h1>
        <p>Schools that asked for a demo on the EduCampus sales site, and the follow-ups your team owes them.</p>
      </div>
      <button class="platform-btn" type="button" (click)="showAdd.set(!showAdd())">{{ showAdd() ? 'Close' : 'Add a lead' }}</button>
    </header>

    @if (stats(); as st) {
      <section class="platform-metrics" aria-label="Lead summary">
        <article class="platform-surface platform-metric"><span>Open leads</span><strong>{{ st.open }}</strong><small>{{ st.total }} in total</small></article>
        <article class="platform-surface platform-metric"><span>Follow-up due today</span><strong>{{ st.dueToday }}</strong><small>Call these first</small></article>
        <article class="platform-surface platform-metric"><span>Overdue</span><strong [style.color]="st.overdue ? 'var(--danger)' : ''">{{ st.overdue }}</strong><small>Follow-up date has passed</small></article>
        <article class="platform-surface platform-metric"><span>New this week</span><strong>{{ st.newThisWeek }}</strong><small>{{ st.won }} won so far</small></article>
      </section>
    }

    @if (showAdd()) {
      <form class="platform-surface" style="margin-top:14px" (ngSubmit)="create()">
        <h2>Add a lead</h2>
        <p><small>For a school that called, was referred or met you in person. Website requests arrive here by themselves.</small></p>
        <div class="platform-form-grid">
          <label class="platform-field">Contact name<input [(ngModel)]="draft.contactName" name="contactName" required /></label>
          <label class="platform-field">School name<input [(ngModel)]="draft.schoolName" name="schoolName" required /></label>
          <label class="platform-field">Mobile<input [(ngModel)]="draft.phone" name="phone" required placeholder="98765 43210" /></label>
          <label class="platform-field">Email<input type="email" [(ngModel)]="draft.email" name="email" /></label>
          <label class="platform-field">Students (approx.)<input type="number" min="0" [(ngModel)]="draft.studentCount" name="studentCount" /></label>
          <label class="platform-field">Source
            <select [(ngModel)]="draft.source" name="source"><option>Phone</option><option>Referral</option><option>Other</option></select>
          </label>
        </div>
        <label class="platform-field">Notes<input [(ngModel)]="draft.notes" name="notes" /></label>
        <button class="platform-btn" [disabled]="saving()">Save lead</button>
      </form>
    }

    <div class="platform-toolbar" style="margin-top:14px">
      <input [(ngModel)]="search" name="search" placeholder="Search school, name, phone or email" (keyup.enter)="load()" aria-label="Search leads" />
      <select [(ngModel)]="status" name="status" (change)="load()" aria-label="Lead status">
        <option value="Open">Open leads</option>
        <option value="">All leads</option>
        @for (s of statuses; track s) { <option [value]="s">{{ label(s) }}</option> }
      </select>
      <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" [(ngModel)]="dueOnly" name="dueOnly" (change)="load()" /> Due or overdue only</label>
      <button class="platform-btn secondary" type="button" (click)="load()">Search</button>
    </div>

    @if (loading()) { <div class="platform-loading" aria-busy="true">Loading leads…</div> }
    @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
    @if (!loading() && !error() && !leads().length) {
      <div class="platform-surface platform-empty">No leads match this view yet. A verified "Book a demo" request on the sales site appears here at once.</div>
    }

    @if (leads().length) {
      <div class="platform-surface" style="overflow-x:auto">
        <table class="platform-table">
          <thead><tr><th>School</th><th>Contact</th><th>Students</th><th>Status</th><th>Owner</th><th>Next follow-up</th><th>Received</th></tr></thead>
          <tbody>
            @for (l of leads(); track l.id) {
              <tr (click)="open(l)" style="cursor:pointer" [style.background]="selected()?.lead?.id === l.id ? 'var(--surface-2, #f1f6f5)' : ''">
                <td><strong>{{ l.schoolName }}</strong><br><small>{{ l.source }}</small></td>
                <td>{{ l.contactName }}<br><small>{{ l.phone }}</small></td>
                <td>{{ l.studentCount ?? '—' }}</td>
                <td><span class="platform-pill" [class.off]="l.status === 'Lost'" [class.wait]="l.status === 'New' || l.status === 'DemoScheduled'">{{ label(l.status) }}</span></td>
                <td>{{ l.assignedTo || '—' }}</td>
                <td [style.color]="overdue(l) ? 'var(--danger)' : ''">{{ l.nextFollowUpOn ? (l.nextFollowUpOn | date:'d MMM yyyy') : '—' }}@if (overdue(l)) { <small> overdue</small> }</td>
                <td>{{ l.createdAt | date:'d MMM, h:mm a' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    @if (selected(); as d) {
      <section class="platform-surface" style="margin-top:14px" aria-label="Lead details">
        <h2>{{ d.lead.schoolName }}</h2>
        <p>
          {{ d.lead.contactName }} ·
          <a [href]="'tel:' + d.lead.phone">{{ d.lead.phone }}</a>
          @if (d.lead.email) { · <a [href]="'mailto:' + d.lead.email">{{ d.lead.email }}</a> }
          @if (d.lead.studentCount) { · about {{ d.lead.studentCount }} students }
        </p>
        @if (d.lead.notes) { <p><small>Visitor's note: {{ d.lead.notes }}</small></p> }
        <div class="platform-form-grid">
          <label class="platform-field">Status
            <select [(ngModel)]="edit.status" name="editStatus">
              @for (s of statuses; track s) { <option [value]="s">{{ label(s) }}</option> }
            </select>
          </label>
          <label class="platform-field">Owner (who follows up)<input [(ngModel)]="edit.assignedTo" name="editAssigned" placeholder="Name of salesperson" /></label>
          <label class="platform-field">Next follow-up<input type="date" [(ngModel)]="edit.nextFollowUpOn" name="editFollow" /></label>
        </div>
        <div class="platform-actions">
          <button class="platform-btn" type="button" [disabled]="saving()" (click)="saveChanges()">Save changes</button>
          <button class="platform-btn ghost" type="button" [disabled]="saving()" (click)="clearFollowUp()">No follow-up needed</button>
          <button class="platform-btn ghost" type="button" (click)="selected.set(null)">Close</button>
        </div>

        <h3 style="margin-top:18px">Log a call or note</h3>
        <div class="platform-toolbar">
          <select [(ngModel)]="note.action" name="noteAction" aria-label="Type of contact">
            <option>Call</option><option>WhatsApp</option><option>Email</option><option>Meeting</option><option>Note</option>
          </select>
          <input [(ngModel)]="note.text" name="noteText" placeholder="What happened, what was agreed" aria-label="Note" style="flex:1" (keyup.enter)="addNote()" />
          <button class="platform-btn secondary" type="button" [disabled]="saving() || !note.text.trim()" (click)="addNote()">Add</button>
        </div>

        <h3 style="margin-top:18px">History</h3>
        @for (a of d.activities; track a.id) {
          <p style="margin:6px 0">
            <strong>{{ a.action === 'StatusChange' ? 'Status' : a.action }}</strong>
            @if (a.action === 'StatusChange') { : {{ label(a.oldStatus) }} → {{ label(a.newStatus) }} }
            @if (a.note) { · {{ a.note }} }
            <br><small>{{ a.actorName }} · {{ a.createdAt | date:'d MMM yyyy, h:mm a' }}</small>
          </p>
        }
      </section>
    }
  `
})
export class PlatformLeadsComponent implements OnInit {
  statuses = ['New', 'Contacted', 'DemoScheduled', 'DemoDone', 'Won', 'Lost'];
  leads = signal<any[]>([]);
  stats = signal<any>(null);
  selected = signal<any>(null);
  loading = signal(true);
  saving = signal(false);
  error = signal('');
  showAdd = signal(false);
  search = '';
  status = 'Open';
  dueOnly = false;
  draft: any = this.blankDraft();
  edit: any = { status: 'New', assignedTo: '', nextFollowUpOn: '' };
  note: any = { action: 'Call', text: '' };

  constructor(private api: ApiService, private session: PlatformSessionService, private ui: PlatformUiService) {}

  ngOnInit() { this.load(); }

  label(s: string | null | undefined) { return s ? (STATUS_LABEL[s] || s) : ''; }

  overdue(l: any) {
    return !!l.nextFollowUpOn && l.status !== 'Won' && l.status !== 'Lost' && l.nextFollowUpOn < new Date().toISOString().slice(0, 10);
  }

  private blankDraft() {
    return { contactName: '', schoolName: '', phone: '', email: '', studentCount: null, source: 'Phone', notes: '' };
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    const token = this.session.token()!;
    this.api.getPlatformLeads(token, { status: this.status, search: this.search.trim(), dueOnly: this.dueOnly }).subscribe({
      next: rows => { this.leads.set(rows || []); this.loading.set(false); },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Leads could not be loaded.')); }
    });
    this.api.getPlatformLeadStats(token).subscribe({ next: s => this.stats.set(s), error: () => this.stats.set(null) });
  }

  open(l: any) {
    this.api.getPlatformLead(this.session.token()!, l.id).subscribe({
      next: d => this.show(d),
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Could not open this lead.'), 'err')
    });
  }

  private show(d: any) {
    this.selected.set(d);
    this.edit = { status: d.lead.status, assignedTo: d.lead.assignedTo || '', nextFollowUpOn: d.lead.nextFollowUpOn || '' };
    this.note = { action: 'Call', text: '' };
  }

  private reload(id: string) {
    this.api.getPlatformLead(this.session.token()!, id).subscribe({ next: d => this.show(d) });
    this.load();
  }

  create() {
    this.saving.set(true);
    const body = { ...this.draft, studentCount: this.draft.studentCount === null || this.draft.studentCount === '' ? null : Number(this.draft.studentCount) };
    this.api.createPlatformLead(this.session.token()!, body).subscribe({
      next: lead => { this.saving.set(false); this.ui.toast('Lead added.'); this.draft = this.blankDraft(); this.showAdd.set(false); this.load(); this.open(lead); },
      error: err => { this.saving.set(false); this.ui.toast(this.ui.errorMessage(err, 'Could not save the lead.'), 'err'); }
    });
  }

  saveChanges() {
    const d = this.selected();
    if (!d) return;
    this.saving.set(true);
    const body = { status: this.edit.status, assignedTo: this.edit.assignedTo || '', nextFollowUpOn: this.edit.nextFollowUpOn || null, clearFollowUp: false };
    this.api.updatePlatformLead(this.session.token()!, d.lead.id, body).subscribe({
      next: () => { this.saving.set(false); this.ui.toast('Lead updated.'); this.reload(d.lead.id); },
      error: err => { this.saving.set(false); this.ui.toast(this.ui.errorMessage(err, 'Could not update the lead.'), 'err'); }
    });
  }

  clearFollowUp() {
    const d = this.selected();
    if (!d) return;
    this.saving.set(true);
    this.api.updatePlatformLead(this.session.token()!, d.lead.id, { clearFollowUp: true }).subscribe({
      next: () => { this.saving.set(false); this.ui.toast('Follow-up cleared.'); this.reload(d.lead.id); },
      error: err => { this.saving.set(false); this.ui.toast(this.ui.errorMessage(err, 'Could not update the lead.'), 'err'); }
    });
  }

  addNote() {
    const d = this.selected();
    if (!d || !this.note.text.trim()) return;
    this.saving.set(true);
    this.api.addPlatformLeadNote(this.session.token()!, d.lead.id, { note: this.note.text, action: this.note.action }).subscribe({
      next: () => { this.saving.set(false); this.ui.toast('Note added.'); this.reload(d.lead.id); },
      error: err => { this.saving.set(false); this.ui.toast(this.ui.errorMessage(err, 'Could not add the note.'), 'err'); }
    });
  }
}
