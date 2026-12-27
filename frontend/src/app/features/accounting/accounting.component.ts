import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';

@Component({
  selector: 'app-accounting',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="accounting-page">
      <header><div><span>ACCOUNTS & FINANCE</span><h1>Accounting ledger</h1></div></header>
      @if (error()) { <div class="notice error">{{ error() }}</div> }
      @if (success()) { <div class="notice success">{{ success() }}</div> }
      <div class="workspace">
        <section class="panel">
          <h2>Chart of accounts</h2>
          @if (loading()) { <p class="muted" aria-busy="true">Loading accounts…</p> }
          @else if (!accounts().length) { <p class="muted">No accounts yet. Create the first one below.</p> }
          <div class="table-scroll"><table><thead><tr><th>Code</th><th>Name</th><th>Type</th><th>Status</th></tr></thead>
            <tbody>@for (account of accounts(); track account.id) { <tr><td>{{ account.code }}</td><td>{{ account.name }}</td><td>{{ account.accountType }}</td><td>{{ account.isActive ? 'Active' : 'Inactive' }}</td></tr> }</tbody>
          </table></div>
          <form class="compact" (ngSubmit)="createAccount()">
            <input [(ngModel)]="accountDraft.code" name="accountCode" placeholder="Code" required />
            <input [(ngModel)]="accountDraft.name" name="accountName" placeholder="Account name" required />
            <select [(ngModel)]="accountDraft.accountType" name="accountType"><option>Asset</option><option>Liability</option><option>Equity</option><option>Income</option><option>Expense</option></select>
            <button>Create</button>
          </form>
        </section>
        <section class="panel">
          <h2>Trial balance</h2>
          @if (loading()) { <p class="muted" aria-busy="true">Loading trial balance…</p> }
          @else if (!trial().length) { <p class="muted">No posted journal activity.</p> }
          @for (row of trial(); track row.accountId) {
            <article class="balance-row"><div><strong>{{ row.code }} · {{ row.name }}</strong><small>{{ row.accountType }}</small></div><span>{{ row.debitBalance || row.creditBalance | number:'1.2-2' }}</span></article>
          }
        </section>
      </div>
      <section class="panel journal-panel">
        <h2>Post journal entry</h2>
        <form (ngSubmit)="postJournal()">
          <label>Date<input type="date" [(ngModel)]="journalDraft.entryDate" name="entryDate" required /></label>
          <label>Description<input [(ngModel)]="journalDraft.description" name="description" required /></label>
          <div class="lines">
            @for (line of journalDraft.lines; track $index) {
              <select [(ngModel)]="line.accountId" [name]="'account'+$index"><option value="">Select account</option>@for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.code }} · {{ account.name }}</option> }</select>
              <input type="number" [(ngModel)]="line.debit" [name]="'debit'+$index" min="0" step="0.01" placeholder="Debit" />
              <input type="number" [(ngModel)]="line.credit" [name]="'credit'+$index" min="0" step="0.01" placeholder="Credit" />
              <input [(ngModel)]="line.memo" [name]="'memo'+$index" placeholder="Memo" />
            }
          </div>
          <div class="actions"><button type="button" class="secondary" (click)="addLine()">Add line</button><button [disabled]="busy()">Post balanced entry</button></div>
        </form>
      </section>
    </section>
  `,
  styles: [`
    .table-scroll { overflow-x: auto; }
    :host{display:block}.accounting-page{max-width:1500px;margin:auto}header{padding:22px;border:1px solid var(--edu-line,#e5eaf3);border-radius:18px;background:var(--edu-surface,#fff)}header span,.muted{color:var(--edu-muted,#758197);font-size:11px}h1,h2{margin:6px 0}.workspace{display:grid;grid-template-columns:1.5fr .7fr;gap:14px;margin-top:14px}.panel{border:1px solid var(--edu-line,#e5eaf3);border-radius:16px;background:var(--edu-surface,#fff);padding:16px}.journal-panel{margin-top:14px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:10px;border-bottom:1px solid var(--edu-line,#edf0f5);text-align:left}.compact{display:grid;grid-template-columns:100px 1fr 150px auto;gap:8px;margin-top:12px}label{display:grid;gap:6px;font-size:12px;font-weight:700}.journal-panel form>label{display:inline-grid;width:calc(50% - 8px);margin-right:8px}.lines{display:grid;grid-template-columns:1.5fr .6fr .6fr 1fr;gap:8px;margin:12px 0}.actions{display:flex;gap:8px}.balance-row{display:flex;justify-content:space-between;border-top:1px solid var(--edu-line,#edf0f5);padding:10px 0}.balance-row div{display:grid}.balance-row small{color:var(--edu-muted,#758197)}input,select{box-sizing:border-box;width:100%;border:1px solid var(--edu-line,#dfe5ef);border-radius:9px;padding:10px;background:var(--edu-bg,#f8fafc)}button{border:0;border-radius:9px;padding:10px 13px;background:var(--primary,#5865e8);color:#fff;font-weight:750}.secondary{background:#edf0f5;color:#4e5a70}.notice{margin:10px 0;padding:10px;border-radius:10px}.error{background:#fff0f0;color:#a33}.success{background:#e9f7ef;color:#19734b}@media(max-width:900px){.workspace{grid-template-columns:1fr}.compact{grid-template-columns:1fr}.lines{grid-template-columns:1fr}.journal-panel form>label{display:grid;width:100%;margin:8px 0}}
  `]
})
export class AccountingComponent implements OnInit {
  accounts = signal<any[]>([]);
  trial = signal<any[]>([]);
  error = signal('');
  success = signal('');
  busy = signal(false);
  loading = signal(true);
  accountDraft = { code: '', name: '', accountType: 'Expense', isActive: true };
  journalDraft: any = { entryDate: new Date().toISOString().substring(0, 10), description: '', lines: [
    { accountId: '', debit: 0, credit: 0, memo: '' },
    { accountId: '', debit: 0, credit: 0, memo: '' }
  ] };

  constructor(private ctx: SchoolContextService, private api: ApiService) {}
  ngOnInit() { this.load(); }
  load() {
    if (!this.ctx.schoolId) { this.loading.set(false); this.error.set('Select a school before using accounting.'); return; }
    this.loading.set(true);
    let pending = 2;
    const done = () => { if (--pending <= 0) this.loading.set(false); };
    this.api.getAccountingAccounts(this.ctx.schoolId).subscribe({
      next: rows => { this.accounts.set(rows ?? []); done(); },
      error: () => { this.error.set('Could not load accounts.'); done(); }
    });
    this.api.getAccountingTrialBalance(this.ctx.schoolId).subscribe({
      next: rows => { this.trial.set(rows ?? []); done(); },
      error: () => { this.error.set('Could not load the trial balance.'); done(); }
    });
  }
  createAccount() {
    this.api.createAccountingAccount(this.ctx.schoolId!, this.accountDraft).subscribe({
      next: () => { this.success.set('Account created.'); this.accountDraft = { code: '', name: '', accountType: 'Expense', isActive: true }; this.load(); },
      error: err => this.error.set(err?.error?.error || 'Account could not be created.')
    });
  }
  addLine() { this.journalDraft.lines.push({ accountId: '', debit: 0, credit: 0, memo: '' }); }
  postJournal() {
    this.busy.set(true); this.error.set('');
    this.api.createAccountingJournal(this.ctx.schoolId!, this.journalDraft).subscribe({
      next: () => { this.busy.set(false); this.success.set('Journal entry posted.'); this.journalDraft.description = ''; this.load(); },
      error: err => { this.busy.set(false); this.error.set(err?.error?.error || 'Journal entry could not be posted.'); }
    });
  }
}
