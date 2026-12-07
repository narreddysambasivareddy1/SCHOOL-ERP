import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';

interface CampusRow {
  id: string;
  name: string;
  address: string | null;
  isActive: boolean;
}
interface SchoolRow {
  id: string;
  name: string;
  primaryColor: string | null;
  campusCount: number;
  studentCount: number;
  staffCount: number;
}

@Component({
  selector: 'app-organization-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="org-page">
      <header class="hero">
        <div>
          <div class="eyebrow">ORGANIZATION ADMINISTRATION</div>
          <h1>Schools & campuses</h1>
          <p>Manage campus locations within {{ ctx.context()?.schoolName || 'your school' }}.</p>
        </div>
        <div class="hero-mark"><i class="pi pi-sitemap"></i></div>
      </header>

      <div class="summary-grid">
        <article class="summary-card"><span>Total campuses</span><strong>{{ campuses().length }}</strong><small>Registered locations</small></article>
        <article class="summary-card"><span>Active campuses</span><strong>{{ activeCount() }}</strong><small>Available for operations</small></article>
        <article class="summary-card"><span>Inactive campuses</span><strong>{{ campuses().length - activeCount() }}</strong><small>Not available for new activity</small></article>
      </div>

      @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }
      @if (success()) { <div class="notice success" role="status">{{ success() }}</div> }

      <section class="panel school-panel">
        <div class="panel-head">
          <div><span class="eyebrow">ORGANIZATION DIRECTORY</span><h2>Schools</h2><p>Manage every school in this organization.</p></div>
          <button class="primary" type="button" (click)="startNewSchool()"><i class="pi pi-plus"></i> Add school</button>
        </div>
        @if (editingSchool()) {
          <form class="school-form" (ngSubmit)="saveSchool()">
            <input name="schoolName" [(ngModel)]="schoolDraft.name" required placeholder="School name" />
            <input name="schoolColor" [(ngModel)]="schoolDraft.primaryColor" placeholder="Primary colour" />
            <button class="primary" type="submit">{{ schoolDraft.id ? 'Save school' : 'Create school' }}</button>
            <button class="secondary" type="button" (click)="editingSchool.set(false)">Cancel</button>
          </form>
        }
        <div class="table-wrap">
          <table>
            <thead><tr><th>School</th><th>Campuses</th><th>Students</th><th>Staff</th><th></th></tr></thead>
            <tbody>
              @for (school of schools(); track school.id) {
                <tr><td><strong>{{ school.name }}</strong></td><td>{{ school.campusCount }}</td><td>{{ school.studentCount }}</td><td>{{ school.staffCount }}</td>
                  <td><button type="button" class="text-button" (click)="editSchool(school)">Edit</button></td></tr>
              } @empty { <tr><td colspan="5">No schools have been created.</td></tr> }
            </tbody>
          </table>
        </div>
      </section>
      <section class="panel invitation-panel">
        <div class="panel-head">
          <div><span class="eyebrow">SECURE ACCESS</span><h2>Invitations</h2><p>Invite users with scoped roles. Invitations expire and can be accepted once.</p></div>
        </div>
        <form class="school-form" (ngSubmit)="sendInvitation()">
          <input [(ngModel)]="invitationDraft.email" name="inviteEmail" type="email" required placeholder="Email address" />
          <input [(ngModel)]="invitationDraft.firstName" name="inviteFirstName" placeholder="First name" />
          <input [(ngModel)]="invitationDraft.lastName" name="inviteLastName" placeholder="Last name" />
          <select [(ngModel)]="invitationDraft.roleName" name="inviteRole">
            <option value="SchoolAdmin">School Admin</option>
            <option value="CampusAdmin">Campus Admin</option>
            <option value="Teacher">Teacher</option>
            <option value="Accountant">Accountant</option>
            <option value="HRManager">HR Manager</option>
          </select>
          <button class="primary" type="submit" [disabled]="saving()">Send invitation</button>
        </form>
        @for (invite of invitations(); track invite.id) {
          <div class="invite-row"><div><strong>{{ invite.email }}</strong><small>{{ invite.roleName }} · {{ invite.status }}</small></div><span>{{ invite.expiresAt | date:'medium' }}</span></div>
        } @empty { <p class="helper">No invitations exist.</p> }
      </section>

      <div class="workspace">
        <section class="panel campus-panel">
          <div class="panel-head">
            <div><span class="eyebrow">LOCATION DIRECTORY</span><h2>Campus directory</h2><p>Campus records are scoped to the selected school.</p></div>
            <button class="primary" type="button" (click)="startNew()"><i class="pi pi-plus"></i> Add campus</button>
          </div>

          @if (loading()) {
            <div class="empty"><i class="pi pi-spin pi-spinner"></i><span>Loading campus records…</span></div>
          } @else if (!campuses().length) {
            <div class="empty"><i class="pi pi-building"></i><strong>No campuses added yet</strong><span>Add the first campus location to organize school operations.</span></div>
          } @else {
            <div class="table-wrap">
              <table>
                <thead><tr><th>Campus</th><th>Address</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  @for (campus of campuses(); track campus.id) {
                    <tr>
                      <td><div class="campus-name"><span class="campus-icon"><i class="pi pi-building"></i></span><strong>{{ campus.name }}</strong></div></td>
                      <td>{{ campus.address || '—' }}</td>
                      <td><span class="status" [class.inactive]="!campus.isActive">{{ campus.isActive ? 'Active' : 'Inactive' }}</span></td>
                      <td class="actions"><button type="button" class="text-button" (click)="edit(campus)">Edit</button></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>

        <aside class="panel editor">
          <div class="eyebrow">{{ editingId() ? 'UPDATE LOCATION' : 'NEW LOCATION' }}</div>
          <h2>{{ editingId() ? 'Edit campus' : 'Create a campus' }}</h2>
          <p class="helper">Enter the campus identity and location details. You can deactivate a campus without deleting its records.</p>
          <form (ngSubmit)="save()">
            <label>Campus name <input name="campusName" [(ngModel)]="draft.name" required maxlength="120" placeholder="e.g. North Campus" /></label>
            <label>Address <textarea name="campusAddress" [(ngModel)]="draft.address" rows="4" maxlength="500" placeholder="Street, area, city"></textarea></label>
            <label class="check"><input type="checkbox" name="isActive" [(ngModel)]="draft.isActive" /> Campus is active</label>
            <button class="primary save" type="submit" [disabled]="saving() || !draft.name.trim()">
              {{ saving() ? 'Saving…' : editingId() ? 'Save changes' : 'Create campus' }}
            </button>
            @if (editingId()) { <button class="secondary" type="button" (click)="startNew()">Cancel editing</button> }
          </form>
          <div class="scope-note"><i class="pi pi-shield"></i><span>Changes are restricted to this school and require an authorized leadership account.</span></div>
        </aside>
      </div>
    </section>
  `,
  styles: [`
    :host { display:block; color:var(--edu-ink,var(--ink)); }
    .org-page { max-width:1500px; margin:0 auto; }
    .hero { display:flex; justify-content:space-between; align-items:center; gap:20px; padding:26px 30px; border:1px solid var(--edu-line,var(--line)); border-radius:22px; background:linear-gradient(120deg,var(--edu-surface,#fff),var(--edu-primary-soft,#f1f0ff)); }
    .eyebrow { color:var(--primary); font-size:10px; font-weight:800; letter-spacing:.14em; }
    h1 { margin:7px 0; font-size:clamp(25px,3vw,34px); letter-spacing:-.04em; }
    .hero p,.panel-head p,.helper { margin:0; color:var(--edu-muted,var(--muted)); font-size:13px; }
    .hero-mark { display:grid; place-items:center; width:62px; height:62px; border-radius:18px; background:var(--edu-primary-soft,#efefff); color:var(--primary); font-size:25px; }
    .summary-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px; margin:18px 0; }
    .summary-card,.panel { border:1px solid var(--edu-line,var(--line)); border-radius:18px; background:var(--edu-surface,var(--surface)); box-shadow:0 8px 24px rgba(30,45,80,.035); }
    .summary-card { padding:17px 20px; display:grid; gap:5px; }
    .summary-card span,.summary-card small { color:var(--edu-muted,var(--muted)); font-size:12px; }
    .summary-card strong { font-size:27px; letter-spacing:-.04em; }
    .workspace { display:grid; grid-template-columns:minmax(0,1.7fr) minmax(290px,.8fr); gap:16px; align-items:start; }
    .school-panel { margin-bottom:16px; }
    .invitation-panel { margin-bottom:16px; }
    .invitation-panel select { min-height:40px; border:1px solid var(--edu-line,var(--line)); border-radius:10px; padding:0 10px; background:var(--edu-bg,var(--bg)); color:var(--edu-ink,var(--ink)); }
    .invite-row { display:flex; justify-content:space-between; align-items:center; gap:12px; border-top:1px solid var(--edu-line,var(--line)); padding:12px 0; font-size:12px; }
    .invite-row div { display:grid; } .invite-row small { color:var(--edu-muted,var(--muted)); margin-top:3px; } .invite-row span { color:var(--edu-muted,var(--muted)); }
    .school-form { display:grid; grid-template-columns:1fr 180px auto auto; gap:10px; margin:0 0 14px; }
    .school-form input { min-height:40px; box-sizing:border-box; border:1px solid var(--edu-line,var(--line)); border-radius:10px; padding:0 12px; background:var(--edu-bg,var(--bg)); color:var(--edu-ink,var(--ink)); }
    .panel { padding:22px; min-width:0; }
    .panel-head { display:flex; justify-content:space-between; align-items:center; gap:16px; margin-bottom:18px; }
    h2 { margin:5px 0 7px; font-size:19px; letter-spacing:-.025em; }
    .primary,.secondary { min-height:40px; padding:0 14px; border-radius:10px; font-weight:750; font-size:12px; cursor:pointer; }
    .primary { border:1px solid var(--primary); background:var(--primary); color:#fff; }
    .primary:disabled { opacity:.55; cursor:not-allowed; }
    .secondary { width:100%; margin-top:8px; border:1px solid var(--edu-line,var(--line)); background:transparent; color:var(--edu-ink,var(--ink)); }
    .table-wrap { overflow:auto; }
    table { width:100%; border-collapse:collapse; text-align:left; font-size:12px; }
    th { padding:11px 10px; color:var(--edu-muted,var(--muted)); font-size:10px; letter-spacing:.08em; text-transform:uppercase; border-bottom:1px solid var(--edu-line,var(--line)); }
    td { padding:14px 10px; border-bottom:1px solid var(--edu-line,var(--line)); color:var(--edu-ink,var(--ink)); }
    tr:last-child td { border-bottom:0; }
    .campus-name { display:flex; align-items:center; gap:10px; }
    .campus-icon { display:grid; place-items:center; width:34px; height:34px; border-radius:10px; background:var(--edu-primary-soft,#efefff); color:var(--primary); }
    .status { display:inline-flex; padding:5px 9px; border-radius:20px; background:#e8f7ef; color:#18794e; font-size:10px; font-weight:800; }
    .status.inactive { background:#f1f2f5; color:#70798a; }
    .text-button { border:0; background:transparent; color:var(--primary); cursor:pointer; font-weight:750; }
    .editor form { display:grid; gap:14px; margin-top:18px; }
    label { display:grid; gap:7px; color:var(--edu-ink,var(--ink)); font-size:12px; font-weight:700; }
    input:not([type=checkbox]),textarea { width:100%; box-sizing:border-box; border:1px solid var(--edu-line,var(--line)); border-radius:10px; padding:11px 12px; background:var(--edu-bg,var(--bg)); color:var(--edu-ink,var(--ink)); font:inherit; font-size:13px; outline-color:var(--primary); }
    .check { display:flex; align-items:center; gap:9px; font-weight:600; }
    .check input { accent-color:var(--primary); }
    .save { width:100%; }
    .scope-note { display:flex; gap:9px; margin-top:20px; padding:12px; border-radius:12px; background:var(--edu-primary-soft,#f2f1ff); color:var(--edu-muted,var(--muted)); font-size:11px; line-height:1.5; }
    .scope-note i { color:var(--primary); }
    .empty { display:flex; min-height:180px; flex-direction:column; justify-content:center; align-items:center; gap:9px; color:var(--edu-muted,var(--muted)); font-size:12px; text-align:center; }
    .empty i { color:var(--primary); font-size:24px; }
    .empty strong { color:var(--edu-ink,var(--ink)); font-size:14px; }
    .notice { margin:12px 0; padding:11px 14px; border-radius:10px; font-size:12px; }
    .notice.error { background:#fff0f0; color:#a52a2a; }
    .notice.success { background:#e8f7ef; color:#18794e; }
    @media(max-width:950px) { .workspace { grid-template-columns:1fr; } }
    @media(max-width:950px) { .school-form { grid-template-columns:1fr 1fr; } }
    @media(max-width:600px) { .hero { padding:20px; } .hero-mark { display:none; } .summary-grid { grid-template-columns:1fr; } .school-form { grid-template-columns:1fr; } .panel { padding:16px; } .panel-head { align-items:flex-start; flex-direction:column; } }
  `]
})
export class OrganizationAdminComponent implements OnInit {
  campuses = signal<CampusRow[]>([]);
  schools = signal<SchoolRow[]>([]);
  invitations = signal<any[]>([]);
  loading = signal(true);
  saving = signal(false);
  error = signal('');
  success = signal('');
  editingId = signal<string | null>(null);
  editingSchool = signal(false);
  schoolDraft: { id?: string; name: string; primaryColor: string } = { name: '', primaryColor: '' };
  invitationDraft = { email: '', firstName: '', lastName: '', roleName: 'SchoolAdmin', schoolId: null as string | null, campusId: null as string | null };
  draft = { name: '', address: '', isActive: true };

  activeCount() { return this.campuses().filter(c => c.isActive).length; }

  constructor(public ctx: SchoolContextService, private api: ApiService) {}

  ngOnInit() { this.load(); this.loadSchools(); this.loadInvitations(); }

  loadInvitations() {
    this.api.getOrganizationInvitations().subscribe({
      next: rows => this.invitations.set(rows ?? []),
      error: err => this.error.set(err?.error?.error || 'Could not load invitations.')
    });
  }
  sendInvitation() {
    if (!this.invitationDraft.email.trim()) return;
    this.saving.set(true);
    this.api.sendOrganizationInvitation(this.invitationDraft).subscribe({
      next: res => {
        this.saving.set(false);
        this.success.set(res?.emailSent ? 'Invitation email sent.' : 'Invitation created. No email provider is configured.');
        this.invitationDraft = { email: '', firstName: '', lastName: '', roleName: 'SchoolAdmin', schoolId: null, campusId: null };
        this.loadInvitations();
      },
      error: err => { this.saving.set(false); this.error.set(err?.error?.error || 'Invitation could not be created.'); }
    });
  }

  loadSchools() {
    this.api.getOrganizationSchools().subscribe({
      next: rows => this.schools.set(rows ?? []),
      error: err => this.error.set(err?.error?.error || 'Could not load schools.')
    });
  }
  startNewSchool() {
    this.editingSchool.set(true);
    this.schoolDraft = { name: '', primaryColor: '' };
  }
  editSchool(school: SchoolRow) {
    this.editingSchool.set(true);
    this.schoolDraft = { id: school.id, name: school.name, primaryColor: school.primaryColor || '' };
  }
  saveSchool() {
    const name = this.schoolDraft.name.trim();
    if (!name) return;
    const body = {
      name,
      primaryColor: this.schoolDraft.primaryColor || null,
      timeZone: 'Asia/Kolkata',
      locale: 'en-IN',
      currency: 'INR'
    };
    const request = this.schoolDraft.id
      ? this.api.updateOrganizationSchool(this.schoolDraft.id, body)
      : this.api.createOrganizationSchool(body);
    request.subscribe({
      next: () => { this.editingSchool.set(false); this.success.set(this.schoolDraft.id ? 'School updated.' : 'School created.'); this.loadSchools(); },
      error: err => this.error.set(err?.error?.error || 'School could not be saved.')
    });
  }

  load() {
    if (!this.ctx.schoolId) {
      this.loading.set(false);
      this.error.set('No school is selected. Sign in again and select a school.');
      return;
    }
    this.loading.set(true);
    this.api.getCampuses(this.ctx.schoolId).subscribe({
      next: rows => { this.campuses.set(rows ?? []); this.loading.set(false); },
      error: err => { this.error.set(err?.error?.error || 'Could not load campuses. Check your access and try again.'); this.loading.set(false); }
    });
  }

  startNew() {
    this.editingId.set(null);
    this.draft = { name: '', address: '', isActive: true };
    this.error.set('');
    this.success.set('');
  }

  edit(row: CampusRow) {
    this.editingId.set(row.id);
    this.draft = { name: row.name, address: row.address || '', isActive: row.isActive };
    this.error.set('');
    this.success.set('');
  }

  save() {
    const name = this.draft.name.trim();
    if (!name || !this.ctx.schoolId || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.success.set('');
    const body = { name, address: this.draft.address.trim() || null, isActive: this.draft.isActive };
    const id = this.editingId();
    const request = id
      ? this.api.updateCampus(this.ctx.schoolId, id, body)
      : this.api.createCampus(this.ctx.schoolId, body);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.success.set(id ? 'Campus details updated.' : 'Campus created successfully.');
        this.startNew();
        this.load();
      },
      error: err => {
        this.saving.set(false);
        this.error.set(err?.error?.error || 'Campus could not be saved. Please try again.');
      }
    });
  }
}
