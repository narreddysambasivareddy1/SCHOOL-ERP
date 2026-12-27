import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { PlatformSessionService } from './platform-session.service';
import { PlatformUiService } from './platform-ui.service';

@Component({
  selector: 'app-platform-campuses',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <header class="platform-page-head">
      <div><div class="platform-kicker">LOCATIONS</div><h1>Campuses</h1><p>Every campus remains tied to its school and organization.</p></div>
    </header>
    <div class="platform-toolbar">
      <input [(ngModel)]="search" name="search" placeholder="Search campus name" (keyup.enter)="load(1)" aria-label="Search campuses" />
      <select [(ngModel)]="status" name="status" (change)="load(1)" aria-label="Campus status">
        <option value="">All</option><option value="active">Active</option><option value="suspended">Suspended</option>
      </select>
      <button class="platform-btn secondary" type="button" (click)="load(1)">Search</button>
    </div>
    @if (loading()) { <div class="platform-loading">Loading campuses…</div> }
    @if (error()) { <div class="platform-error" role="alert">{{ error() }}</div> }
    @if (!loading() && !items().length) { <div class="platform-surface platform-empty">No campuses match this view.</div> }
    @if (items().length) {
      <div class="platform-surface">
        <table class="platform-table">
          <thead><tr><th>Campus</th><th>Organization</th><th>School</th><th>Students</th><th></th></tr></thead>
          <tbody>
            @for (campus of items(); track campus.id) {
              <tr>
                <td>{{ campus.name }}<div>{{ campus.address || 'No address' }}</div></td>
                <td>{{ campus.organizationName }}<div>{{ campus.organizationCode }}</div></td>
                <td>{{ campus.schoolName }}</td>
                <td><span class="platform-pill" [class.off]="!campus.isActive">{{ campus.isActive ? 'Active' : 'Suspended' }}</span><div>{{ campus.studentCount }} students</div></td>
                <td>
                  @if (editing() === campus.id) {
                    <form class="platform-actions" (ngSubmit)="save(campus)">
                      <input [(ngModel)]="editName" name="editName" aria-label="Campus name" required />
                      <input [(ngModel)]="editAddress" name="editAddress" aria-label="Campus address" />
                      <button class="platform-btn" type="submit">Save</button>
                      <button class="platform-btn ghost" type="button" (click)="editing.set('')">Cancel</button>
                    </form>
                  } @else {
                    <div class="platform-actions">
                      <button class="platform-btn ghost" type="button" (click)="beginEdit(campus)">Edit</button>
                      <button class="platform-btn ghost" type="button" (click)="toggle(campus)">{{ campus.isActive ? 'Suspend' : 'Activate' }}</button>
                    </div>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
        <div class="platform-pager">
          <span>{{ total() }} campuses</span>
          <div class="platform-actions">
            <button class="platform-btn ghost" [disabled]="page()<=1" (click)="load(page()-1)">Previous</button>
            <button class="platform-btn ghost" [disabled]="page()*20>=total()" (click)="load(page()+1)">Next</button>
          </div>
        </div>
      </div>
    }
  `
})
export class PlatformCampusesComponent implements OnInit {
  items = signal<any[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(true);
  error = signal('');
  search = '';
  status = '';
  editing = signal('');
  editName = '';
  editAddress = '';

  constructor(private api: ApiService, private session: PlatformSessionService, private ui: PlatformUiService) {}
  ngOnInit() { this.load(1); }

  load(page: number) {
    this.loading.set(true);
    this.api.getPlatformCampuses(this.session.token()!, { search: this.search, status: this.status, page, pageSize: 20 }).subscribe({
      next: res => { this.items.set(res.items || []); this.total.set(res.total || 0); this.page.set(res.page || page); this.loading.set(false); },
      error: err => { this.loading.set(false); this.error.set(this.ui.errorMessage(err, 'Campuses could not be loaded.')); }
    });
  }

  beginEdit(campus: any) {
    this.editing.set(campus.id);
    this.editName = campus.name;
    this.editAddress = campus.address || '';
  }

  save(campus: any) {
    this.api.updatePlatformCampus(this.session.token()!, campus.id, { name: this.editName, address: this.editAddress }).subscribe({
      next: () => { this.editing.set(''); this.ui.toast('Campus updated.'); this.load(this.page()); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Campus could not be updated.'), 'err')
    });
  }

  async toggle(campus: any) {
    const ok = await this.ui.ask(campus.isActive ? 'Suspend campus?' : 'Activate campus?', campus.name, campus.isActive ? 'Suspend' : 'Activate', campus.isActive);
    if (!ok) return;
    const request = campus.isActive
      ? this.api.suspendPlatformCampus(this.session.token()!, campus.id)
      : this.api.activatePlatformCampus(this.session.token()!, campus.id);
    request.subscribe({
      next: () => { this.ui.toast('Campus status updated.'); this.load(this.page()); },
      error: err => this.ui.toast(this.ui.errorMessage(err, 'Campus status could not be changed.'), 'err')
    });
  }
}
