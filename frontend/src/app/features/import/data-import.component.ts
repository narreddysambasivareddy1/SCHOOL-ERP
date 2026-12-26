import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { SchoolContextService } from '../../core/services/school-context.service';

/** Other names a legacy system may use for the same column. Compared after removing spaces and symbols. */
const ALIASES: Record<string, string[]> = {
  admissionNo: ['admissionnumber', 'admno', 'admissionid', 'regno', 'registrationno', 'registrationnumber', 'studentid', 'enrollmentno', 'enrolmentno', 'scholarno', 'srno'],
  firstName: ['fname', 'givenname', 'name', 'fullname', 'studentname', 'staffname', 'employeename'],
  lastName: ['surname', 'lname', 'familyname'],
  dateOfBirth: ['dob', 'birthdate', 'dateofbirth', 'birthday'],
  class: ['classname', 'grade', 'standard', 'std', 'classstudying'],
  className: ['class', 'grade', 'standard', 'std'],
  section: ['sectionname', 'division', 'div'],
  rollNumber: ['rollno', 'roll', 'rollnum'],
  academicYear: ['year', 'session', 'academicsession'],
  guardian1Name: ['fathername', 'fathersname', 'parentname', 'guardianname'],
  guardian1Relation: ['relation', 'guardianrelation'],
  guardian1Phone: ['fatherphone', 'fathermobile', 'parentphone', 'parentmobile', 'guardianphone', 'guardianmobile', 'mobile', 'mobileno', 'contactno', 'phone'],
  guardian1Email: ['fatheremail', 'parentemail', 'guardianemail', 'email'],
  guardian2Name: ['mothername', 'mothersname'],
  guardian2Phone: ['motherphone', 'mothermobile'],
  guardian2Email: ['motheremail'],
  employeeCode: ['empcode', 'employeeid', 'empid', 'staffid', 'staffcode', 'employeeno'],
  joiningDate: ['doj', 'dateofjoining', 'joindate', 'joiningdate'],
  basicSalary: ['salary', 'basicpay', 'basic', 'monthlysalary'],
  phone: ['mobile', 'mobileno', 'phoneno', 'contactno', 'contactnumber'],
  email: ['emailid', 'emailaddress'],
  department: ['dept'],
  designation: ['position', 'jobtitle', 'post'],
  copies: ['quantity', 'qty', 'noofcopies', 'totalcopies'],
  openingStock: ['stock', 'quantity', 'qty', 'openingqty'],
  sku: ['itemcode'],
  amount: ['fee', 'feeamount'],
  feeCategory: ['feehead', 'feetype', 'fee'],
  startDate: ['start', 'from', 'fromdate'],
  endDate: ['end', 'to', 'todate'],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

@Component({
  selector: 'app-data-import',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div class="eyebrow">ADMINISTRATION</div>
      <h1>Data import</h1>
      <p class="text-muted">Load masters in bulk, or move a school over from another system. Every file is checked first and nothing is saved until you confirm.</p>
    </div>

    @if (loadError()) { <div class="alert" role="alert">{{ loadError() }} <button type="button" class="ghost" (click)="loadDatasets()">Try again</button></div> }

    <ol class="steps" aria-label="Import steps">
      <li [class.on]="step() === 1" [class.done]="step() > 1"><b>1</b> Choose data</li>
      <li [class.on]="step() === 2" [class.done]="step() > 2"><b>2</b> Upload and match columns</li>
      <li [class.on]="step() === 3"><b>3</b> Check and import</li>
    </ol>

    @if (step() === 1) {
      <div class="tip"><i class="pi pi-info-circle" aria-hidden="true"></i>
        <span>Moving a whole school? Import in this order: academic years, classes, sections, subjects, departments, designations, staff, students, then fees, library and inventory. For students you can also tick “Create missing records” to build classes and sections from the file.</span>
      </div>
      @if (loading()) {
        <div class="skeleton" aria-busy="true"><span></span><span></span><span></span></div>
      } @else {
        <div class="grid">
          @for (d of datasets(); track d.key) {
            <article class="card">
              <div class="num">{{ d.order }}</div>
              <div class="body">
                <strong>{{ d.label }}</strong>
                <p>{{ d.description }}</p>
                <small>{{ requiredNames(d) }}</small>
              </div>
              <div class="act">
                <button type="button" class="ghost" (click)="downloadSample(d)"><i class="pi pi-download" aria-hidden="true"></i> Sample file</button>
                <button type="button" class="btn-primary" (click)="pick(d)"><i class="pi pi-upload" aria-hidden="true"></i> Import</button>
              </div>
            </article>
          }
        </div>
      }
    }

    @if (step() >= 2 && selected(); as ds) {
      <section class="panel">
        <header>
          <div><span class="chip">{{ ds.order }}</span> <strong>{{ ds.label }}</strong></div>
          <div class="hbtns">
            <button type="button" class="ghost" (click)="downloadSample(ds)"><i class="pi pi-download" aria-hidden="true"></i> Sample file</button>
            <button type="button" class="ghost" (click)="restart()">Choose other data</button>
          </div>
        </header>

        <div class="filebox">
          <label class="drop">
            <i class="pi pi-file" aria-hidden="true"></i>
            <span>{{ fileName() || 'Choose a CSV file' }}</span>
            <input type="file" accept=".csv,.txt,text/csv" (change)="onFile($event)" />
          </label>
          <small>In Excel use File → Save As → “CSV UTF-8”. Up to 5000 rows at a time. Keep phone numbers and admission numbers formatted as text.</small>
          @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }
        </div>

        @if (headers().length) {
          <h3>Match your columns <small>{{ rawRows().length }} rows found</small></h3>
          <div class="map">
            @for (f of ds.fields; track f.key) {
              <label class="mrow" [class.bad]="f.required && mapping[f.key] === -1">
                <span class="mname">{{ f.label }} @if (f.required) { <em>required</em> }<small>{{ f.help }}</small></span>
                <select [ngModel]="mapping[f.key]" (ngModelChange)="setMap(f.key, $event)" [attr.aria-label]="'Column for ' + f.label">
                  <option [ngValue]="-1">— Not in my file —</option>
                  @for (h of headers(); track $index) { <option [ngValue]="$index">{{ h }}</option> }
                </select>
                <span class="sample">{{ sampleOf(f.key) }}</span>
              </label>
            }
          </div>

          <h3>Options</h3>
          <div class="opts">
            @if (hasDate(ds)) {
              <label>Date format in my file
                <select [(ngModel)]="dateFormat" (ngModelChange)="changed()">
                  <option value="dmy">Day / Month / Year (05/06/2014)</option>
                  <option value="mdy">Month / Day / Year (06/05/2014)</option>
                </select>
              </label>
            }
            <label class="chk"><input type="checkbox" [(ngModel)]="createMissing" (ngModelChange)="changed()" /> Create missing records (classes, sections, departments, fee heads, categories)</label>
            <label class="chk"><input type="checkbox" [(ngModel)]="updateExisting" (ngModelChange)="changed()" /> Update existing records that have the same code, instead of skipping them</label>
            <label class="chk"><input type="checkbox" [(ngModel)]="skipBad" (ngModelChange)="changed()" /> Import the good rows and skip the bad ones (otherwise one bad row stops everything)</label>
          </div>

          <div class="runbar">
            @if (missingRequired().length) { <span class="warn">Match these first: {{ missingRequired().join(', ') }}</span> }
            <button type="button" class="btn-primary" (click)="run(true)" [disabled]="busy() || missingRequired().length > 0">
              <i class="pi pi-check-square" aria-hidden="true"></i> {{ busy() && !result() ? 'Checking…' : 'Check file' }}
            </button>
          </div>
        }
      </section>
    }

    @if (result(); as r) {
      <section class="panel result">
        @if (r.saved) {
          <div class="ok" role="status"><i class="pi pi-check-circle" aria-hidden="true"></i> Import finished. {{ r.created }} added, {{ r.updated }} updated, {{ r.skipped }} left unchanged@if (r.errors.length) {, {{ r.errors.length }} skipped with errors}.</div>
        } @else {
          <h3>{{ r.dryRun ? 'Check result' : 'Result' }} <small>nothing has been saved yet</small></h3>
        }
        <div class="tiles">
          <div class="tile t-all"><i class="pi pi-list" aria-hidden="true"></i><span>Rows read</span><strong>{{ r.total }}</strong></div>
          <div class="tile t-new"><i class="pi pi-plus-circle" aria-hidden="true"></i><span>{{ r.saved ? 'Added' : 'Will be added' }}</span><strong>{{ r.created }}</strong></div>
          <div class="tile t-upd"><i class="pi pi-sync" aria-hidden="true"></i><span>{{ r.saved ? 'Updated' : 'Will be updated' }}</span><strong>{{ r.updated }}</strong></div>
          <div class="tile t-skip"><i class="pi pi-minus-circle" aria-hidden="true"></i><span>Unchanged</span><strong>{{ r.skipped }}</strong></div>
          <div class="tile t-err"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i><span>Rows with errors</span><strong>{{ r.errors.length }}</strong></div>
        </div>
        @for (n of r.notes; track n) { <p class="note"><i class="pi pi-info-circle" aria-hidden="true"></i> {{ n }}</p> }

        @if (r.errors.length) {
          <div class="errs">
            <div class="errhead"><strong>Rows to fix</strong>
              <button type="button" class="ghost" (click)="downloadErrors(r)"><i class="pi pi-download" aria-hidden="true"></i> Download list</button></div>
            <ul>
              @for (e of r.errors.slice(0, 100); track $index) { <li><b>Row {{ e.row }}</b> {{ e.message }}</li> }
            </ul>
            @if (r.errors.length > 100) { <small>Showing the first 100. Download the list to see all {{ r.errors.length }}.</small> }
          </div>
        }

        @if (!r.saved) {
          <div class="runbar">
            @if (!canImport(r)) {
              <span class="warn">{{ r.errors.length && !skipBad ? 'Fix the rows above in your file and check again, or tick “skip the bad ones”.' : 'There is nothing to import.' }}</span>
            }
            <button type="button" class="ghost" (click)="result.set(null)">Back</button>
            <button type="button" class="btn-primary" (click)="run(false)" [disabled]="busy() || !canImport(r)">
              <i class="pi pi-upload" aria-hidden="true"></i> {{ busy() ? 'Importing…' : 'Import now' }}
            </button>
          </div>
        } @else {
          <div class="runbar">
            <button type="button" class="ghost" (click)="restart()">Import something else</button>
            @if (nextDataset(); as nx) { <button type="button" class="btn-primary" (click)="pick(nx)">Next: {{ nx.label }}</button> }
          </div>
        }
      </section>
    }
  `,
  styles: [`
    .steps { display: flex; gap: 8px; list-style: none; padding: 0; margin: 0 0 14px; flex-wrap: wrap; }
    .steps li { display: flex; gap: 8px; align-items: center; padding: 8px 14px; border-radius: 999px; background: var(--surface); border: 1px solid var(--line); color: var(--muted); font-weight: 650; font-size: 13px; }
    .steps li b { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: var(--line); color: var(--ink); font-size: 12px; }
    .steps li.on { color: var(--primary); border-color: var(--primary); } .steps li.on b { background: var(--primary); color: #fff; }
    .steps li.done b { background: #10b981; color: #fff; }
    .tip { display: flex; gap: 10px; align-items: flex-start; padding: 10px 14px; margin-bottom: 14px; background: var(--primary-soft); border-radius: 12px; font-size: 13px; }
    .tip i { color: var(--primary); margin-top: 2px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .card { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--primary); border-radius: 14px; padding: 14px 16px; box-shadow: var(--shadow-sm); }
    .num { width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; font-weight: 800; color: var(--primary); background: var(--primary-soft); }
    .body p { margin: 4px 0; color: var(--muted); font-size: 13px; } .body small { color: var(--muted); font-size: 12px; }
    .act { grid-column: 1 / -1; display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
    .ghost { display: inline-flex; gap: 6px; align-items: center; height: 38px; padding: 0 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-weight: 650; cursor: pointer; }
    .btn-primary { height: 38px; }
    .panel { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 16px; margin-bottom: 14px; box-shadow: var(--shadow-sm); }
    .panel header { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
    .hbtns { display: flex; gap: 8px; flex-wrap: wrap; }
    .chip { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; background: var(--primary-soft); color: var(--primary); font-weight: 800; font-size: 12px; margin-right: 6px; }
    .filebox { display: grid; gap: 8px; }
    .drop { display: flex; gap: 10px; align-items: center; padding: 16px; border: 2px dashed var(--line); border-radius: 14px; cursor: pointer; font-weight: 650; }
    .drop i { color: var(--primary); font-size: 20px; } .drop input { margin-left: auto; max-width: 220px; }
    .filebox small { color: var(--muted); }
    h3 { margin: 18px 0 8px; font-size: 15px; } h3 small { color: var(--muted); font-weight: 500; margin-left: 8px; }
    .map { display: grid; gap: 8px; }
    .mrow { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr); gap: 10px; align-items: center; padding: 8px 10px; border: 1px solid var(--line); border-radius: 12px; }
    .mrow.bad { border-color: #f59e0b; background: #fffbeb; }
    .mname { display: grid; font-weight: 650; font-size: 13px; } .mname small { color: var(--muted); font-weight: 400; font-size: 12px; }
    .mname em { font-style: normal; font-size: 10px; font-weight: 800; color: #b45309; background: #fef3c7; padding: 1px 6px; border-radius: 999px; margin-left: 4px; }
    .sample { color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    input[type=text], select { font: inherit; font-size: 14px; height: 40px; padding: 0 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); box-sizing: border-box; min-width: 0; }
    .opts { display: grid; gap: 10px; } .opts label { display: grid; gap: 5px; font-size: 13px; font-weight: 650; }
    .opts .chk { display: flex; gap: 8px; align-items: flex-start; font-weight: 500; }
    .runbar { display: flex; gap: 10px; justify-content: flex-end; align-items: center; margin-top: 16px; flex-wrap: wrap; }
    .warn { color: #b45309; font-size: 13px; margin-right: auto; }
    .tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin: 10px 0; }
    .tile { --c: #047857; display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; align-items: center; background: var(--surface); border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 14px; padding: 12px; }
    .tile i { grid-row: span 2; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 11px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
    .tile span { font-size: 12px; font-weight: 700; color: var(--muted); } .tile strong { font-size: 24px; line-height: 1; }
    .t-all { --c: #0369a1; } .t-new { --c: #10b981; } .t-upd { --c: #7c3aed; } .t-skip { --c: #64748b; } .t-err { --c: #dc2626; }
    .note { display: flex; gap: 8px; margin: 6px 0; font-size: 13px; color: var(--muted); } .note i { color: var(--primary); margin-top: 2px; }
    .errs { margin-top: 12px; border: 1px solid #fecaca; background: #fef2f2; border-radius: 12px; padding: 10px 14px; }
    .errhead { display: flex; justify-content: space-between; align-items: center; }
    .errs ul { margin: 8px 0 0; padding-left: 18px; max-height: 280px; overflow: auto; font-size: 13px; } .errs li { margin: 3px 0; }
    .ok { display: flex; gap: 8px; align-items: center; background: var(--success-soft); color: var(--success); padding: 10px 14px; border-radius: 10px; font-size: 14px; font-weight: 650; }
    .alert { display: flex; gap: 12px; align-items: center; background: var(--warn-soft); color: var(--warn); padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; font-size: 13px; }
    .skeleton { display: grid; gap: 10px; } .skeleton span { height: 84px; border-radius: 14px; background: linear-gradient(90deg, var(--primary-soft), var(--surface), var(--primary-soft)); background-size: 200% 100%; animation: shine 1.2s ease infinite; }
    @keyframes shine { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (max-width: 800px) { .grid { grid-template-columns: 1fr; } .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } .mrow { grid-template-columns: 1fr; } }
  `]
})
export class DataImportComponent implements OnInit {
  datasets = signal<any[]>([]);
  loading = signal(true);
  loadError = signal<string | null>(null);
  selected = signal<any | null>(null);
  step = signal(1);
  fileName = signal('');
  headers = signal<string[]>([]);
  rawRows = signal<string[][]>([]);
  mapping: Record<string, number> = {};
  dateFormat = 'dmy';
  createMissing = false;
  updateExisting = false;
  skipBad = false;
  result = signal<any | null>(null);
  busy = signal(false);
  error = signal<string | null>(null);

  constructor(private api: ApiService, private ctx: SchoolContextService) {}

  ngOnInit() { this.loadDatasets(); }

  loadDatasets() {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.getImportDatasets(this.ctx.schoolId).subscribe({
      next: list => { this.datasets.set([...list].sort((a, b) => a.order - b.order)); this.loading.set(false); },
      error: () => { this.loading.set(false); this.loadError.set('Could not load the list of importable data.'); }
    });
  }

  requiredNames(d: any): string {
    const req = d.fields.filter((f: any) => f.required).map((f: any) => f.label);
    return 'Needs: ' + req.join(', ');
  }

  hasDate(d: any): boolean { return d.fields.some((f: any) => /date/i.test(f.key)); }

  pick(d: any) {
    this.selected.set(d);
    this.fileName.set('');
    this.headers.set([]);
    this.rawRows.set([]);
    this.mapping = {};
    this.result.set(null);
    this.error.set(null);
    this.step.set(2);
  }

  restart() {
    this.selected.set(null);
    this.result.set(null);
    this.headers.set([]);
    this.rawRows.set([]);
    this.fileName.set('');
    this.error.set(null);
    this.step.set(1);
  }

  nextDataset(): any | null {
    const cur = this.selected();
    if (!cur) return null;
    return this.datasets().find(d => d.order === cur.order + 1) ?? null;
  }

  async onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    this.result.set(null);
    this.error.set(null);
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      this.error.set('Excel files cannot be read directly. Open it in Excel and use File → Save As → CSV UTF-8, then choose that file.');
      return;
    }
    const text = await file.text();
    const table = this.parseCsv(text);
    if (table.length < 2) { this.error.set('The file needs a header row and at least one data row.'); return; }
    if (table.length - 1 > 5000) { this.error.set('This file has more than 5000 rows. Split it into smaller files.'); return; }
    this.fileName.set(file.name);
    this.headers.set(table[0].map((h, i) => (h.trim() || 'Column ' + (i + 1))));
    this.rawRows.set(table.slice(1));
    this.automap();
  }

  /** Reads CSV with quotes, a leading byte-order mark and comma, semicolon or tab separators. */
  private parseCsv(text: string): string[][] {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
    const delim = [',', ';', '\t'].map(d => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(x => x.trim() !== '')) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some(x => x.trim() !== '')) rows.push(row);
    return rows;
  }

  private automap() {
    const ds = this.selected();
    const heads = this.headers().map(h => norm(h));
    const used = new Set<number>();
    const map: Record<string, number> = {};
    // Exact label or key first, then the known alternative names.
    for (const f of ds.fields) {
      const idx = heads.findIndex((h, i) => !used.has(i) && (h === norm(f.label) || h === norm(f.key)));
      map[f.key] = idx;
      if (idx >= 0) used.add(idx);
    }
    for (const f of ds.fields) {
      if (map[f.key] >= 0) continue;
      const names = (ALIASES[f.key] ?? []).map(norm);
      const idx = heads.findIndex((h, i) => !used.has(i) && names.includes(h));
      map[f.key] = idx;
      if (idx >= 0) used.add(idx);
    }
    this.mapping = map;
  }

  setMap(key: string, idx: number) { this.mapping[key] = idx; this.result.set(null); }
  changed() { this.result.set(null); }

  missingRequired(): string[] {
    const ds = this.selected();
    if (!ds) return [];
    return ds.fields.filter((f: any) => f.required && (this.mapping[f.key] ?? -1) === -1).map((f: any) => f.label);
  }

  sampleOf(key: string): string {
    const idx = this.mapping[key] ?? -1;
    if (idx < 0) return '';
    const first = this.rawRows()[0];
    return first && first[idx] ? 'e.g. ' + first[idx] : '';
  }

  canImport(r: any): boolean {
    return (r.errors.length === 0 || this.skipBad) && (r.created + r.updated) > 0;
  }

  run(dry: boolean) {
    const ds = this.selected();
    if (!ds || this.busy()) return;
    const rows = this.rawRows().map(cells => {
      const o: Record<string, string> = {};
      for (const f of ds.fields) {
        const idx = this.mapping[f.key] ?? -1;
        if (idx >= 0) o[f.key] = (cells[idx] ?? '').trim();
      }
      return o;
    });
    this.busy.set(true);
    this.error.set(null);
    const body = {
      rows, dryRun: dry,
      options: { dateFormat: this.dateFormat, createMissing: this.createMissing, updateExisting: this.updateExisting, skipBadRows: this.skipBad }
    };
    this.api.runImport(this.ctx.schoolId, ds.key, body).subscribe({
      next: res => { this.busy.set(false); this.result.set(res); this.step.set(3); },
      error: e => { this.busy.set(false); this.error.set(e?.error?.error || 'The import could not be completed. Nothing was saved.'); }
    });
  }

  downloadSample(d: any) {
    this.api.downloadImportTemplate(this.ctx.schoolId, d.key).subscribe({
      next: blob => this.saveBlob(blob, `sample-${d.key}.csv`),
      error: () => this.loadError.set('Could not download the sample file.')
    });
  }

  downloadErrors(r: any) {
    const esc = (v: string) => '"' + String(v).replace(/"/g, '""') + '"';
    const lines = ['Row,Problem', ...r.errors.map((e: any) => `${e.row},${esc(e.message)}`)];
    this.saveBlob(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv' }), `import-errors-${r.dataset}.csv`);
  }

  private saveBlob(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }
}
