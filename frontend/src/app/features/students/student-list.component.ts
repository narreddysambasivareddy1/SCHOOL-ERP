import { Component, ElementRef, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { CalendarModule } from 'primeng/calendar';
import { MessageModule } from 'primeng/message';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { AuthService } from '../../core/auth/auth.service';
import { Roles } from '../../core/auth/roles';

@Component({
  selector: 'app-student-list',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, ButtonModule,
    InputTextModule, TagModule, DialogModule, DropdownModule, CalendarModule, MessageModule, ToastModule],
  providers: [MessageService],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <div class="eyebrow">STUDENT INFORMATION SYSTEM</div>
        <h1>Students</h1>
      </div>
      <div class="header-actions">
        @if (canEdit) {
          <p-button label="Import students" [outlined]="true" (onClick)="showImport = !showImport" />
          <p-button label="+ Add student" (onClick)="openDialog()" [disabled]="!ctx.schoolId" />
        }
      </div>
    </div>

    @if (showImport && canEdit) {
      <section class="import-panel">
        <div>
          <h2>Bulk student import</h2>
          <p>This import creates student records directly. It does not create walk-in registrations. Columns: firstName, lastName, dateOfBirth, className, sectionName, rollNumber, guardianName, guardianPhone.</p>
        </div>
        <div class="import-actions">
          <a [href]="templateUrl" download>Download sample template</a>
          <input type="file" accept=".csv,text/csv" (change)="onImportFile($event)" />
          @if (importPreview()) {
            <p>{{ importPreview().total }} rows · {{ importPreview().errors }} errors</p>
            <p-button label="Commit valid import" [disabled]="importPreview().errors || !canEdit" (onClick)="commitImport()" />
          }
        </div>
      </section>
    }

    <div class="tiles">
      <button type="button" class="tile t-all" [class.on]="statusFilter === ''" (click)="setStatus('')">
        <i class="pi pi-users" aria-hidden="true"></i><span class="t-label">All students</span><strong>{{ summary().total }}</strong>
      </button>
      <button type="button" class="tile t-active" [class.on]="statusFilter === 'Active'" (click)="setStatus('Active')">
        <i class="pi pi-check-circle" aria-hidden="true"></i><span class="t-label">Active</span><strong>{{ summary().active }}</strong>
      </button>
      <button type="button" class="tile t-inactive" [class.on]="statusFilter === 'Inactive'" (click)="setStatus('Inactive')">
        <i class="pi pi-pause-circle" aria-hidden="true"></i><span class="t-label">Inactive</span><strong>{{ summary().inactive }}</strong>
      </button>
      <div class="tile t-class">
        <i class="pi pi-sitemap" aria-hidden="true"></i><span class="t-label">Classes</span><strong>{{ classes().length }}</strong>
      </div>
    </div>
    @if (summary().partial) { <p class="hint">Active and inactive counts cover the first 100 students.</p> }

    <div class="toolbar2">
      <div class="search">
        <i class="pi pi-search" aria-hidden="true"></i>
        <input type="search" [(ngModel)]="search" placeholder="Search name or student ID" aria-label="Search students" (input)="onSearch()" />
      </div>
      <select [(ngModel)]="classFilter" aria-label="Class">
        <option value="">All classes</option>
        @for (c of classes(); track c.id) { <option [value]="c.name">{{ c.name }}</option> }
      </select>
      <button type="button" class="ghost-btn" (click)="load()" [disabled]="loading()"><i class="pi pi-refresh" aria-hidden="true"></i> Refresh</button>
    </div>
    @if (statusFilter || classFilter) { <p class="hint">Status and class filters apply to the {{ students().length }} students on this page. Use search to look across all students.</p> }

    <div class="people">
      @if (loading() && !students().length) {
        @for (n of [1,2,3]; track n) { <div class="skeleton"></div> }
      } @else if (!shown().length) {
        <div class="empty">
          <i class="pi pi-users" aria-hidden="true"></i>
          <strong>{{ ctx.schoolId ? 'No students match' : 'School context is missing' }}</strong>
          <p>{{ ctx.schoolId ? 'Try another name or student ID, clear the filters, or add a student.' : 'Sign in again to load the school.' }}</p>
        </div>
      } @else {
        @for (s of shown(); track s.id) {
          <article class="person-card" [class.off]="s.status !== 'Active'" tabindex="0" (click)="openStudent(s)" (keydown.enter)="openStudent(s)">
            @if (s.photoUrl) { <img class="avatar" [src]="s.photoUrl" alt="" /> }
            @else { <div class="avatar">{{ s.firstName[0] }}{{ s.lastName[0] }}</div> }
            <div class="who">
              <strong>{{ s.firstName }} {{ s.lastName }}</strong>
              <span class="sub">{{ s.className }} · Section {{ s.sectionName }}</span>
              <span class="sub code">{{ s.studentCode }}</span>
            </div>
            <div class="status"><span class="pill" [class.on]="s.status === 'Active'">{{ s.status }}</span></div>
            <div class="reach" (click)="$event.stopPropagation()">
              <button type="button" class="rb" (click)="openStudent(s)" [attr.aria-label]="'Open ' + s.firstName" title="Open profile"><i class="pi pi-eye"></i></button>
              @if (canEdit) {
                <button type="button" class="rb" (click)="toggle(s)" [attr.aria-label]="(s.status === 'Active' ? 'Set inactive ' : 'Set active ') + s.firstName"
                  [title]="s.status === 'Active' ? 'Set inactive' : 'Set active'"><i [class]="s.status === 'Active' ? 'pi pi-pause' : 'pi pi-play'"></i></button>
              }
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

    <!-- Create Student Dialog -->
    <p-dialog header="Add student" [(visible)]="showDialog" [modal]="true" appendTo="body" [style]="{width:'520px'}" [draggable]="false" (onHide)="stopCamera()">
      <form [formGroup]="form" (ngSubmit)="createStudent()">
        <div class="form-grid">
          <div class="field">
            <label>First name *</label>
            <input pInputText formControlName="firstName" style="width:100%" />
          </div>
          <div class="field">
            <label>Last name *</label>
            <input pInputText formControlName="lastName" style="width:100%" />
          </div>
          <div class="field">
            <label>Date of birth *</label>
            <p-calendar formControlName="dateOfBirth" [showIcon]="true" dateFormat="dd/mm/yy" styleClass="w-full" />
          </div>
          <div class="field">
            <label>Roll number</label>
            <input pInputText formControlName="rollNumber" style="width:100%" />
          </div>
          <div class="field">
            <label>Class *</label>
            <p-dropdown [options]="classes()" optionLabel="name" optionValue="id"
              formControlName="classId" (onChange)="onClassChange($event.value)" styleClass="w-full" placeholder="Select class" />
          </div>
          <div class="field">
            <label>Section *</label>
            <p-dropdown [options]="sections()" optionLabel="name" optionValue="id"
              formControlName="sectionId" styleClass="w-full" placeholder="Select section" />
          </div>
          <div class="field photo-field">
            <label>Photo</label>
            <div class="photo-actions">
              <button type="button" (click)="startCamera()">Open camera</button>
              <button type="button" (click)="createFile.click()">Upload</button>
              <input #createFile type="file" accept="image/*" hidden (change)="onPhoto($event)" />
            </div>
            @if (canEdit && cameraOn() && showDialog) {
              <div class="cam">
                <video #cam autoplay playsinline muted></video>
                <div class="photo-actions">
                  <button type="button" (click)="capture()">Use this photo</button>
                  <button type="button" (click)="stopCamera()">Close camera</button>
                </div>
              </div>
            }
            @if (photo()) { <img class="preview" [src]="photo()" alt="Selected student photo" /> }
          </div>
        </div>
        <div class="dialog-footer">
          <p-button label="Cancel" [outlined]="true" (onClick)="showDialog = false" type="button" />
          <p-button label="Create student" type="submit" [loading]="saving()" [disabled]="form.invalid" />
        </div>
      </form>
    </p-dialog>

    <p-dialog header="Student profile" [(visible)]="showProfile" [modal]="true" appendTo="body" [style]="{width:'min(560px, calc(100vw - 32px))'}" [draggable]="false" (onHide)="stopCamera()">
      @if (profileLoading()) {
        <p>Loading student…</p>
      } @else if (profile()) {
        <div class="profile">
          @if (profile().photoUrl) {
            <img class="portrait" [src]="profile().photoUrl" alt="" />
          } @else {
            <div class="portrait empty">{{ profile().firstName[0] }}{{ profile().lastName[0] }}</div>
          }
          <dl>
            <div><dt>Student ID</dt><dd>{{ profile().studentCode }}</dd></div>
            <div><dt>First name</dt><dd>{{ profile().firstName }}</dd></div>
            <div><dt>Last name</dt><dd>{{ profile().lastName }}</dd></div>
            <div><dt>Date of birth</dt><dd>{{ profile().dateOfBirth }}</dd></div>
            <div><dt>Status</dt><dd>{{ profile().status }}</dd></div>
            <div><dt>Class</dt><dd>{{ enrollment(profile())?.className || '—' }}</dd></div>
            <div><dt>Section</dt><dd>{{ enrollment(profile())?.sectionName || '—' }}</dd></div>
            <div><dt>Roll number</dt><dd>{{ enrollment(profile())?.rollNumber || '—' }}</dd></div>
            <div><dt>Contact</dt><dd>{{ primaryContact(profile())?.phone || '—' }}</dd></div>
            <div><dt>Contact email</dt><dd>{{ primaryContact(profile())?.email || '—' }}</dd></div>
          </dl>
        </div>
        <section class="guardians" aria-label="Guardians">
          <div class="g-head">
            <strong>Guardians</strong>
            @if (canEdit && !gForm()) { <button type="button" class="g-btn" (click)="newGuardian()">Add guardian</button> }
          </div>
          @for (g of profile().guardians || []; track g.id) {
            <div class="g-row">
              <div>
                <strong>{{ g.firstName }} {{ g.lastName }}</strong>
                @if (g.isPrimary) { <span class="g-tag">Primary</span> }
                <div class="g-sub">{{ g.relationship }} · {{ g.phone }}@if (g.email) { · {{ g.email }} }</div>
              </div>
              @if (canEdit) { <button type="button" class="g-btn" (click)="editGuardian(g)">Edit</button> }
            </div>
          } @empty {
            <p class="g-sub">No guardian is recorded for this student.</p>
          }
          @if (gForm(); as f) {
            <div class="g-form">
              <input placeholder="First name *" [value]="f.firstName" (input)="gSet('firstName', $any($event.target).value)" aria-label="Guardian first name" />
              <input placeholder="Last name" [value]="f.lastName" (input)="gSet('lastName', $any($event.target).value)" aria-label="Guardian last name" />
              <input placeholder="Relationship * (Mother, Father…)" [value]="f.relationship" (input)="gSet('relationship', $any($event.target).value)" aria-label="Relationship" />
              <input placeholder="Phone *" [value]="f.phone" (input)="gSet('phone', $any($event.target).value)" aria-label="Guardian phone" />
              <input placeholder="Email" type="email" [value]="f.email" (input)="gSet('email', $any($event.target).value)" aria-label="Guardian email" />
              <label class="g-check"><input type="checkbox" [checked]="f.isPrimary" [disabled]="f.wasPrimary" (change)="gSet('isPrimary', $any($event.target).checked)" /> Primary contact</label>
              <label class="g-check"><input type="checkbox" [checked]="f.receivesNotifications" (change)="gSet('receivesNotifications', $any($event.target).checked)" /> Receives notifications</label>
              @if (gError()) { <p class="g-err" role="alert">{{ gError() }}</p> }
              <div class="g-actions">
                <button type="button" class="g-btn" (click)="gForm.set(null)">Cancel</button>
                <button type="button" class="g-btn g-save" (click)="saveGuardian()" [disabled]="gSaving()">{{ gSaving() ? 'Saving…' : 'Save guardian' }}</button>
              </div>
            </div>
          }
        </section>
        @if (canEdit) {
          <div class="dialog-footer">
            <p-button label="Edit student" type="button" (onClick)="openEdit()" />
          </div>
        }
        @if (canEdit && !profile().photoUrl) {
          <div class="photo-actions">
            <button type="button" (click)="startCamera()">Open camera</button>
            <button type="button" (click)="profileFile.click()">Upload</button>
            <input #profileFile type="file" accept="image/*" hidden (change)="onProfilePhoto($event)" />
          </div>
        }
      }
      @if (canEdit && cameraOn() && showProfile) {
        <div class="cam">
          <video #cam autoplay playsinline muted></video>
          <div class="photo-actions">
            <button type="button" (click)="capture()" [disabled]="photoSaving()">Use this photo</button>
            <button type="button" (click)="stopCamera()">Close camera</button>
          </div>
        </div>
      }
    </p-dialog>

    <p-dialog header="Edit student" [(visible)]="showEdit" [modal]="true" appendTo="body" [style]="{width:'560px'}" [draggable]="false">
      <form [formGroup]="editForm" (ngSubmit)="saveEdit()">
        <div class="form-grid">
          <div class="field"><label>First name *</label><input pInputText formControlName="firstName" /></div>
          <div class="field"><label>Last name *</label><input pInputText formControlName="lastName" /></div>
          <div class="field"><label>Date of birth *</label><p-calendar formControlName="dateOfBirth" [showIcon]="true" dateFormat="dd/mm/yy" styleClass="w-full" /></div>
          <div class="field"><label>Status *</label>
            <p-dropdown [options]="statuses" formControlName="status" styleClass="w-full" />
          </div>
          <div class="field"><label>Class *</label>
            <p-dropdown [options]="classes()" optionLabel="name" optionValue="id" formControlName="classId" (onChange)="onEditClass($event.value)" styleClass="w-full" />
          </div>
          <div class="field"><label>Section *</label>
            <p-dropdown [options]="editSections()" optionLabel="name" optionValue="id" formControlName="sectionId" styleClass="w-full" />
          </div>
          <div class="field"><label>Roll number</label><input pInputText formControlName="rollNumber" /></div>
          <div class="field"><label>Contact name</label><input pInputText formControlName="contactName" /></div>
          <div class="field"><label>Contact phone</label><input pInputText formControlName="contactPhone" /></div>
          <div class="field"><label>Contact email</label><input pInputText formControlName="contactEmail" /></div>
        </div>
        <div class="dialog-footer">
          <p-button label="Cancel" [outlined]="true" (onClick)="showEdit = false" type="button" />
          <p-button label="Save changes" type="submit" [loading]="saving()" [disabled]="editForm.invalid" />
        </div>
      </form>
    </p-dialog>
  `,
  styles: [`
    .guardians { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--line); display: grid; gap: 8px; }
    .g-head { display: flex; justify-content: space-between; align-items: center; }
    .g-row { display: flex; justify-content: space-between; gap: 8px; align-items: center; border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; }
    .g-sub { color: var(--muted); font-size: 12px; }
    .g-tag { margin-left: 6px; font-size: 11px; font-weight: 700; padding: 1px 8px; border-radius: 999px; background: var(--success-soft); color: var(--success); }
    .g-form { display: grid; gap: 8px; border: 1px dashed var(--line); border-radius: 8px; padding: 10px; }
    .g-form input:not([type=checkbox]) { height: 36px; border: 1px solid var(--line); border-radius: 8px; padding: 0 10px; font: inherit; }
    .g-check { display: flex; gap: 6px; align-items: center; font-size: 13px; }
    .g-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
    .g-btn { height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--line); background: transparent; color: var(--ink); cursor: pointer; font: inherit; font-weight: 600; }
    .g-save { background: var(--primary); border-color: var(--primary); color: #fff; }
    .g-btn:disabled { opacity: .55; cursor: not-allowed; }
    .g-err { color: var(--danger); margin: 0; font-size: 12px; }

    :host { display:block; }
    .page-header { display:flex; align-items:center; justify-content:space-between; gap:16px; margin:0 0 22px; padding:0 0 18px; border-bottom:1px solid var(--line); }
    .header-actions { display:flex; gap:8px; flex-wrap:wrap; }
    .import-panel { display:flex; justify-content:space-between; gap:16px; margin:0 0 14px; padding:16px; border:1px solid var(--line); border-radius:14px; background:var(--surface); }
    .import-panel h2 { margin:0 0 6px; color:var(--ink); font-size:16px; }
    .import-panel p, .import-actions a { color:var(--muted); font-size:12px; }
    .import-actions { display:flex; flex-direction:column; gap:8px; min-width:240px; }
    .page-header .eyebrow { color:var(--primary); font-size:11px; font-weight:800; letter-spacing:.12em; }
    h1 { margin:5px 0 0; color:var(--ink); font-size:29px; font-weight:750; letter-spacing:-.035em; }
    .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
    .tile { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; gap: 2px 10px; align-items: center; text-align: left; font: inherit; color: var(--ink);
      background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 14px; box-shadow: var(--shadow-sm); cursor: pointer; }
    .tile.t-class { cursor: default; }
    .tile.on { outline: 2px solid var(--c); background: color-mix(in srgb, var(--c) 8%, var(--surface)); }
    .tile i { grid-row: span 2; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; font-size: 20px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .t-label { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tile strong { font-size: 26px; line-height: 1; }
    .t-all { --c: #0369a1; } .t-active { --c: #10b981; } .t-inactive { --c: #f59e0b; } .t-class { --c: #8b5cf6; }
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
    .person-card.off { border-left-color: #f59e0b; }
    .person-card:hover, .person-card:focus-visible { border-color: #0369a1; outline: none; box-shadow: 0 6px 18px rgba(15, 39, 68, .10); }
    .person-card .avatar { width: 46px; height: 46px; border-radius: 14px; font-size: 13px; }
    .who { display: grid; gap: 2px; min-width: 0; } .who strong { font-size: 15px; }
    .sub { font-size: 12px; color: var(--muted); } .sub.code { font-size: 11px; }
    .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: #fef3c7; color: #b45309; }
    .pill.on { background: #d1fae5; color: #047857; }
    .reach { display: flex; gap: 6px; }
    .rb { width: 36px; height: 36px; display: grid; place-items: center; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: #0369a1; cursor: pointer; }
    .rb:hover { background: var(--primary-soft); }
    .skeleton { height: 72px; border-radius: 14px; background: linear-gradient(90deg, var(--line), var(--surface), var(--line)); background-size: 200% 100%; animation: shine 1.2s linear infinite; }
    @keyframes shine { to { background-position: -100% 0; } }
    .pager { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; color: var(--muted); font-size: 12px; }
    .pager div { display: flex; gap: 8px; }
    @media (max-width: 900px) { .tiles { grid-template-columns: 1fr 1fr; } .person-card { grid-template-columns: 48px minmax(0, 1fr); } .status, .reach { grid-column: 2; } }
    .toolbar { display:flex; align-items:center; gap:12px; margin:0 0 14px; padding:12px; border:1px solid var(--line); border-radius:12px; background:var(--surface); }
    .toolbar input { width:min(360px,100%); min-height:39px; padding:0 12px; border:1px solid var(--line); border-radius:8px; background:var(--canvas); color:var(--ink); font-size:13px; }
    .toolbar input:focus { border-color:var(--primary); background:var(--surface); outline:0; box-shadow:var(--focus); }
    :host ::ng-deep .p-datatable { overflow:hidden; border:1px solid var(--line); border-radius:13px; background:var(--surface); box-shadow:var(--shadow-sm); }
    :host ::ng-deep .p-datatable .p-datatable-thead > tr > th { padding:0.5rem 0.75rem; border-color:var(--line); background:var(--primary-soft); color:var(--muted); font-size:11px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; }
    :host ::ng-deep .p-datatable .p-datatable-tbody > tr > td { padding:0.5rem 0.75rem; border-color:var(--line); color:var(--ink); font-size:13px; }
    :host ::ng-deep .p-datatable .p-datatable-tbody > tr { transition:background .14s ease; }
    :host ::ng-deep .p-datatable .p-datatable-tbody > tr:hover { background:color-mix(in srgb, var(--primary-soft) 70%, var(--surface)); }
    :host ::ng-deep .p-paginator { padding:9px 12px; border:0; border-top:1px solid var(--line); background:var(--surface); }
    .person { display:flex; align-items:center; gap:11px; }
    .student-row { cursor:pointer; }
    .row-action { opacity:0; }
    .student-row:hover .row-action, .student-row:focus-within .row-action { opacity:1; }
    .person-btn { display:flex; align-items:center; gap:11px; padding:0; border:0; background:transparent; color:inherit; cursor:pointer; text-align:left; }
    .person-btn strong { color:var(--ink); font-size:13px; font-weight:700; }
    .avatar { display:grid; width:39px; height:39px; flex:none; place-items:center; border-radius:11px; background:var(--primary-soft); color:var(--primary); font-size:11px; font-weight:800; object-fit:cover; }
    .empty { display:grid; justify-items:center; gap:6px; padding:28px 16px; text-align:center; }
    .empty i { color:var(--primary); }
    .empty p { margin:0; max-width:46ch; color:var(--muted); }
    .photo-field { grid-column:1/-1; }
    .preview,.portrait { width:96px; height:96px; border:1px solid var(--line); border-radius:14px; object-fit:cover; }
    .portrait.empty { display:grid; place-items:center; background:var(--primary-soft); color:var(--primary); font-weight:800; }
    .photo-actions { display:flex; flex-wrap:wrap; gap:8px; margin-top:13px; }
    .photo-actions button,.cam button { padding:8px 11px; border:1px solid var(--line); border-radius:8px; background:var(--canvas); color:var(--ink); cursor:pointer; font-size:11px; font-weight:700; }
    .photo-actions button:hover,.cam button:hover { border-color:var(--primary); background:var(--primary-soft); color:var(--primary); }
    .cam { margin-top:12px; }
    .cam video { width:100%; max-height:220px; border-radius:12px; background:#171a2b; object-fit:cover; }
    .profile { display:grid; grid-template-columns:96px minmax(0,1fr); gap:20px; align-items:start; }
    dl { display:grid; grid-template-columns:1fr 1fr; gap:14px 16px; margin:0; }
    dl div { display:grid; gap:4px; padding-bottom:9px; border-bottom:1px solid var(--line); }
    dt { color:var(--muted); font-size:11px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; }
    dd { margin:0; color:var(--ink); font-size:13px; font-weight:650; }
    small { color:var(--muted); font-size:11px; }
    .form-grid { display:grid; grid-template-columns:1fr 1fr; gap:15px; }
    .field label { display:block; margin-bottom:6px; color:var(--muted); font-size:11px; font-weight:700; letter-spacing:.05em; text-transform:uppercase; }
    .field :where(input) { width:100%; min-height:39px; padding:8px 10px; border:1px solid var(--line); border-radius:8px; background:var(--surface); color:var(--ink); font-size:13px; }
    .dialog-footer { display:flex; justify-content:flex-end; gap:9px; margin-top:22px; padding-top:15px; border-top:1px solid var(--line); }
    :host ::ng-deep .p-dialog { overflow:hidden; border:1px solid var(--line); border-radius:15px; box-shadow:var(--shadow); }
    :host ::ng-deep .p-dialog .p-dialog-header { padding:18px 20px; border-bottom:1px solid var(--line); background:var(--surface); color:var(--ink); font-size:15px; font-weight:700; }
    :host ::ng-deep .p-dialog .p-dialog-content { padding:20px; background:var(--surface); }
    :host ::ng-deep .p-calendar { width:100%; }
    @media(max-width:650px) {
      .page-header { align-items:flex-start; flex-direction:column; }
      h1 { font-size:25px; }
      .toolbar input { width:100%; }
      .form-grid { grid-template-columns:1fr; }
      .profile { grid-template-columns:1fr; }
      dl { grid-template-columns:1fr 1fr; }
      .row-action { opacity:1; }
    }
  `]
})
export class StudentListComponent implements OnInit, OnDestroy {
  students = signal<any[]>([]);
  total = signal(0);
  loading = signal(false);
  saving = signal(false);
  classes = signal<any[]>([]);
  sections = signal<any[]>([]);
  showDialog = false;
  showImport = false;
  importPreview = signal<any>(null);
  private importFile: File | null = null;
  showProfile = false;
  showEdit = false;
  canEdit = false;
  statuses = ['Active', 'Inactive', 'AdmissionPending', 'OnLeave', 'TransferredOut', 'Withdrawn'];
  editSections = signal<any[]>([]);
  profile = signal<any>(null);
  profileLoading = signal(false);
  photo = signal<string | null>(null);
  cameraOn = signal(false);
  photoSaving = signal(false);
  cam = viewChild<ElementRef<HTMLVideoElement>>('cam');
  private stream: MediaStream | null = null;
  search = '';
  page = 1;
  pageSize = 25;
  statusFilter = '';
  classFilter = '';
  summary = signal({ total: 0, active: 0, inactive: 0, partial: false });
  private searchTimer: any;

  editForm = this.fb.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    dateOfBirth: [null as Date | null, Validators.required],
    status: ['Active', Validators.required],
    rollNumber: [''],
    classId: ['', Validators.required],
    sectionId: ['', Validators.required],
    contactName: [''],
    contactPhone: [''],
    contactEmail: [''],
  });

  form = this.fb.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    dateOfBirth: [null as Date | null, Validators.required],
    rollNumber: [''],
    classId: ['', Validators.required],
    sectionId: ['', Validators.required],
  });

  constructor(
    private api: ApiService,
    public ctx: SchoolContextService,
    private fb: FormBuilder,
    private msg: MessageService,
    private auth: AuthService
  ) {
    this.canEdit = Roles.admissionsWrite.some(role => auth.hasRole(role));
  }

  get templateUrl() { return `/api/schools/${this.ctx.schoolId}/registrations/import/template`; }

  ngOnDestroy() { this.stopCamera(); }

  onImportFile(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file || !this.canEdit || !this.ctx.academicYearId) return;
    this.importFile = file;
    this.api.previewStudentImport(this.ctx.schoolId, this.ctx.academicYearId, file).subscribe({
      next: data => this.importPreview.set(data),
      error: () => this.msg.add({ severity: 'error', summary: 'Import', detail: 'Could not preview the import.' })
    });
  }

  commitImport() {
    if (!this.importFile || !this.canEdit) return;
    this.api.commitStudentImport(this.ctx.schoolId, this.ctx.academicYearId, this.importFile).subscribe({
      next: saved => {
        this.msg.add({ severity: 'success', summary: 'Import', detail: `Imported ${saved.imported} students.` });
        this.importPreview.set(null);
        this.importFile = null;
        this.load();
      },
      error: (e) => this.msg.add({ severity: 'error', summary: 'Import', detail: e?.error?.error || 'Import failed.' })
    });
  }

  ngOnInit() {
    this.load();
    if (this.ctx.schoolId) {
      this.api.getClasses(this.ctx.schoolId).subscribe(c => this.classes.set(c));
    }
  }

  onSearch() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => { this.page = 1; this.load(); }, 400);
  }

  shown() {
    return this.students().filter(x =>
      (!this.statusFilter || x.status === this.statusFilter) && (!this.classFilter || x.className === this.classFilter));
  }

  setStatus(v: string) { this.statusFilter = this.statusFilter === v ? '' : v; }

  goPage(step: number) { this.page = Math.max(1, this.page + step); this.load(); }

  rangeLabel() {
    const from = this.total() ? (this.page - 1) * this.pageSize + 1 : 0;
    return `${from}–${Math.min(this.page * this.pageSize, this.total())} of ${this.total()}`;
  }

  private loadSummary() {
    if (!this.ctx.schoolId || !this.ctx.academicYearId) return;
    this.api.getStudents(this.ctx.schoolId, this.ctx.academicYearId, 1, 100, '').subscribe({
      next: r => this.summary.set({
        total: r.totalCount,
        active: r.items.filter((x: any) => x.status === 'Active').length,
        inactive: r.items.filter((x: any) => x.status !== 'Active').length,
        partial: r.totalCount > 100
      })
    });
  }

  load() {
    if (!this.ctx.schoolId || !this.ctx.academicYearId) { this.students.set([]); return; }
    this.loading.set(true);
    this.api.getStudents(this.ctx.schoolId, this.ctx.academicYearId, this.page, this.pageSize, this.search)
      .subscribe({
        next: r => { this.students.set(r.items); this.total.set(r.totalCount); this.loading.set(false); if (!this.search && this.page === 1) this.loadSummary(); },
        error: () => this.loading.set(false)
      });
  }

  openDialog() {
    if (!this.canEdit || !this.ctx.schoolId) return;
    this.form.reset();
    this.photo.set(null);
    this.showDialog = true;
  }

  onPhoto(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || !this.canEdit) return;
    this.resizePhoto(file).then(url => this.photo.set(url)).catch(() =>
      this.msg.add({ severity: 'error', summary: 'Photo', detail: 'Could not read that image.' }));
  }

  onProfilePhoto(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || !this.canEdit || !this.profile()) return;
    this.resizePhoto(file).then(url => this.saveStudentPhoto(url)).catch(() =>
      this.msg.add({ severity: 'error', summary: 'Photo', detail: 'Could not read that image.' }));
  }

  async startCamera() {
    if (!this.canEdit) return;
    this.stopCamera();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      this.cameraOn.set(true);
      setTimeout(() => {
        const video = this.cam()?.nativeElement;
        if (video && this.stream) video.srcObject = this.stream;
      }, 50);
    } catch {
      this.msg.add({ severity: 'error', summary: 'Camera', detail: 'Camera is not available. Use Upload.' });
    }
  }

  stopCamera() {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.cameraOn.set(false);
  }

  capture() {
    if (!this.canEdit) return;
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
    if (this.showProfile && this.profile()) this.saveStudentPhoto(url);
    else this.photo.set(url);
  }

  private saveStudentPhoto(url: string) {
    const student = this.profile();
    if (!this.canEdit || !student) return;
    this.photoSaving.set(true);
    this.api.setStudentPhoto(this.ctx.schoolId, student.id, url).subscribe({
      next: () => {
        this.profile.set({ ...student, photoUrl: url });
        this.photoSaving.set(false);
        this.load();
        this.msg.add({ severity: 'success', summary: 'Photo saved', detail: 'Student photo updated.' });
      },
      error: () => {
        this.photoSaving.set(false);
        this.msg.add({ severity: 'error', summary: 'Photo', detail: 'Could not save this photo.' });
      }
    });
  }

  openStudent(row: any) {
    this.stopCamera();
    this.showProfile = true;
    this.profile.set(null);
    this.profileLoading.set(true);
    this.api.getStudent(this.ctx.schoolId, row.id).subscribe({
      next: student => { this.profile.set(student); this.profileLoading.set(false); },
      error: () => { this.profileLoading.set(false); this.msg.add({ severity: 'error', summary: 'Student', detail: 'Could not open this student.' }); }
    });
  }

  enrollment(student: any) {
    const rows = student?.enrollments || [];
    const year = this.ctx.context()?.academicYearName;
    return rows.find((row: any) => row.academicYear === year) || rows[0];
  }

  gForm = signal<any>(null);
  gSaving = signal(false);
  gError = signal('');

  newGuardian() {
    this.gError.set('');
    this.gForm.set({ id: null, firstName: '', lastName: '', relationship: '', phone: '', email: '', isPrimary: false, wasPrimary: false, receivesNotifications: true });
  }

  editGuardian(g: any) {
    this.gError.set('');
    this.gForm.set({ id: g.id, firstName: g.firstName, lastName: g.lastName, relationship: g.relationship, phone: g.phone, email: g.email || '',
      isPrimary: !!g.isPrimary, wasPrimary: !!g.isPrimary, receivesNotifications: g.receivesNotifications !== false });
  }

  gSet(key: string, value: any) { this.gForm.update(f => ({ ...f, [key]: value })); }

  saveGuardian() {
    const f = this.gForm();
    const student = this.profile();
    if (!f || !student || !this.canEdit) return;
    if (!f.firstName.trim() || !f.relationship.trim() || f.phone.trim().length < 8) {
      this.gError.set('First name, relationship and a phone of at least 8 characters are required.');
      return;
    }
    const body = { firstName: f.firstName, lastName: f.lastName || '', relationship: f.relationship, phone: f.phone,
      email: f.email || null, isPrimary: f.isPrimary, receivesNotifications: f.receivesNotifications };
    this.gSaving.set(true);
    this.gError.set('');
    const call = f.id
      ? this.api.updateGuardian(this.ctx.schoolId, student.id, f.id, body)
      : this.api.addGuardian(this.ctx.schoolId, student.id, body);
    call.subscribe({
      next: () => {
        this.gSaving.set(false);
        this.gForm.set(null);
        this.msg.add({ severity: 'success', summary: 'Guardian saved', detail: 'The guardian details were saved.' });
        this.api.getStudent(this.ctx.schoolId, student.id).subscribe({ next: s => this.profile.set(s) });
      },
      error: e => { this.gSaving.set(false); this.gError.set(e?.error?.error || 'Could not save this guardian.'); }
    });
  }

  primaryContact(student: any) {
    const rows = student?.guardians || [];
    return rows.find((row: any) => row.isPrimary) || rows[0];
  }

  openEdit() {
    if (!this.canEdit) return;
    const student = this.profile();
    const row = this.enrollment(student);
    const contact = this.primaryContact(student);
    if (!student || !row) return;
    const cls = this.classes().find(c => c.id === row.classId);
    this.editSections.set(cls?.sections ?? []);
    this.editForm.reset({
      firstName: student.firstName,
      lastName: student.lastName,
      dateOfBirth: this.parseDate(student.dateOfBirth),
      status: student.status,
      rollNumber: row.rollNumber || '',
      classId: row.classId,
      sectionId: row.sectionId,
      contactName: contact ? `${contact.firstName} ${contact.lastName}`.trim() : '',
      contactPhone: contact?.phone || '',
      contactEmail: contact?.email || '',
    });
    this.showEdit = true;
  }

  onEditClass(classId: string) {
    const cls = this.classes().find(c => c.id === classId);
    this.editSections.set(cls?.sections ?? []);
    this.editForm.patchValue({ sectionId: '' });
  }

  saveEdit() {
    if (!this.canEdit || this.editForm.invalid || !this.profile()) return;
    const phone = (this.editForm.value.contactPhone || '').trim();
    if (phone && phone.length < 8) {
      this.msg.add({ severity: 'error', summary: 'Contact', detail: 'Contact phone must be at least 8 characters.' });
      return;
    }
    this.saving.set(true);
    const v = this.editForm.value;
    const dob = v.dateOfBirth as Date;
    this.api.updateStudent(this.ctx.schoolId, this.profile().id, {
      firstName: v.firstName,
      lastName: v.lastName,
      dateOfBirth: this.iso(dob),
      photoUrl: null,
      status: v.status,
      academicYearId: this.ctx.academicYearId,
      classId: v.classId,
      sectionId: v.sectionId,
      rollNumber: v.rollNumber || null,
      contactName: v.contactName || null,
      contactPhone: phone || null,
      contactEmail: v.contactEmail || null,
    }).subscribe({
      next: student => {
        this.saving.set(false);
        this.showEdit = false;
        this.profile.set(student);
        this.msg.add({ severity: 'success', summary: 'Student updated', detail: 'Changes were saved.' });
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.msg.add({ severity: 'error', summary: 'Student', detail: e?.error?.error || 'Could not save this student.' });
      }
    });
  }

  private parseDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private iso(dob: Date) {
    return `${dob.getFullYear()}-${String(dob.getMonth() + 1).padStart(2, '0')}-${String(dob.getDate()).padStart(2, '0')}`;
  }

  onClassChange(classId: string) {
    const cls = this.classes().find(c => c.id === classId);
    this.sections.set(cls?.sections ?? []);
    this.form.patchValue({ sectionId: '' });
  }

  toggle(s: any) {
    if (!this.canEdit) return;
    const next = s.status === 'Active' ? 'Inactive' : 'Active';
    this.api.setStudentStatus(this.ctx.schoolId, s.id, next).subscribe({
      next: () => { this.load(); this.loadSummary(); },
      error: () => this.msg.add({ severity: 'error', summary: 'Status', detail: 'Could not update student status.' })
    });
  }

  createStudent() {
    if (!this.canEdit || this.form.invalid) return;
    this.saving.set(true);
    const v = this.form.value;
    const dob = v.dateOfBirth as Date;
    const body = {
      firstName: v.firstName,
      lastName: v.lastName,
      dateOfBirth: `${dob.getFullYear()}-${String(dob.getMonth() + 1).padStart(2, '0')}-${String(dob.getDate()).padStart(2, '0')}`,
      academicYearId: this.ctx.academicYearId,
      classId: v.classId,
      sectionId: v.sectionId,
      rollNumber: v.rollNumber || null,
      photoUrl: this.photo()
    };
    this.api.createStudent(this.ctx.schoolId, body).subscribe({
      next: () => {
        this.saving.set(false);
        this.showDialog = false;
        this.msg.add({ severity: 'success', summary: 'Student created', detail: `${v.firstName} ${v.lastName} added successfully.` });
        this.load();
      },
      error: () => {
        this.saving.set(false);
        this.msg.add({ severity: 'error', summary: 'Error', detail: 'Failed to create student.' });
      }
    });
  }

  private resizePhoto(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(file);
      image.onload = () => {
        const scale = Math.min(1, 240 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      image.onerror = () => { URL.revokeObjectURL(url); reject(); };
      image.src = url;
    });
  }
}
