import { Component, Input, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../core/auth/auth.service';
import { ApiService } from '../../core/services/api.service';

export type PortalRole = 'admin' | 'teacher' | 'student' | 'parent' | 'frontOffice';

interface PortalConfig {
  title: string;
  subtitle: string;
  icon: string;
  roleHint: string;
  dashboardRoute: string;
}

const PORTAL_CONFIG: Record<PortalRole, PortalConfig> = {
  admin: {
    title: 'Admin Portal',
    subtitle: 'School operations, finance and people',
    icon: 'pi pi-building',
    roleHint: 'SchoolAdmin · Finance · HR',
    dashboardRoute: '/dashboard',
  },
  teacher: {
    title: 'Teacher Portal',
    subtitle: 'Attendance, homework and gradebook',
    icon: 'pi pi-book',
    roleHint: 'Teacher · Attendance officer',
    dashboardRoute: '/teacher/dashboard',
  },
  student: {
    title: 'Student Portal',
    subtitle: 'Timetable, homework, fees and results',
    icon: 'pi pi-user',
    roleHint: 'Student',
    dashboardRoute: '/student/dashboard',
  },
  parent: {
    title: 'Parent Portal',
    subtitle: 'Your children, attendance, fees and transport',
    icon: 'pi pi-home',
    roleHint: 'Parent · Guardian',
    dashboardRoute: '/parent/dashboard',
  },
  frontOffice: {
    title: 'Front Office Portal',
    subtitle: 'Verified enquiries, follow-ups and conversion',
    icon: 'pi pi-inbox',
    roleHint: 'Front office · Admission counselor',
    dashboardRoute: '/enquiries',
  },
};

@Component({
  selector: 'app-portal-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="login-page">
      <main class="login-shell">
        <section class="brand-panel" aria-label="EduCampus sign-in">
          <a routerLink="/" class="brand-lockup" aria-label="EduCampus home">
            <span class="brand-mark"><i class="pi pi-building" aria-hidden="true"></i></span>
            <span>EduCampus</span>
          </a>

          <div class="brand-message">
            <span class="brand-eyebrow"><span class="status-dot"></span> SCHOOL MANAGEMENT</span>
            <span class="portal-mark"><i [class]="cfg.icon" aria-hidden="true"></i></span>
            <h2>{{ schoolName() || 'Your school, connected' }}</h2>
            <p>{{ cfg.subtitle }}</p>
            <span class="role-hint">{{ cfg.roleHint }}</span>
          </div>

          <div class="brand-footer">
            <span>Secure access for your school community</span>
            <a routerLink="/" class="back-home"><i class="pi pi-arrow-left" aria-hidden="true"></i> Back to website</a>
          </div>
        </section>

        <section class="login-panel" aria-labelledby="login-title">
          <div class="login-content">
            <a routerLink="/" class="mobile-brand" aria-label="EduCampus home">
              <span class="brand-mark"><i class="pi pi-building" aria-hidden="true"></i></span>
              <span>EduCampus</span>
            </a>

            <header class="card-header">
              <span class="portal-label"><i [class]="cfg.icon" aria-hidden="true"></i>{{ cfg.title }}</span>
              <h1 id="login-title">Sign in to your account</h1>
              <p>Use your school account to continue.</p>
            </header>

            <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
              <div class="field">
                <label for="school-code">School code</label>
                <input id="school-code" formControlName="schoolCode" placeholder="Enter your school code"
                  autocomplete="organization" autocapitalize="none" spellcheck="false" (blur)="previewSchool()"
                  [class.invalid]="touched && form.get('schoolCode')?.invalid"
                  [attr.aria-invalid]="touched && form.get('schoolCode')?.invalid"
                  [attr.aria-describedby]="touched && form.get('schoolCode')?.invalid ? 'school-code-error' : 'school-code-hint'" />
                <span id="school-code-hint" class="field-hint">Use the code provided by your school.</span>
                @if (touched && form.get('schoolCode')?.invalid) {
                  <span id="school-code-error" class="field-error">Enter your school code.</span>
                }
                @if (schoolLookupLoading()) {
                  <span class="school-state" role="status"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Checking school code</span>
                } @else if (schoolName()) {
                  <span class="school-chip"><i class="pi pi-check-circle" aria-hidden="true"></i>{{ schoolName() }}</span>
                } @else if (schoolLookupError()) {
                  <span class="school-state lookup-error" role="status">{{ schoolLookupError() }}</span>
                }
              </div>

              @if (schools().length > 1) {
                <div class="field">
                  <label for="school-select">School</label>
                  <select id="school-select" formControlName="schoolId" (change)="onSchoolChanged()">
                    @for (s of schools(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
                  </select>
                </div>
              }

              @if (selectedCampuses().length > 0) {
                <div class="field">
                  <label for="campus-select">Campus <span class="optional">(optional)</span></label>
                  <select id="campus-select" formControlName="campusId">
                    <option value="">Choose a campus</option>
                    @for (campus of selectedCampuses(); track campus.id) {
                      <option [value]="campus.id">{{ campus.name }}</option>
                    }
                  </select>
                </div>
              }

              <div class="field">
                <label for="email">Email address</label>
                <input id="email" formControlName="email" type="email" placeholder="you@school.edu"
                  autocomplete="username" inputmode="email"
                  [class.invalid]="touched && form.get('email')?.invalid"
                  [attr.aria-invalid]="touched && form.get('email')?.invalid"
                  [attr.aria-describedby]="touched && form.get('email')?.invalid ? 'email-error' : null" />
                @if (touched && form.get('email')?.hasError('required')) {
                  <span id="email-error" class="field-error">Enter your email address.</span>
                } @else if (touched && form.get('email')?.hasError('email')) {
                  <span id="email-error" class="field-error">Enter a valid email address.</span>
                }
              </div>

              <div class="field">
                <label for="password">Password</label>
                <div class="password-field">
                  <input id="password" formControlName="password" [type]="showPw ? 'text' : 'password'"
                    placeholder="Enter your password" autocomplete="current-password"
                    [class.invalid]="touched && form.get('password')?.invalid"
                    [attr.aria-invalid]="touched && form.get('password')?.invalid"
                    [attr.aria-describedby]="touched && form.get('password')?.invalid ? 'password-error' : null" />
                  <button type="button" class="password-toggle" (click)="showPw = !showPw"
                    [attr.aria-label]="showPw ? 'Hide password' : 'Show password'"
                    [attr.aria-pressed]="showPw">
                    <i [class]="showPw ? 'pi pi-eye-slash' : 'pi pi-eye'" aria-hidden="true"></i>
                  </button>
                </div>
                @if (touched && form.get('password')?.invalid) {
                  <span id="password-error" class="field-error">Enter your password.</span>
                }
              </div>

              @if (error()) {
                <div class="error-banner" role="alert">
                  <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
                  <span>{{ error() }}</span>
                </div>
              }

              <button type="submit" class="submit-btn" [disabled]="loading()" [attr.aria-busy]="loading()">
                @if (loading()) {
                  <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
                  <span>Signing in</span>
                } @else {
                  <span>Continue</span>
                  <i class="pi pi-arrow-right" aria-hidden="true"></i>
                }
              </button>
              <div class="form-footer">
                <span>Having trouble signing in?</span>
                <a routerLink="/forgot-password" class="forgot-link">Reset password</a>
              </div>
            </form>

            <nav class="portal-switch" aria-label="Other sign-in portals">
              <span class="portal-switch-label">OTHER PORTALS</span>
              <div class="portal-links">
                @if (role !== 'admin') { <a routerLink="/admin/login">Admin</a> }
                @if (role !== 'teacher') { <a routerLink="/teacher/login">Teacher</a> }
                @if (role !== 'student') { <a routerLink="/student/login">Student</a> }
                @if (role !== 'parent') { <a routerLink="/parent/login">Parent</a> }
                @if (role !== 'frontOffice') { <a routerLink="/front-office/login">Front office</a> }
              </div>
            </nav>
          </div>
        </section>
      </main>
    </div>
  `,
  styles: [`
    :host { display: block; min-height: 100svh; }
    .login-page {
      display: grid;
      min-height: 100svh;
      place-items: center;
      padding: 32px;
      background:
        radial-gradient(circle at 8% 12%, color-mix(in srgb, var(--primary) 10%, transparent), transparent 28rem),
        var(--canvas);
    }
    .login-shell {
      display: grid;
      grid-template-columns: minmax(300px, .88fr) minmax(420px, 1.12fr);
      width: min(1080px, 100%);
      min-height: 660px;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 24px;
      background: var(--surface);
      box-shadow: var(--shadow);
    }
    .brand-panel {
      position: relative;
      isolation: isolate;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 40px;
      overflow: hidden;
      padding: 40px;
      background:
        radial-gradient(circle at 88% 18%, color-mix(in srgb, var(--primary) 38%, transparent), transparent 19rem),
        var(--navy);
      color: var(--white);
    }
    .brand-panel::after {
      position: absolute;
      z-index: -1;
      right: -80px;
      bottom: -130px;
      width: 340px;
      height: 340px;
      border: 1px solid color-mix(in srgb, var(--white) 12%, transparent);
      border-radius: 50%;
      box-shadow: 0 0 0 36px color-mix(in srgb, var(--white) 3%, transparent),
        0 0 0 72px color-mix(in srgb, var(--white) 2%, transparent);
      content: '';
    }
    .brand-lockup, .mobile-brand {
      display: inline-flex;
      align-items: center;
      gap: 11px;
      width: fit-content;
      color: inherit;
      font-size: 17px;
      font-weight: 700;
      letter-spacing: -.02em;
      text-decoration: none;
    }
    .brand-mark {
      display: grid;
      width: 38px;
      height: 38px;
      place-items: center;
      border: 1px solid color-mix(in srgb, var(--white) 22%, transparent);
      border-radius: 12px;
      background: color-mix(in srgb, var(--white) 10%, transparent);
      color: var(--white);
      font-size: 15px;
    }
    .brand-message { display: grid; justify-items: start; gap: 18px; max-width: 360px; }
    .brand-eyebrow, .portal-switch-label {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: .12em;
    }
    .brand-eyebrow { color: color-mix(in srgb, var(--white) 68%, transparent); }
    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--success);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--success) 18%, transparent);
    }
    .portal-mark {
      display: grid;
      width: 52px;
      height: 52px;
      margin-top: 14px;
      place-items: center;
      border: 1px solid color-mix(in srgb, var(--white) 18%, transparent);
      border-radius: 16px;
      background: color-mix(in srgb, var(--white) 9%, transparent);
      color: var(--white);
      font-size: 20px;
    }
    .brand-message h2 {
      margin: 0;
      color: var(--white);
      font-size: clamp(26px, 3vw, 34px);
      font-weight: 650;
      letter-spacing: -.04em;
      line-height: 1.16;
    }
    .brand-message p {
      max-width: 34ch;
      margin: -6px 0 0;
      color: color-mix(in srgb, var(--white) 72%, transparent);
      font-size: 15px;
      line-height: 1.65;
    }
    .role-hint {
      padding: 8px 11px;
      border: 1px solid color-mix(in srgb, var(--white) 16%, transparent);
      border-radius: 999px;
      background: color-mix(in srgb, var(--white) 8%, transparent);
      color: color-mix(in srgb, var(--white) 88%, transparent);
      font-size: 11px;
      font-weight: 600;
    }
    .brand-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      color: color-mix(in srgb, var(--white) 58%, transparent);
      font-size: 11px;
    }
    .back-home {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      color: color-mix(in srgb, var(--white) 82%, transparent);
      font-weight: 600;
      text-decoration: none;
      transition: color 150ms ease;
    }
    .back-home:hover { color: var(--white); }
    .login-panel {
      display: grid;
      place-items: center;
      padding: 48px clamp(32px, 6vw, 76px);
    }
    .login-content { width: min(390px, 100%); }
    .mobile-brand { display: none; color: var(--navy); }
    .mobile-brand .brand-mark {
      border-color: color-mix(in srgb, var(--primary) 22%, transparent);
      background: var(--primary-soft);
      color: var(--primary);
    }
    .card-header { display: grid; justify-items: start; gap: 12px; margin-bottom: 30px; }
    .portal-label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--primary);
      font-size: 12px;
      font-weight: 700;
    }
    .portal-label i { font-size: 13px; }
    h1 {
      margin: 0;
      color: var(--navy);
      font-size: clamp(25px, 3vw, 30px);
      font-weight: 700;
      letter-spacing: -.04em;
      line-height: 1.2;
    }
    .card-header p { margin: -4px 0 0; color: var(--muted); font-size: 14px; }
    form { display: grid; gap: 19px; }
    .field { display: grid; gap: 7px; }
    .field label { color: var(--ink); font-size: 13px; font-weight: 600; }
    .optional { color: var(--muted); font-size: 12px; font-weight: 400; }
    .field input, .field select {
      width: 100%;
      height: 46px;
      padding: 0 13px;
      border: 1px solid var(--line);
      border-radius: 9px;
      outline: none;
      background: var(--surface);
      color: var(--ink);
      font-size: 14px;
      transition: border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease;
    }
    .field input::placeholder { color: color-mix(in srgb, var(--muted) 78%, transparent); }
    .field input:focus, .field select:focus {
      border-color: var(--primary);
      box-shadow: var(--focus);
    }
    .field input.invalid { border-color: var(--danger); background: var(--danger-soft); }
    .field input:-webkit-autofill,
    .field input:-webkit-autofill:hover,
    .field input:-webkit-autofill:focus {
      -webkit-text-fill-color: var(--ink);
      caret-color: var(--ink);
      box-shadow: 0 0 0 1000px var(--surface) inset;
      transition: background-color 9999s ease-out;
    }
    .field-hint, .school-state, .school-chip, .field-error { font-size: 12px; line-height: 1.45; }
    .field-hint { color: var(--muted); }
    .field-error { color: var(--danger); }
    .school-state, .school-chip { display: inline-flex; align-items: center; gap: 7px; }
    .school-state { color: var(--muted); }
    .school-chip { color: var(--success); font-weight: 600; }
    .lookup-error { color: var(--warn); }
    .password-field { position: relative; }
    .password-field input { padding-right: 48px; }
    .password-toggle {
      position: absolute;
      top: 50%;
      right: 7px;
      display: grid;
      width: 34px;
      height: 34px;
      transform: translateY(-50%);
      place-items: center;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--muted);
      cursor: pointer;
      transition: background-color 150ms ease, color 150ms ease;
    }
    .password-toggle:hover { background: var(--primary-soft); color: var(--primary); }
    .password-toggle:focus-visible { outline: none; box-shadow: var(--focus); }
    .error-banner {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      padding: 12px 14px;
      border: 1px solid color-mix(in srgb, var(--danger) 24%, transparent);
      border-radius: 9px;
      background: var(--danger-soft);
      color: var(--danger);
      font-size: 13px;
      line-height: 1.45;
    }
    .error-banner i { margin-top: 2px; }
    .submit-btn {
      display: flex;
      min-height: 48px;
      align-items: center;
      justify-content: center;
      gap: 10px;
      margin-top: 2px;
      border: 0;
      border-radius: 9px;
      background: var(--primary);
      color: var(--white);
      font-size: 14px;
      font-weight: 650;
      cursor: pointer;
      transition: background-color 150ms ease, box-shadow 150ms ease, transform 150ms ease;
    }
    .submit-btn:hover:not(:disabled) { background: var(--primary-hover); box-shadow: var(--shadow-sm); }
    .submit-btn:active:not(:disabled) { transform: translateY(1px); }
    .submit-btn:focus-visible { outline: none; box-shadow: var(--focus); }
    .submit-btn:disabled { cursor: not-allowed; opacity: .7; }
    .form-footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; color: var(--muted); font-size: 12px; }
    .forgot-link { color: var(--primary); font-weight: 650; text-decoration: none; }
    .forgot-link:hover { text-decoration: underline; }
    .portal-switch { margin-top: 30px; padding-top: 20px; border-top: 1px solid var(--line); }
    .portal-switch-label { color: var(--muted); font-size: 10px; }
    .portal-links { display: flex; flex-wrap: wrap; gap: 9px 18px; margin-top: 12px; }
    .portal-links a {
      color: var(--muted);
      font-size: 12px;
      font-weight: 550;
      text-decoration: none;
      transition: color 150ms ease;
    }
    .portal-links a:hover { color: var(--primary); text-decoration: underline; }
    @media (max-width: 820px) {
      .login-page { padding: 20px; }
      .login-shell { grid-template-columns: minmax(260px, .78fr) minmax(360px, 1.22fr); }
      .brand-panel { padding: 30px; }
      .login-panel { padding: 40px 32px; }
    }
    @media (max-width: 680px) {
      .login-page { padding: 14px; }
      .login-shell { display: block; min-height: 0; border-radius: 18px; }
      .brand-panel { display: none; }
      .login-panel { display: block; padding: 28px clamp(20px, 6vw, 36px); }
      .login-content { margin: 0 auto; }
      .mobile-brand { display: inline-flex; margin-bottom: 34px; }
      .card-header { gap: 10px; margin-bottom: 26px; }
    }
    @media (max-width: 380px) {
      .login-page { padding: 0; }
      .login-shell { min-height: 100svh; border: 0; border-radius: 0; }
      .login-panel { padding: 24px 20px; }
      .mobile-brand { margin-bottom: 28px; }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; }
    }
  `]
})
export class PortalLoginComponent implements OnInit {
  @Input() role: PortalRole = 'admin';
  cfg!: PortalConfig;
  form = this.fb.group({
    schoolCode: ['bright-future', Validators.required],
    schoolId: [''],
    campusId: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  loading = signal(false);
  error = signal<string | null>(null);
  schoolName = signal<string | null>(null);
  schoolLookupLoading = signal(false);
  schoolLookupError = signal<string | null>(null);
  schools = signal<Array<{ id: string; name: string; campuses: Array<{ id: string; name: string }> }>>([]);
  showPw = false;
  touched = false;

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private api: ApiService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit() {
    this.cfg = PORTAL_CONFIG[this.role];
    const fromQuery = this.route.snapshot.queryParamMap.get('school');
    if (fromQuery) this.form.patchValue({ schoolCode: fromQuery });
    if (this.auth.isLoggedIn) this.router.navigate([this.cfg.dashboardRoute]);
    this.previewSchool();
  }

  previewSchool() {
    const code = this.form.value.schoolCode?.trim();
    if (!code) {
      this.schoolName.set(null);
      this.schools.set([]);
      this.schoolLookupError.set(null);
      return;
    }
    this.schoolLookupLoading.set(true);
    this.schoolLookupError.set(null);
    this.api.resolveSchool(code).subscribe({
      next: (t) => {
        const resolvedName = t.school?.name ?? t.tenantName ?? null;
        this.schoolName.set(resolvedName);
        const available = (t.schools ?? (t.school ? [{ ...t.school, campuses: [] }] : []))
          .map((s: any) => ({ id: s.id, name: s.name, campuses: s.campuses ?? [] }));
        this.schools.set(available);
        const currentId = this.form.value.schoolId;
        const selected = available.find((s: { id: string; name: string; campuses: Array<{ id: string; name: string }> }) => s.id === currentId) ?? available[0];
        this.form.patchValue({ schoolId: selected?.id ?? '', campusId: '' });
        this.schoolLookupLoading.set(false);
        if (!resolvedName) this.schoolLookupError.set('We could not confirm this school code. You can still try signing in.');
      },
      error: () => {
        this.schoolName.set(null);
        this.schools.set([]);
        this.form.patchValue({ schoolId: '', campusId: '' });
        this.schoolLookupLoading.set(false);
        this.schoolLookupError.set('We could not confirm this school code. You can still try signing in.');
      }
    });
  }

  selectedCampuses() {
    const schoolId = this.form.value.schoolId;
    return this.schools().find(s => s.id === schoolId)?.campuses ?? [];
  }

  onSchoolChanged() {
    this.form.patchValue({ campusId: '' });
    const selected = this.schools().find(s => s.id === this.form.value.schoolId);
    if (selected) this.schoolName.set(selected.name);
  }

  submit() {
    this.touched = true;
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    const { schoolCode, schoolId, campusId, email, password } = this.form.value;

    this.auth.login(
      email!, password!, schoolCode!.trim().toLowerCase(), this.role,
      schoolId || undefined, campusId || undefined
    ).subscribe({
      next: () => this.router.navigate([this.destination()]),
      error: (err) => {
        this.error.set(err?.error?.error ?? 'Invalid school code or credentials.');
        this.loading.set(false);
      }
    });
  }

  private destination(): string {
    const roles = this.auth.user()?.roles ?? [];
    const expected: Record<PortalRole, string[]> = {
      admin: ['SchoolAdmin','PlatformSuperAdmin','Accountant','HRManager','AdmissionOfficer','TransportManager','FrontOffice'],
      frontOffice: ['FrontOffice','AdmissionOfficer','SchoolAdmin'],
      teacher: ['Teacher','AttendanceOfficer'],
      student: ['Student'],
      parent: ['Parent'],
    };
    if (expected[this.role].some(r => roles.includes(r))) return this.cfg.dashboardRoute;
    return this.auth.dashboardRoute();
  }
}
