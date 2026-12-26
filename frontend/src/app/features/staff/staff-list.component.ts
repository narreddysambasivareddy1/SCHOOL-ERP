import { Component, ElementRef, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { environment } from '../../../environments/environment';
import { SchoolContextService } from '../../core/services/school-context.service';
import { ApiService } from '../../core/services/api.service';

interface EmployeeListDto {
  id: string; employeeCode: string; firstName: string; lastName: string;
  department?: string; designation?: string; status: string;
  email?: string; phone?: string; joiningDate?: string; photoUrl?: string; basicSalary?: number; departmentId?: string; designationId?: string;
}

@Component({
  selector: 'app-staff-list',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, InputTextModule, TagModule, DialogModule],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">HUMAN RESOURCES</div>
        <h1>Staff & HR</h1>
        <p>Teachers and staff. Open a person to see the full record, photo and salary.</p>
      </div>
      <p-button label="+ Add staff" (onClick)="openCreate()" [disabled]="!ctx.schoolId" />
    </div>

    <div class="tiles">
      <button type="button" class="tile t-all" [class.on]="statusFilter === ''" (click)="setStatus('')">
        <i class="pi pi-users" aria-hidden="true"></i><span class="t-label">All staff</span><strong>{{ summary().total }}</strong>
      </button>
      <button type="button" class="tile t-active" [class.on]="statusFilter === 'Active'" (click)="setStatus('Active')">
        <i class="pi pi-check-circle" aria-hidden="true"></i><span class="t-label">Active</span><strong>{{ summary().active }}</strong>
      </button>
      <button type="button" class="tile t-inactive" [class.on]="statusFilter === 'Inactive'" (click)="setStatus('Inactive')">
        <i class="pi pi-pause-circle" aria-hidden="true"></i><span class="t-label">Inactive</span><strong>{{ summary().inactive }}</strong>
      </button>
      <div class="tile t-dept">
        <i class="pi pi-sitemap" aria-hidden="true"></i><span class="t-label">Departments</span><strong>{{ summary().departments }}</strong>
      </div>
    </div>
    @if (summary().partial) { <p class="hint">Counts cover the first 100 staff records.</p> }

    <div class="toolbar2">
      <div class="search">
        <i class="pi pi-search" aria-hidden="true"></i>
        <input type="search" [(ngModel)]="search" placeholder="Search name, employee code or department" aria-label="Search staff" (input)="onSearch()" />
      </div>
      <select [(ngModel)]="deptFilter" aria-label="Department">
        <option value="">All departments</option>
        @for (d of departments(); track d.id) { <option [value]="d.name">{{ d.name }}</option> }
      </select>
      <button type="button" class="ghost-btn" (click)="load()" [disabled]="loading()"><i class="pi pi-refresh" aria-hidden="true"></i> Refresh</button>
    </div>

    @if (error()) {
      <div class="alert" role="alert">
        <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
        <span>{{ error() }}</span>
        @if (error() === loadErrorMessage) {
          <button type="button" class="retry" (click)="load()">Try again</button>
        }
      </div>
    }

    <div class="people">
      @if (loading() && !employees().length) {
        @for (n of [1,2,3]; track n) { <div class="skeleton"></div> }
      } @else if (!shown().length) {
        <div class="empty">
          <i class="pi pi-id-card" aria-hidden="true"></i>
          <strong>{{ emptyTitle }}</strong>
          <p>{{ emptyHint }}</p>
        </div>
      } @else {
        @for (e of shown(); track e.id) {
          <article class="person-card" [class.off]="e.status !== 'Active'" tabindex="0" (click)="openProfile(e)" (keydown.enter)="openProfile(e)">
            @if (e.photoUrl) { <img class="avatar" [src]="e.photoUrl" alt="" /> }
            @else { <div class="avatar">{{ e.firstName[0] }}{{ e.lastName[0] }}</div> }
            <div class="who">
              <strong>{{ e.firstName }} {{ e.lastName }}</strong>
              <span class="sub">{{ e.designation || 'No designation' }} · {{ e.department || 'No department' }}</span>
              <span class="sub code">{{ e.employeeCode }}@if (e.joiningDate) { · Joined {{ e.joiningDate | date:'mediumDate' }} }</span>
            </div>
            <div class="status">
              <span class="pill" [class.on]="e.status === 'Active'">{{ e.status }}</span>
            </div>
            <div class="reach" (click)="$event.stopPropagation()">
              @if (e.phone) { <a class="rb" [href]="'tel:' + e.phone" [attr.aria-label]="'Call ' + e.firstName" title="Call"><i class="pi pi-phone"></i></a> }
              @if (e.email) { <a class="rb" [href]="'mailto:' + e.email" [attr.aria-label]="'Email ' + e.firstName" title="Email"><i class="pi pi-envelope"></i></a> }
              <button type="button" class="rb" (click)="openProfile(e); openEdit()" [attr.aria-label]="'Edit ' + e.firstName" title="Edit"><i class="pi pi-pencil"></i></button>
              <button type="button" class="rb" (click)="toggle(e)" [attr.aria-label]="(e.status === 'Active' ? 'Set inactive ' : 'Set active ') + e.firstName"
                [title]="e.status === 'Active' ? 'Set inactive' : 'Set active'"><i [class]="e.status === 'Active' ? 'pi pi-pause' : 'pi pi-play'"></i></button>
            </div>
          </article>
        }
        <div class="pager">
          <span>{{ rangeLabel() }}</span>
          <div>
            <button type="button" class="ghost-btn" (click)="goPage(-1)" [disabled]="page <= 1 || loading()">Previous</button>
            <button type="button" class="ghost-btn" (click)="goPage(1)" [disabled]="page * pageSize >= total() || loading()">Next</button>
          </div>
        </div>
      }
    </div>

    <p-dialog header="Add staff" [(visible)]="showCreate" [modal]="true" appendTo="body" [style]="{width:'520px'}" [draggable]="false" (onHide)="stopCamera()">
      <form class="form-grid" (ngSubmit)="create()">
        <label>First name *<input [(ngModel)]="draft.firstName" name="firstName" required /></label>
        <label>Last name *<input [(ngModel)]="draft.lastName" name="lastName" required /></label>
        <label>Email<input [(ngModel)]="draft.email" name="email" type="email" /></label>
        <label>Phone<input [(ngModel)]="draft.phone" name="phone" /></label>
        <label>Department
          <select [(ngModel)]="draft.departmentId" name="departmentId">
            <option value="">None</option>
            @for (dept of departments(); track dept.id) { <option [value]="dept.id">{{ dept.name }}</option> }
          </select>
        </label>
        <label>Joining date *<input [(ngModel)]="draft.joiningDate" name="joiningDate" type="date" required /></label>
        <label>Basic salary (₹) *
          <input [(ngModel)]="draft.basicSalary" name="basicSalary" type="number" min="1" step="1" required
            placeholder="e.g. 35000" />
          <small class="field-hint">Monthly basic salary. Required for payroll.</small>
        </label>
        <div class="photo-field">Photo
          <div class="photo-actions">
            <button type="button" (click)="startCamera()">Open camera</button>
            <button type="button" (click)="createFile.click()">Upload</button>
            <input #createFile type="file" accept="image/*" hidden (change)="onPhoto($event)" />
          </div>
          @if (cameraOn() && showCreate) {
            <div class="cam">
              <video #cam autoplay playsinline muted></video>
              <div class="photo-actions">
                <button type="button" (click)="capture()">Use this photo</button>
                <button type="button" (click)="stopCamera()">Close camera</button>
              </div>
            </div>
          }
          @if (draft.photoUrl) { <img class="preview" [src]="draft.photoUrl" alt="Selected staff photo" /> }
        </div>
        <div class="dialog-footer">
          <p-button label="Cancel" [outlined]="true" type="button" (onClick)="showCreate = false" />
          <p-button label="Create staff" type="submit" [loading]="saving()" [disabled]="!draft.firstName || !draft.lastName || !draft.joiningDate || !draft.basicSalary || draft.basicSalary <= 0" />
        </div>
      </form>
    </p-dialog>

    <p-dialog header="Staff profile" [(visible)]="showProfile" [modal]="true" appendTo="body" [style]="{width:'min(560px, calc(100vw - 32px))'}" [draggable]="false" (onHide)="stopCamera()">
      @if (selected()) {
        <div class="profile">
          @if (selected()!.photoUrl) {
            <img class="portrait" [src]="selected()!.photoUrl" alt="" />
          } @else {
            <div class="portrait empty">{{ selected()!.firstName[0] }}{{ selected()!.lastName[0] }}</div>
          }
          <dl>
            <div><dt>Employee ID</dt><dd>{{ selected()!.employeeCode }}</dd></div>
            <div><dt>First name</dt><dd>{{ selected()!.firstName }}</dd></div>
            <div><dt>Last name</dt><dd>{{ selected()!.lastName }}</dd></div>
            <div><dt>Email</dt><dd>{{ selected()!.email || '—' }}</dd></div>
            <div><dt>Phone</dt><dd>{{ selected()!.phone || '—' }}</dd></div>
            <div><dt>Department</dt><dd>{{ selected()!.department || '—' }}</dd></div>
            <div><dt>Designation</dt><dd>{{ selected()!.designation || '—' }}</dd></div>
            <div><dt>Joining date</dt><dd>{{ selected()!.joiningDate || '—' }}</dd></div>
            <div><dt>Basic salary</dt><dd>{{ selected()!.basicSalary }}</dd></div>
            <div><dt>Status</dt><dd>{{ selected()!.status }}</dd></div>
          </dl>
        </div>
        <div class="dialog-footer">
          <p-button label="Edit staff" type="button" (onClick)="openEdit()" />
        </div>
        @if (!selected()!.photoUrl) {
          <div class="photo-actions">
            <button type="button" (click)="startCamera()">Open camera</button>
            <button type="button" (click)="profileFile.click()">Upload</button>
            <input #profileFile type="file" accept="image/*" hidden (change)="onProfilePhoto($event)" />
          </div>
        }
        @if (cameraOn() && showProfile) {
          <div class="cam">
            <video #cam autoplay playsinline muted></video>
            <div class="photo-actions">
              <button type="button" (click)="capture()" [disabled]="photoSaving()">Use this photo</button>
              <button type="button" (click)="stopCamera()">Close camera</button>
            </div>
          </div>
        }
      }
    </p-dialog>

    <p-dialog header="Edit staff" [(visible)]="showEdit" [modal]="true" appendTo="body" [style]="{width:'520px'}" [draggable]="false">
      <form class="form-grid" (ngSubmit)="saveEdit()">
        <label>First name *<input [(ngModel)]="edit.firstName" name="editFirst" required /></label>
        <label>Last name *<input [(ngModel)]="edit.lastName" name="editLast" required /></label>
        <label>Email<input [(ngModel)]="edit.email" name="editEmail" type="email" /></label>
        <label>Phone<input [(ngModel)]="edit.phone" name="editPhone" /></label>
        <label>Department
          <select [(ngModel)]="edit.departmentId" name="editDepartment">
            <option value="">None</option>
            @for (dept of departments(); track dept.id) { <option [value]="dept.id">{{ dept.name }}</option> }
          </select>
        </label>
        <label>Designation
          <select [(ngModel)]="edit.designationId" name="editDesignation">
            <option value="">None</option>
            @for (row of designations(); track row.id) { <option [value]="row.id">{{ row.name }}</option> }
          </select>
        </label>
        <label>Joining date *<input [(ngModel)]="edit.joiningDate" name="editJoin" type="date" required /></label>
        <label>Basic salary *
          <input [(ngModel)]="edit.basicSalary" name="editSalary" type="number" min="1" step="1" required />
        </label>
        <div class="dialog-footer">
          <p-button label="Cancel" [outlined]="true" type="button" (onClick)="showEdit = false" />
          <p-button label="Save changes" type="submit" [loading]="saving()" />
        </div>
      </form>
    </p-dialog>
  `,
  styles: [`
    :host { display: block; }
    .page-header .eyebrow { color: var(--primary); font-size: 11px; font-weight: 800; letter-spacing: .12em; }
    h1 { margin: 5px 0 0; color: var(--ink); font-size: 29px; font-weight: 750; letter-spacing: -.035em; }
    .page-header p { color: var(--muted); }
    .toolbar { display: flex; align-items: center; gap: 12px; margin: 0 0 14px; padding: 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
    .toolbar input { width: min(360px, 100%); min-height: 39px; padding: 0 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--canvas); color: var(--ink); font-size: 13px; }
    .toolbar input:focus { border-color: var(--primary); background: var(--surface); outline: 0; box-shadow: var(--focus); }
    .alert { display: flex; align-items: center; gap: 10px; margin: 0 0 14px; padding: 12px 14px; border: 1px solid var(--danger); border-radius: 11px; background: var(--danger-soft); color: var(--danger); font-size: 13px; }
    .alert .retry { margin-left: auto; padding: 6px 10px; border: 1px solid var(--danger); border-radius: 8px; background: var(--surface); color: var(--danger); cursor: pointer; font-size: 12px; font-weight: 700; }
    .alert .retry:hover { background: var(--danger-soft); }
    .alert .retry:focus-visible { outline: 0; box-shadow: var(--focus); }
    :host ::ng-deep .p-datatable { overflow: hidden; border: 1px solid var(--line); border-radius: 13px; background: var(--surface); box-shadow: var(--shadow-sm); }
    :host ::ng-deep .p-datatable .p-datatable-thead > tr > th { padding: 0.5rem 0.75rem; border-color: var(--line); background: var(--primary-soft); color: var(--muted); font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
    :host ::ng-deep .p-datatable .p-datatable-tbody > tr > td { padding: 0.5rem 0.75rem; border-color: var(--line); color: var(--ink); font-size: 13px; }
    :host ::ng-deep .p-datatable .p-datatable-tbody > tr { transition: background .14s ease; }
    :host ::ng-deep .p-datatable .p-datatable-tbody > tr:hover { background: color-mix(in srgb, var(--primary-soft) 70%, var(--surface)); }
    :host ::ng-deep .p-paginator { padding: 9px 12px; border: 0; border-top: 1px solid var(--line); background: var(--surface); }
    .person { display: flex; align-items: center; gap: 11px; }
    .row-action { opacity: 0; transition: opacity .14s ease; }
    .staff-row:hover .row-action, .staff-row:focus-within .row-action { opacity: 1; }
    .person-btn { display: flex; align-items: center; gap: 11px; padding: 0; border: 0; background: transparent; color: inherit; cursor: pointer; text-align: left; }
    .person-btn strong { color: var(--ink); font-size: 13px; font-weight: 700; }
    .avatar { display: grid; width: 39px; height: 39px; flex: none; place-items: center; border-radius: 11px; background: var(--primary-soft); color: var(--primary); font-size: 11px; font-weight: 800; object-fit: cover; }
    .empty { display: grid; justify-items: center; gap: 6px; padding: 28px 16px; text-align: center; }
    .empty i { color: var(--primary); font-size: 22px; }
    .empty strong { color: var(--ink); font-size: 14px; }
    .empty p { margin: 0; max-width: 46ch; color: var(--muted); font-size: 13px; }
    .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .form-grid label { display: grid; gap: 6px; color: var(--muted); font-size: 12px; font-weight: 700; }
    .form-grid input, .form-grid select { width: 100%; min-height: 39px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); font-size: 13px; }
    .form-grid input:focus, .form-grid select:focus { border-color: var(--primary); outline: 0; box-shadow: var(--focus); }
    .photo-field { grid-column: 1 / -1; display: grid; gap: 6px; color: var(--muted); font-size: 12px; font-weight: 700; }
    .preview, .portrait { width: 96px; height: 96px; object-fit: cover; border-radius: 14px; border: 1px solid var(--line); }
    .portrait.empty { display: grid; place-items: center; background: var(--primary-soft); color: var(--primary); font-weight: 800; }
    .profile { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 20px; }
    dl { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; margin: 0; }
    dl div { display: grid; gap: 2px; padding-bottom: 9px; border-bottom: 1px solid var(--line); }
    dt { color: var(--muted); font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
    dd { margin: 0; color: var(--ink); font-size: 13px; font-weight: 650; }
    .dialog-footer { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 9px; margin-top: 22px; padding-top: 15px; border-top: 1px solid var(--line); }
    .photo-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .photo-actions button { font: inherit; cursor: pointer; border: 1px solid var(--line); background: var(--canvas); color: var(--ink); border-radius: 8px; padding: 8px 11px; font-size: 12px; font-weight: 700; }
    .photo-actions button:hover { border-color: var(--primary); background: var(--primary-soft); color: var(--primary); }
    .cam { margin-top: 12px; }
    .cam video { width: 100%; max-height: 220px; background: var(--ink); border-radius: 12px; object-fit: cover; }
    strong { font-size: 13px; }
    small { color: var(--muted); font-size: 11px; }
    .field-hint { display: block; color: var(--muted); font-size: 11px; font-weight: 400; margin-top: 2px; }
    :host ::ng-deep .p-dialog { overflow: hidden; border: 1px solid var(--line); border-radius: 15px; box-shadow: var(--shadow-sm); }
    :host ::ng-deep .p-dialog .p-dialog-header { padding: 18px 20px; border-bottom: 1px solid var(--line); background: var(--surface); color: var(--ink); font-size: 15px; font-weight: 700; }
    :host ::ng-deep .p-dialog .p-dialog-content { padding: 20px; background: var(--surface); color: var(--ink); }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
    .tile { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; text-align: left; font: inherit; color: var(--ink);
      background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); cursor: pointer; }
    .tile.t-dept { cursor: default; }
    .tile.on { outline: 2px solid var(--c); background: color-mix(in srgb, var(--c) 8%, var(--surface)); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 20px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .t-label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .t-all { --c: #0369a1; } .t-active { --c: #10b981; } .t-inactive { --c: #f59e0b; } .t-dept { --c: #8b5cf6; }
    .hint { margin: 0 0 10px; color: var(--muted); font-size: 12px; }
    .toolbar2 { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; padding: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
    .search { position: relative; flex: 1 1 260px; }
    .search i { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--muted); }
    .search input { width: 100%; height: 38px; padding: 0 12px 0 36px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); }
    .toolbar2 select { height: 38px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; background: var(--surface); color: var(--ink); }
    .ghost-btn { height: 36px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .ghost-btn:disabled { opacity: .55; cursor: not-allowed; }
    .people { display: grid; gap: 10px; }
    .person-card { display: grid; grid-template-columns: 48px minmax(0, 1fr) auto auto; gap: 14px; align-items: center; padding: 12px 14px; cursor: pointer;
      background: var(--surface); border: 1px solid var(--line); border-left: 5px solid #10b981; border-radius: 14px; box-shadow: var(--shadow-sm); }
    .person-card.off { border-left-color: #f59e0b; opacity: .92; }
    .person-card:hover, .person-card:focus-visible { border-color: #0369a1; outline: none; box-shadow: 0 6px 18px rgba(15, 39, 68, .10); }
    .person-card .avatar { width: 46px; height: 46px; border-radius: 14px; font-size: 13px; }
    .who { display: grid; gap: 2px; min-width: 0; }
    .who strong { font-size: 15px; }
    .sub { font-size: 12px; color: var(--muted); }
    .sub.code { font-size: 11px; }
    .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: #fef3c7; color: #b45309; }
    .pill.on { background: #d1fae5; color: #047857; }
    .reach { display: flex; gap: 6px; }
    .rb { width: 36px; height: 36px; display: grid; place-items: center; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: #0369a1; text-decoration: none; cursor: pointer; }
    .rb:hover { background: var(--primary-soft); }
    .skeleton { height: 72px; border-radius: 14px; background: linear-gradient(90deg, var(--line), var(--surface), var(--line)); background-size: 200% 100%; animation: shine 1.2s linear infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    .pager { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; color: var(--muted); font-size: 12px; }
    .pager div { display: flex; gap: 8px; }
    @media (max-width: 900px) { .tiles { grid-template-columns: 1fr 1fr; } .person-card { grid-template-columns: 48px minmax(0, 1fr); } .status, .reach { grid-column: 2; } }
    @media (max-width: 650px) {
      .page-header { align-items: flex-start; flex-direction: column; }
      h1 { font-size: 25px; }
      .toolbar input { width: 100%; }
      .form-grid { grid-template-columns: 1fr; }
      .profile { grid-template-columns: 1fr; }
      dl { grid-template-columns: 1fr 1fr; }
      .row-action { opacity: 1; }
    }
  `]
})
export class StaffListComponent implements OnInit, OnDestroy {
  employees = signal<EmployeeListDto[]>([]);
  total = signal(0);
  loading = signal(false);
  search = '';
  showCreate = false;
  showProfile = false;
  showEdit = false;
  saving = signal(false);
  error = signal<string | null>(null);
  readonly loadErrorMessage = 'Staff could not be loaded.';
  selected = signal<EmployeeListDto | null>(null);
  departments = signal<{ id: string; name: string }[]>([]);
  designations = signal<{ id: string; name: string }[]>([]);
  cameraOn = signal(false);
  photoSaving = signal(false);
  cam = viewChild<ElementRef<HTMLVideoElement>>('cam');
  private stream: MediaStream | null = null;
  draft = { firstName: '', lastName: '', email: '', phone: '', departmentId: '', joiningDate: '', basicSalary: 0, photoUrl: '' };
  edit = { firstName: '', lastName: '', email: '', phone: '', departmentId: '', designationId: '', joiningDate: '', basicSalary: 0 };
  page = 1;
  pageSize = 12;
  statusFilter = '';
  deptFilter = '';
  summary = signal({ total: 0, active: 0, inactive: 0, departments: 0, partial: false });
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private http: HttpClient, public ctx: SchoolContextService, private api: ApiService) {}

  ngOnDestroy() { this.stopCamera(); if (this.searchTimer) clearTimeout(this.searchTimer); }

  shown() {
    return this.employees().filter(e =>
      (!this.statusFilter || e.status === this.statusFilter) && (!this.deptFilter || e.department === this.deptFilter));
  }

  setStatus(value: string) { this.statusFilter = this.statusFilter === value ? '' : value; }

  onSearch() {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => { this.page = 1; this.load(); }, 300);
  }

  goPage(step: number) { this.page = Math.max(1, this.page + step); this.load(); }

  rangeLabel() {
    const from = this.total() ? (this.page - 1) * this.pageSize + 1 : 0;
    return `${from}–${Math.min(this.page * this.pageSize, this.total())} of ${this.total()}`;
  }

  private loadSummary() {
    if (!this.ctx.schoolId) return;
    this.http.get<{ items: EmployeeListDto[]; totalCount: number }>(`${environment.apiUrl}/schools/${this.ctx.schoolId}/employees?page=1&pageSize=100`).subscribe({
      next: r => this.summary.set({
        total: r.totalCount,
        active: r.items.filter(x => x.status === 'Active').length,
        inactive: r.items.filter(x => x.status !== 'Active').length,
        departments: new Set(r.items.map(x => x.department).filter(Boolean)).size,
        partial: r.totalCount > 100
      })
    });
  }

  ngOnInit() {
    this.load();
    this.loadSummary();
    if (this.ctx.schoolId) {
      this.api.getDepartments(this.ctx.schoolId).subscribe(rows => this.departments.set(rows));
      this.api.getDesignations(this.ctx.schoolId).subscribe(rows => this.designations.set(rows ?? []));
    }
  }

  openCreate() {
    this.draft = { firstName: '', lastName: '', email: '', phone: '', departmentId: '', joiningDate: new Date().toISOString().slice(0, 10), basicSalary: 0, photoUrl: '' };
    this.error.set(null);
    this.showCreate = true;
  }

  openEdit() {
    const person = this.selected();
    if (!person) return;
    this.edit = {
      firstName: person.firstName,
      lastName: person.lastName,
      email: person.email || '',
      phone: person.phone || '',
      departmentId: person.departmentId || '',
      designationId: person.designationId || '',
      joiningDate: (person.joiningDate || '').slice(0, 10),
      basicSalary: Number(person.basicSalary || 0)
    };
    this.error.set(null);
    this.showEdit = true;
  }

  saveEdit() {
    const person = this.selected();
    const salary = Number(this.edit.basicSalary);
    if (!person || !this.edit.firstName || !this.edit.lastName || !this.edit.joiningDate) return;
    if (!salary || salary <= 0) {
      this.error.set('Basic salary must be greater than zero.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api.updateEmployee(this.ctx.schoolId, person.id, {
      firstName: this.edit.firstName,
      lastName: this.edit.lastName,
      email: this.edit.email || null,
      phone: this.edit.phone || null,
      departmentId: this.edit.departmentId || null,
      designationId: this.edit.designationId || null,
      joiningDate: this.edit.joiningDate,
      basicSalary: salary
    }).subscribe({
      next: saved => {
        this.saving.set(false);
        this.showEdit = false;
        this.selected.set(saved);
        this.load();
      },
      error: (e) => { this.saving.set(false); this.error.set(e?.error?.error || 'Could not save this staff record.'); }
    });
  }

  openProfile(row: EmployeeListDto) {
    this.stopCamera();
    this.selected.set(row);
    this.showProfile = true;
  }

  onProfilePhoto(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || !this.selected()) return;
    this.readPhoto(file, url => this.saveStaffPhoto(url));
  }

  async startCamera() {
    this.stopCamera();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      this.cameraOn.set(true);
      setTimeout(() => {
        const video = this.cam()?.nativeElement;
        if (video && this.stream) video.srcObject = this.stream;
      }, 50);
    } catch {
      this.error.set('Camera is not available. Use Upload.');
    }
  }

  stopCamera() {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.cameraOn.set(false);
  }

  capture() {
    const video = this.cam()?.nativeElement;
    if (!video) return;
    const sourceW = video.videoWidth || 640;
    const sourceH = video.videoHeight || 480;
    const scale = Math.min(1, 240 / Math.max(sourceW, sourceH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sourceW * scale));
    canvas.height = Math.max(1, Math.round(sourceH * scale));
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', 0.82);
    this.stopCamera();
    if (this.showProfile && this.selected()) this.saveStaffPhoto(url);
    else this.draft.photoUrl = url;
  }

  private saveStaffPhoto(url: string) {
    const person = this.selected();
    if (!person) return;
    this.photoSaving.set(true);
    this.error.set(null);
    this.api.setEmployeePhoto(this.ctx.schoolId, person.id, url).subscribe({
      next: () => {
        this.selected.set({ ...person, photoUrl: url });
        this.photoSaving.set(false);
        this.load();
      },
      error: () => { this.photoSaving.set(false); this.error.set('Could not save this photo.'); }
    });
  }

  private readPhoto(file: File, done: (url: string) => void) {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 240 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      done(canvas.toDataURL('image/jpeg', 0.82));
    };
    image.onerror = () => { URL.revokeObjectURL(url); this.error.set('Could not read that image.'); };
    image.src = url;
  }

  onPhoto(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 240 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      this.draft.photoUrl = canvas.toDataURL('image/jpeg', 0.82);
    };
    image.src = url;
  }

  create() {
    if (!this.draft.firstName || !this.draft.lastName || !this.draft.joiningDate) return;
    const salary = Number(this.draft.basicSalary);
    if (!salary || salary <= 0) {
      this.error.set('Basic salary must be greater than zero.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api.createEmployee(this.ctx.schoolId, {
      firstName: this.draft.firstName,
      lastName: this.draft.lastName,
      email: this.draft.email || null,
      phone: this.draft.phone || null,
      departmentId: this.draft.departmentId || null,
      designationId: null,
      joiningDate: this.draft.joiningDate,
      basicSalary: salary,
      photoUrl: this.draft.photoUrl || null
    }).subscribe({
      next: () => { this.saving.set(false); this.showCreate = false; this.load(); },
      error: (e) => { this.saving.set(false); this.error.set(e?.error?.error ?? 'Could not create this staff record.'); }
    });
  }

  toggle(e: EmployeeListDto) {
    const next = e.status === 'Active' ? 'Inactive' : 'Active';
    this.api.setEmployeeStatus(this.ctx.schoolId, e.id, next).subscribe({ next: () => { this.load(); this.loadSummary(); } });
  }

  get emptyTitle() {
    if (this.loading()) return 'Loading staff';
    if (this.error() === this.loadErrorMessage) return 'Staff could not be loaded';
    if (!this.ctx.schoolId) return 'School context is missing';
    if (this.search.trim()) return 'No staff match this search';
    return 'No staff records yet';
  }

  get emptyHint() {
    if (this.loading()) return 'The directory is refreshing. Names appear here when the request finishes.';
    if (this.error() === this.loadErrorMessage) return 'Use Try again above. This directory stays empty until the list loads.';
    if (!this.ctx.schoolId) return 'Sign in again so the school can load, then reopen Staff.';
    if (this.search.trim()) return 'Try another name, employee code, or department, or clear the search to see everyone.';
    return 'Add a teacher or staff member to start this directory.';
  }

  load() {
    if (!this.ctx.schoolId) { this.employees.set([]); return; }
    this.loading.set(true);
    if (this.error() === this.loadErrorMessage) this.error.set(null);
    const params = new URLSearchParams({ page: String(this.page), pageSize: String(this.pageSize), ...(this.search ? { search: this.search } : {}) });
    this.http.get<{ items: EmployeeListDto[]; totalCount: number }>(`${environment.apiUrl}/schools/${this.ctx.schoolId}/employees?${params}`)
      .subscribe({
        next: r => { this.employees.set(r.items); this.total.set(r.totalCount); this.loading.set(false); if (!this.search && this.page === 1) this.loadSummary(); },
        error: () => { this.loading.set(false); this.error.set(this.loadErrorMessage); }
      });
  }
}
