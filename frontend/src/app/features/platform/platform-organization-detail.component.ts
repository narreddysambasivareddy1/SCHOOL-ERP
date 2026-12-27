import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-organization-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <a class="platform-link" routerLink="/platform/organizations">All organizations</a>
    @if (loading()) { <div class="platform-loading">Loading organization…</div> }
    @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
    @if (inviteUrl) { <div class="platform-note">Invitation link for the new administrator: {{ inviteUrl }}</div> }
    @if (org(); as item) {
      <header class="platform-page-head">
        <div>
          <div class="platform-kicker">{{ item.code }}</div>
          <h1>{{ item.name }}</h1>
          <p>{{ item.slug }} · created {{ item.createdAt | date:'mediumDate' }}</p>
        </div>
        <div class="platform-actions">
          <span class="platform-pill" [class.off]="!item.isActive">{{ item.isActive ? 'Active' : 'Suspended' }}</span>
          <button class="platform-btn" [class.danger]="item.isActive" type="button" (click)="toggle()">{{ item.isActive ? 'Suspend' : 'Reactivate' }}</button>
        </div>
      </header>
      <div class="platform-metrics">
        <article class="platform-surface platform-metric"><span>Schools</span><strong>{{ item.usage.schools }}</strong></article>
        <article class="platform-surface platform-metric"><span>Campuses</span><strong>{{ item.usage.campuses }}</strong></article>
        <article class="platform-surface platform-metric"><span>Users</span><strong>{{ item.usage.users }}</strong></article>
        <article class="platform-surface platform-metric"><span>Students</span><strong>{{ item.usage.students }}</strong></article>
      </div>
      <div class="platform-grid-2">
        <form class="platform-surface" (ngSubmit)="save()">
          <h2>Organization profile</h2>
          <label class="platform-field">Name<input [(ngModel)]="name" name="name" required /></label>
          <button class="platform-btn" type="submit">Save changes</button>
        </form>
        <section class="platform-surface">
          <h2>Subscription</h2>
          @if (item.subscription) {
            <p><strong>{{ item.subscription.plan?.name }}</strong> · {{ item.subscription.status }}</p>
            <p>{{ item.subscription.startsAt | date:'mediumDate' }} – {{ item.subscription.expiresAt ? (item.subscription.expiresAt | date:'mediumDate') : 'No expiry' }}</p>
            <p>Students {{ item.subscription.plan?.maxStudents || 'Unlimited' }} · Users {{ item.subscription.plan?.maxUsers || 'Unlimited' }} · Schools {{ item.subscription.plan?.maxSchools || 'Unlimited' }} · Campuses {{ item.subscription.plan?.maxCampuses || 'Unlimited' }}</p>
            <p>{{ item.subscription.notes }}</p>
          } @else { <div class="platform-empty">No subscription has been assigned.</div> }
        </section>
      </div>
      <section class="platform-surface" style="margin-top:14px">
        <h2>Schools</h2>
        <form class="platform-toolbar" (ngSubmit)="addSchool()">
          <input [(ngModel)]="schoolName" name="schoolName" placeholder="New school name" required aria-label="New school name" />
          <button class="platform-btn" type="submit">Add school</button>
        </form>
        @if (!item.schools.length) { <div class="platform-empty">No schools yet.</div> }
        <table class="platform-table" *ngIf="item.schools.length">
          <thead><tr><th>School</th><th>Campuses</th><th>Students</th><th></th></tr></thead>
          <tbody>
            @for (school of item.schools; track school.id) {
              <tr>
                <td>
                  <form class="platform-actions" (ngSubmit)="renameSchool(school)">
                    <input [(ngModel)]="schoolEdits[school.id]" [name]="'school-' + school.id" aria-label="School name" required />
                    <button class="platform-btn ghost" type="submit">Save</button>
                  </form>
                  <div>{{ school.timeZone }} · {{ school.locale }} · {{ school.currency }}</div>
                </td>
                <td>{{ school.campusCount }}</td>
                <td>{{ school.studentCount }}</td>
                <td>
                  <form class="platform-actions" (ngSubmit)="addCampus(school)">
                    <input [(ngModel)]="campusNames[school.id]" [name]="'campus-' + school.id" placeholder="New campus" aria-label="New campus name" />
                    <button class="platform-btn ghost" type="submit">Add campus</button>
                  </form>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </section>
      <section class="platform-surface" style="margin-top:14px">
        <h2>Administrator invitations</h2>
        @if (!item.invitations.length) { <div class="platform-empty">No invitations yet.</div> }
        @for (invite of item.invitations; track invite.id) {
          <p>{{ invite.email }} · {{ invite.roleName }} · <span class="platform-pill" [class.wait]="invite.status === 'Pending'" [class.off]="invite.status === 'Expired'">{{ invite.status }}</span>
            @if (invite.status !== 'Accepted') { <button class="platform-btn ghost" type="button" (click)="resend(invite)">Resend</button> }
          </p>
        }
        @if (latestInvite()) { <div class="platform-note">Latest invitation link: {{ latestInvite() }}</div> }
      </section>
    }
  `
})
export class PlatformOrganizationDetailComponent implements OnInit {
  org = signal<any>(null);
  loading = signal(true);
  error = signal('');
  name = '';
  schoolName = '';
  campusNames: Record<string, string> = {};
  schoolEdits: Record<string, string> = {};
  latestInvite = signal('');
  inviteUrl = history.state?.inviteUrl || '';
  private id = '';

  constructor(private route: ActivatedRoute, private api: ApiService, private session: PlatformSessionService, private ui: PlatformUiService) {}

  ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id') || '';
    this.load();
  }

  load() {
    this.loading.set(true);
    this.api.getPlatformOrganization(this.session.token()!, this.id).subscribe({
      next: org => {
        this.org.set(org);
        this.name = org.name;
        this.schoolEdits = Object.fromEntries((org.schools || []).map((school: any) => [school.id, school.name]));
        this.loading.set(false);
      },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Organization could not be loaded.')); }
    });
  }

  save() {
    const item = this.org();
    this.api.updatePlatformOrganization(this.session.token()!, this.id, { name: this.name, isActive: item.isActive }).subscribe({
      next: () => { this.ui.toast('Organization updated.'); this.load(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Update failed.'), 'err')
    });
  }

  async toggle() {
    const item = this.org();
    const ok = await this.ui.ask(item.isActive ? 'Suspend organization?' : 'Reactivate organization?', item.name, item.isActive ? 'Suspend' : 'Reactivate', item.isActive);
    if (!ok) return;
    const request = item.isActive
      ? this.api.suspendPlatformOrganization(this.session.token()!, this.id)
      : this.api.activatePlatformOrganization(this.session.token()!, this.id);
    request.subscribe({
      next: () => { this.ui.toast(item.isActive ? 'Organization suspended.' : 'Organization reactivated.'); this.load(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Status could not be changed.'), 'err')
    });
  }

  addSchool() {
    this.api.createPlatformSchool(this.session.token()!, this.id, { name: this.schoolName, timeZone: 'Asia/Kolkata', locale: 'en-IN', currency: 'INR' }).subscribe({
      next: () => { this.schoolName = ''; this.ui.toast('School created.'); this.load(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'School could not be created.'), 'err')
    });
  }

  renameSchool(school: any) {
    const name = (this.schoolEdits[school.id] || '').trim();
    if (!name) return;
    this.api.updatePlatformSchool(this.session.token()!, this.id, school.id, {
      name, primaryColor: school.primaryColor, timeZone: school.timeZone, locale: school.locale, currency: school.currency
    }).subscribe({
      next: () => { this.ui.toast('School updated.'); this.load(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'School could not be updated.'), 'err')
    });
  }

  addCampus(school: any) {
    const name = (this.campusNames[school.id] || '').trim();
    if (!name) return;
    this.api.createPlatformCampus(this.session.token()!, this.id, school.id, { name }).subscribe({
      next: () => { this.campusNames[school.id] = ''; this.ui.toast('Campus created.'); this.load(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Campus could not be created.'), 'err')
    });
  }

  resend(invite: any) {
    this.api.resendPlatformInvitation(this.session.token()!, this.id, invite.id).subscribe({
      next: res => { this.latestInvite.set(res.inviteUrl); this.ui.toast('Invitation resent.'); this.load(); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Invitation could not be resent.'), 'err')
    });
  }
}
