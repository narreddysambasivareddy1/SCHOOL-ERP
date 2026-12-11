import { Component, ElementRef, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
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
  imports: [CommonModule, FormsModule, TableModule, ButtonModule, InputTextModule, TagModule, DialogModule],
  template: `
    <div class="page-header">
      <div>
        <div class="eyebrow">HUMAN RESOURCES</div>
        <h1>Staff & HR</h1>
        <p>Teachers and staff. Open a name to see the saved record and photo.</p>
      </div>
      <p-button label="+ Add staff" (onClick)="openCreate()" [disabled]="!ctx.schoolId" />
    </div>
    <div class="toolbar">
      <input pInputText [(ngModel)]="search" placeholder="Search employee or department..." (input)="load()" />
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
    <p-table [value]="employees()" [loading]="loading()" [lazy]="true"
             (onLazyLoad)="onLazy($event)" [totalRecords]="total()"
             [rows]="25" [paginator]="true" [rowHover]="true" styleClass="p-datatable-sm">
      <ng-template pTemplate="header">
        <tr><th>Employee</th><th>Department</th><th>Designation</th><th>Status</th><th></th></tr>
      </ng-template>
      <ng-template pTemplate="body" let-e>
        <tr class="staff-row">
          <td>
            <button type="button" class="person person-btn" (click)="openProfile(e)">
              @if (e.photoUrl) {
                <img class="avatar" [src]="e.photoUrl" alt="" />
              } @else {
                <div class="avatar">{{ e.firstName[0] }}{{ e.lastName[0] }}</div>
              }
              <div><strong>{{ e.firstName }} {{ e.lastName }}</strong><br><small>{{ e.employeeCode }}</small></div>
            </button>
          </td>
          <td>{{ e.department ?? '—' }}</td>
          <td>{{ e.designation ?? '—' }}</td>
          <td><p-tag [value]="e.status" [severity]="e.status === 'Active' ? 'success' : 'warn'" [icon]="e.status === 'Active' ? 'pi pi-check' : 'pi pi-pause'" /></td>
          <td class="row-action">
            <p-button [label]="e.status === 'Active' ? 'Set inactive' : 'Set active'" [outlined]="true" size="small"
              (onClick)="toggle(e)" />
          </td>
        </tr>
      </ng-template>
      <ng-template pTemplate="emptymessage">
        <tr><td colspan="5">
          <div class="empty">
            <i class="pi pi-id-card" aria-hidden="true"></i>
            <strong>{{ emptyTitle }}</strong>
            <p>{{ emptyHint }}</p>
          </div>
        </td></tr>
      </ng-template>
    </p-table>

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
  private page = 1;
  private pageSize = 25;

  constructor(private http: HttpClient, public ctx: SchoolContextService, private api: ApiService) {}

  ngOnDestroy() { this.stopCamera(); }

  ngOnInit() {
    this.load();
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

  onLazy(event: TableLazyLoadEvent) {
    const first = event.first ?? 0;
    const rows = event.rows ?? this.pageSize;
    this.page = Math.floor(first / rows) + 1;
    this.pageSize = rows;
    this.load();
  }

  toggle(e: EmployeeListDto) {
    const next = e.status === 'Active' ? 'Inactive' : 'Active';
    this.api.setEmployeeStatus(this.ctx.schoolId, e.id, next).subscribe({ next: () => this.load() });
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
        next: r => { this.employees.set(r.items); this.total.set(r.totalCount); this.loading.set(false); },
        error: () => { this.loading.set(false); this.error.set(this.loadErrorMessage); }
      });
  }
}
