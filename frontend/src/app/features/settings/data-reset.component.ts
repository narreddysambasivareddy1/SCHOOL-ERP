import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/auth/auth.service';

/** Danger zone: take a backup, then clear sample data. Shown to school and organization admins only. */
@Component({
  selector: 'app-data-reset',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (auth.user()?.roles?.includes('SchoolAdmin') || auth.user()?.roles?.includes('OrganizationAdmin')) {
      <section class="danger">
        <h2><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> Demo and data reset</h2>
        <p class="lead">Wipe the sample data so you can show the system fresh, or clear it before loading a real school. A database backup is always taken first. If the backup fails, nothing is changed.</p>

        @if (loading()) {
          <p class="muted">Checking…</p>
        } @else if (loadError()) {
          <div class="alert" role="alert">{{ loadError() }}</div>
        } @else {
         @if (status(); as s) {
          @if (!s.enabled) {
            <div class="alert" role="status">
              <strong>Switched off on this server.</strong> To allow it, add the line <code>ALLOW_DATA_RESET=true</code> to the <code>.env</code> file, then run <code>docker compose up -d api</code>. Keep it off on a live school.
            </div>
          } @else if (!s.singleOrganization) {
            <div class="alert" role="status">This database holds more than one organization, so a reset is refused to protect the other customers' data.</div>
          } @else {
            <div class="modes">
              <label class="mode ok-mode" [class.on]="mode === 'sample'">
                <input type="radio" name="mode" value="sample" [(ngModel)]="mode" (ngModelChange)="confirm = ''" />
                <span><strong>Add the sample school (Nursery to Class 10)</strong>
                  <small>Adds invented demo data next to what you already have: classes, students, guardians, staff, attendance, timetable, homework, exams and marks, fees and payments, payroll, library, inventory, transport, enquiries, leave, calendar and website pages. Nothing is deleted. Sample students and staff have codes starting SMP-.</small></span>
              </label>
              <label class="mode" [class.on]="mode === 'demo'">
                <input type="radio" name="mode" value="demo" [(ngModel)]="mode" (ngModelChange)="confirm = ''" />
                <span><strong>Reset to fresh sample data</strong>
                  <small>Deletes everything, including schools, users and any password you changed, and loads the standard demo school again. Demo logins return to Admin&#64;1234. You are signed out.</small></span>
              </label>
              <label class="mode" [class.on]="mode === 'empty'">
                <input type="radio" name="mode" value="empty" [(ngModel)]="mode" (ngModelChange)="confirm = ''" />
                <span><strong>Clear all school data</strong>
                  <small>Deletes students, staff, classes, fees, attendance, exams, messages and all other records. Keeps the school, branches, academic years, integration keys and administrator logins. Ready for a real import.</small></span>
              </label>
            </div>

            <label class="confirm">Type <code>{{ phrase(s) }}</code> to confirm
              <input type="text" [(ngModel)]="confirm" name="confirm" autocomplete="off" />
            </label>
            <button type="button" class="go" (click)="run(s)" [disabled]="busy() || confirm.trim() !== phrase(s)">
              {{ busy() ? 'Taking backup and working…' : (mode === 'sample' ? 'Back up, then add sample school' : mode === 'demo' ? 'Back up, then reset to sample data' : 'Back up, then clear all data') }}
            </button>
            @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }
            @if (done()) { <div class="ok" role="status">{{ done() }}</div> }
          }

          @if (s.backups.length) {
            <h3>Recent backups</h3>
            <ul class="backups">
              @for (b of s.backups; track b.name) {
                <li><span>{{ b.name }} <small>{{ (b.sizeBytes / 1024 / 1024) | number:'1.1-1' }} MB</small></span>
                  <button type="button" class="ghost" (click)="download(b.name)">Download</button></li>
              }
            </ul>
            <p class="muted">Backups stay on the server. Download one and keep it somewhere safe. To restore, see docs/DEPLOYMENT-CASES.md.</p>
          }
         }
        }
      </section>
    }
  `,
  styles: [`
    .danger { margin-top: 24px; padding: 18px; border: 1px solid #fecaca; border-left: 5px solid #dc2626; border-radius: 14px; background: var(--surface); }
    h2 { margin: 0 0 6px; font-size: 18px; color: #b91c1c; display: flex; gap: 8px; align-items: center; }
    h3 { margin: 18px 0 8px; font-size: 14px; }
    .lead, .muted { color: var(--muted); font-size: 13px; margin: 0 0 12px; }
    .modes { display: grid; gap: 10px; margin-bottom: 14px; }
    .mode { display: flex; gap: 10px; align-items: flex-start; padding: 12px; border: 1px solid var(--line); border-radius: 12px; cursor: pointer; }
    .mode.on { border-color: #dc2626; background: #fef2f2; }
    .mode.ok-mode.on { border-color: #059669; background: #ecfdf5; }
    .mode small { display: block; color: var(--muted); font-weight: 400; margin-top: 2px; }
    .confirm { display: grid; gap: 6px; font-size: 13px; font-weight: 650; max-width: 360px; margin-bottom: 12px; }
    .confirm input { font: inherit; height: 40px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; }
    code { background: var(--primary-soft); padding: 1px 6px; border-radius: 6px; font-size: 12px; }
    .go { height: 40px; padding: 0 16px; border: 0; border-radius: 10px; background: #dc2626; color: #fff; font-weight: 700; cursor: pointer; }
    .go:disabled { opacity: .45; cursor: not-allowed; }
    .ghost { height: 34px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .alert { background: var(--warn-soft); color: var(--warn); padding: 10px 14px; border-radius: 10px; margin: 10px 0; font-size: 13px; }
    .ok { background: var(--success-soft); color: var(--success); padding: 10px 14px; border-radius: 10px; margin: 10px 0; font-size: 13px; font-weight: 650; }
    .backups { list-style: none; padding: 0; margin: 0 0 8px; display: grid; gap: 6px; }
    .backups li { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; font-size: 13px; }
    .backups small { color: var(--muted); margin-left: 6px; }
  `]
})
export class DataResetComponent implements OnInit {
  status = signal<any | null>(null);
  loading = signal(true);
  loadError = signal<string | null>(null);
  busy = signal(false);
  error = signal<string | null>(null);
  done = signal<string | null>(null);
  mode: 'sample' | 'demo' | 'empty' = 'sample';
  confirm = '';

  constructor(private api: ApiService, public auth: AuthService) {}

  ngOnInit() { this.load(); }

  phrase(s: any): string { return this.mode === 'sample' ? s.samplePhrase : this.mode === 'demo' ? s.demoPhrase : s.emptyPhrase; }

  load() {
    this.loading.set(true);
    this.api.getMaintenanceStatus().subscribe({
      next: s => { this.status.set(s); this.loading.set(false); },
      error: () => { this.loading.set(false); this.loadError.set('Could not check the reset status.'); }
    });
  }

  run(s: any) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.done.set(null);
    const call = this.mode === 'sample'
      ? this.api.loadSampleSchool({ confirm: this.confirm.trim() })
      : this.api.resetData({ mode: this.mode, confirm: this.confirm.trim() });
    call.subscribe({
      next: res => {
        this.busy.set(false);
        this.confirm = '';
        this.done.set(`${res.message} Backup saved as ${res.backup}.`);
        if (res.logout) { setTimeout(() => this.auth.logout(), 2500); } else { this.load(); }
      },
      error: e => {
        this.busy.set(false);
        const b = e?.error?.backup ? ` A backup was saved as ${e.error.backup}.` : '';
        this.error.set((e?.error?.error || 'The reset could not be completed.') + b);
        this.load();
      }
    });
  }

  download(name: string) {
    this.api.downloadBackup(name).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
      },
      error: () => this.error.set('Could not download the backup.')
    });
  }
}
