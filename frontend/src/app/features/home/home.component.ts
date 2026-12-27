import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PublicEnquiryComponent } from '../enquiries/public-enquiry.component';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, PublicEnquiryComponent],
  template: `
    <nav class="nav">
      <div class="nav-inner">
        <a class="nav-brand" href="#top" aria-label="EduCampus home">
          <span class="nav-logo"><i class="pi pi-graduation-cap"></i></span>
          <span>{{ cms()?.school?.name || 'EduCampus' }}</span>
        </a>
        <div class="nav-links">
          <a href="#features">Features</a>
          <a href="#portals">Portals</a>
          <a href="#contact">Contact</a>
        </div>
        <div class="nav-actions">
          <a href="#contact" class="nav-demo">Book a demo</a>
          <a routerLink="/login" class="nav-cta">Sign in</a>
        </div>
      </div>
    </nav>

    <section class="hero" id="top">
      <div class="hero-inner">
        <div class="hero-content">
          <div class="hero-badge"><i class="pi pi-bolt"></i> School operations platform</div>
          <h1>{{ cms()?.branding?.heroTagline || 'The quieter way to' }}<br><span class="hero-accent">{{ cms()?.school?.name || 'run a campus' }}</span></h1>
          <p class="hero-sub">{{ cms()?.branding?.aboutText || 'One workspace for admissions, attendance, fees, parents and analytics, with school-code sign-in and a separate portal for every role.' }}</p>
          <div class="hero-actions">
            <a href="#contact" class="btn-gold">Book a demo <i class="pi pi-arrow-right"></i></a>
            <a routerLink="/login" class="btn-ghost-lg">Sign in with school code</a>
          </div>
          <ul class="hero-points">
            <li><i class="pi pi-check-circle"></i> Admissions to alumni in one place</li>
            <li><i class="pi pi-check-circle"></i> OTP-verified enquiries</li>
            <li><i class="pi pi-check-circle"></i> Role-based access and full audit trail</li>
          </ul>
        </div>

        <div class="hero-visual" aria-hidden="true">
          <div class="dashboard-preview">
            <div class="preview-topbar">
              <span class="preview-dot red"></span><span class="preview-dot yellow"></span><span class="preview-dot green"></span>
              <span class="preview-url">app.educampus.com/dashboard</span>
            </div>
            <div class="preview-body">
              <div class="preview-sidebar">
                <div class="preview-nav active"><i class="pi pi-th-large"></i> Dashboard</div>
                <div class="preview-nav"><i class="pi pi-user-plus"></i> Admissions</div>
                <div class="preview-nav"><i class="pi pi-users"></i> Students</div>
                <div class="preview-nav"><i class="pi pi-check-square"></i> Attendance</div>
                <div class="preview-nav"><i class="pi pi-wallet"></i> Fees</div>
                <div class="preview-nav"><i class="pi pi-chart-bar"></i> Analytics</div>
              </div>
              <div class="preview-main">
                <div class="preview-banner"><b>Welcome back</b><span>Here's what's happening today</span></div>
                <div class="preview-stats">
                  <div class="ps"><i class="pi pi-users" style="background:#0d9488"></i><div><b>274</b><span>Students</span></div></div>
                  <div class="ps"><i class="pi pi-id-card" style="background:#d99a1e"></i><div><b>53</b><span>Staff</span></div></div>
                  <div class="ps"><i class="pi pi-check-square" style="background:#2563eb"></i><div><b>96%</b><span>Attendance</span></div></div>
                  <div class="ps"><i class="pi pi-wallet" style="background:#16a34a"></i><div><b>₹15.2L</b><span>Fees</span></div></div>
                </div>
                <div class="preview-charts">
                  <div class="pc">
                    <span class="pc-t">Student distribution</span>
                    <div class="pc-donut"></div>
                  </div>
                  <div class="pc">
                    <span class="pc-t">Attendance</span>
                    <svg viewBox="0 0 120 50" preserveAspectRatio="none"><polyline points="0,30 12,18 24,24 36,12 48,20 60,10 72,16 84,8 96,14 108,9 120,12" fill="none" stroke="#0d9488" stroke-width="2.4" stroke-linejoin="round"/><polygon points="0,50 0,30 12,18 24,24 36,12 48,20 60,10 72,16 84,8 96,14 108,9 120,12 120,50" fill="#0d9488" opacity=".14"/></svg>
                  </div>
                  <div class="pc">
                    <span class="pc-t">Fees collected</span>
                    <div class="pc-bars"><i style="height:30%"></i><i style="height:62%"></i><i style="height:40%"></i><i style="height:74%"></i><i style="height:52%"></i><i style="height:92%"></i></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <span class="preview-note">Illustration with sample school data</span>
        </div>
      </div>
    </section>

    <section class="strip" aria-label="Highlights">
      <div class="strip-inner">
        <div><strong>5</strong><span>role workspaces</span></div>
        <div><strong>1 login</strong><span>with your school code</span></div>
        <div><strong>OTP</strong><span>verified enquiries</span></div>
        <div><strong>Full</strong><span>audit trail for key actions</span></div>
      </div>
    </section>

    <section class="features" id="features">
      <div class="section-inner">
        <div class="eyebrow-tag">Platform capabilities</div>
        <h2>Everything your school needs,<br>in one platform</h2>
        <div class="features-grid">
          @for (f of features; track f.title) {
            <div class="feature-card">
              <div class="feature-icon" [style.background]="f.bg" [style.color]="f.color"><i [class]="f.icon"></i></div>
              <h3>{{ f.title }}</h3>
              <p>{{ f.desc }}</p>
            </div>
          }
        </div>
      </div>
    </section>

    <section class="portals" id="portals">
      <div class="section-inner">
        <div class="eyebrow-tag">Access portals</div>
        <h2>One platform, five workspaces</h2>
        <p class="section-sub">Sign in with your school code. Each role sees only what they need.</p>
        <div class="portals-grid">
          <div class="portal-card admin-card">
            <div class="portal-icon"><i class="pi pi-building"></i></div>
            <h3>Admin Portal</h3>
            <p>Full school management: students, staff, fees, payroll, analytics and audit logs.</p>
            <ul>
              <li>Student &amp; staff management</li>
              <li>Fee collection &amp; reports</li>
              <li>Payroll &amp; HRMS</li>
              <li>Analytics &amp; audit trail</li>
            </ul>
            <a routerLink="/admin/login" class="portal-btn admin-btn">Sign in as Admin <i class="pi pi-arrow-right"></i></a>
          </div>
          <div class="portal-card teacher-card">
            <div class="portal-icon"><i class="pi pi-briefcase"></i></div>
            <h3>Teacher Portal</h3>
            <p>Class-level tools: mark attendance, assign homework and enter marks for your sections.</p>
            <ul>
              <li>Mark &amp; view attendance</li>
              <li>Assign homework</li>
              <li>Enter examination marks</li>
              <li>View class timetable</li>
            </ul>
            <a routerLink="/teacher/login" class="portal-btn teacher-btn">Sign in as Teacher <i class="pi pi-arrow-right"></i></a>
          </div>
          <div class="portal-card student-card">
            <div class="portal-icon"><i class="pi pi-user"></i></div>
            <h3>Student Portal</h3>
            <p>Personal dashboard: attendance record, homework, fee status and exam results.</p>
            <ul>
              <li>Attendance history</li>
              <li>Homework &amp; submissions</li>
              <li>Fee payment status</li>
              <li>Exam results</li>
            </ul>
            <a routerLink="/student/login" class="portal-btn student-btn">Sign in as Student <i class="pi pi-arrow-right"></i></a>
          </div>
          <div class="portal-card parent-card">
            <div class="portal-icon"><i class="pi pi-home"></i></div>
            <h3>Parent Portal</h3>
            <p>Family workspace: switch children, follow attendance, homework and fee status.</p>
            <ul>
              <li>Child switcher</li>
              <li>Attendance summary</li>
              <li>Fee history</li>
              <li>Homework overview</li>
            </ul>
            <a routerLink="/parent/login" class="portal-btn parent-btn">Sign in as Parent <i class="pi pi-arrow-right"></i></a>
          </div>
          <div class="portal-card office-card">
            <div class="portal-icon"><i class="pi pi-phone"></i></div>
            <h3>Front Office</h3>
            <p>OTP-verified website enquiries, call notes and the admissions pipeline.</p>
            <ul>
              <li>Lead desk</li>
              <li>Follow-up dates</li>
              <li>Assignment</li>
              <li>Live alerts</li>
            </ul>
            <a routerLink="/front-office/login" class="portal-btn office-btn">Sign in as Front Office <i class="pi pi-arrow-right"></i></a>
          </div>
        </div>
      </div>
    </section>

    <section class="contact" id="contact">
      <div class="section-inner contact-grid">
        <div class="contact-copy">
          <div class="eyebrow-tag light">Get in touch</div>
          <h2>Ready to transform your school?</h2>
          <p class="contact-sub">Tell us about your school and we will arrange a live demo around your admissions, fees and attendance.</p>
          <div class="contact-list">
            <div><i class="pi pi-envelope"></i> info&#64;educampus.school</div>
            <div><i class="pi pi-phone"></i> +91 98765 43210</div>
            <div><i class="pi pi-map-marker"></i> Available worldwide · Cloud hosted</div>
          </div>
        </div>
        <div class="cta-box">
          <app-public-enquiry schoolCode="bright-future" title="Admission, fees or general enquiry" />
        </div>
      </div>
    </section>

    <footer class="footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <span class="nav-logo small"><i class="pi pi-graduation-cap"></i></span>
          <span>EduCampus · International School ERP</span>
        </div>
        <div class="footer-links">
          <a routerLink="/admin/login">Admin</a>
          <a routerLink="/teacher/login">Teacher</a>
          <a routerLink="/student/login">Student</a>
          <a routerLink="/parent/login">Parent</a>
          <a routerLink="/front-office/login">Front office</a>
        </div>
        <div class="footer-copy">© {{ year }} EduCampus. All rights reserved.</div>
      </div>
    </footer>
  `,
  styles: [`
    :host { display: block; font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #16282c; }
    a { transition: background .15s, color .15s, opacity .15s, transform .15s; }

    .nav { position: sticky; top: 0; z-index: 100; background: rgba(255,255,255,.95); backdrop-filter: blur(12px); border-bottom: 1px solid #e3ebea; }
    .nav-inner { max-width: 1200px; margin: 0 auto; padding: 0 24px; height: 66px; display: flex; align-items: center; gap: 28px; }
    .nav-brand { display: flex; align-items: center; gap: 10px; font-size: 17px; font-weight: 800; color: #0a4147; text-decoration: none; }
    .nav-logo { width: 36px; height: 36px; border-radius: 10px; background: linear-gradient(145deg, #0e7c7b, #f4b942); display: grid; place-items: center; color: #fff; font-size: 17px; flex-shrink: 0; }
    .nav-logo.small { width: 26px; height: 26px; font-size: 12px; border-radius: 7px; }
    .nav-links { display: flex; gap: 28px; margin-left: auto; }
    .nav-links a { text-decoration: none; color: #4d6266; font-size: 14px; font-weight: 600; }
    .nav-links a:hover { color: #0a4147; }
    .nav-actions { display: flex; align-items: center; gap: 10px; }
    .nav-demo { color: #0a4147; padding: 8px 14px; border-radius: 9px; font-size: 13px; font-weight: 700; text-decoration: none; border: 1px solid #cfe0de; }
    .nav-demo:hover { background: #f0f7f6; }
    .nav-cta { background: #0a4147; color: #fff; padding: 9px 18px; border-radius: 9px; font-size: 13px; font-weight: 700; text-decoration: none; }
    .nav-cta:hover { background: #0e5a5c; }

    .hero { position: relative; overflow: hidden; background:
        radial-gradient(900px 420px at 85% 10%, rgba(244,185,66,.22), transparent 60%),
        radial-gradient(700px 400px at 0% 100%, rgba(14,124,123,.5), transparent 60%),
        linear-gradient(120deg, #072d33 0%, #0a4147 48%, #0e6b6a 100%);
      padding: 84px 24px 96px; }
    .hero::before { content: ""; position: absolute; inset: 0; background-image: radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px); background-size: 26px 26px; pointer-events: none; }
    .hero-inner { position: relative; max-width: 1200px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 56px; align-items: center; }
    .hero-badge { display: inline-flex; align-items: center; gap: 7px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.2); color: #ffe08a; font-size: 12px; font-weight: 700; padding: 7px 14px; border-radius: 999px; margin-bottom: 22px; }
    .hero h1 { font-size: clamp(34px, 4.4vw, 54px); font-weight: 900; color: #fff; line-height: 1.08; margin: 0 0 20px; letter-spacing: -1.2px; }
    .hero-accent { background: linear-gradient(90deg, #ffe08a, #a7f3d0); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; }
    .hero-sub { color: #b6d8d5; font-size: 17px; line-height: 1.7; margin: 0 0 30px; max-width: 520px; }
    .hero-actions { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 28px; }
    .btn-gold { display: inline-flex; align-items: center; gap: 9px; background: #f4b942; color: #3a2a00; padding: 14px 26px; border-radius: 12px; font-size: 15px; font-weight: 800; text-decoration: none; box-shadow: 0 10px 24px rgba(244,185,66,.35); }
    .btn-gold:hover { background: #ffc85a; transform: translateY(-1px); }
    .btn-ghost-lg { display: inline-block; background: rgba(255,255,255,.08); color: #fff; border: 1px solid rgba(255,255,255,.28); padding: 14px 24px; border-radius: 12px; font-size: 15px; font-weight: 700; text-decoration: none; }
    .btn-ghost-lg:hover { background: rgba(255,255,255,.16); }
    .hero-points { list-style: none; margin: 0; padding: 0; display: grid; gap: 9px; color: #d7efec; font-size: 14px; }
    .hero-points i { color: #6ee7b7; margin-right: 8px; }

    .hero-visual { position: relative; }
    .preview-note { display: block; margin-top: 10px; text-align: center; color: #8fc3bf; font-size: 11px; }
    .dashboard-preview { background: #fff; border-radius: 16px; box-shadow: 0 40px 80px rgba(0,0,0,.45); overflow: hidden; width: 100%; transform: perspective(1400px) rotateY(-4deg); }
    .preview-topbar { background: #f1f5f5; padding: 10px 14px; display: flex; align-items: center; gap: 6px; border-bottom: 1px solid #e3ebea; }
    .preview-dot { width: 10px; height: 10px; border-radius: 50%; }
    .preview-dot.red { background: #ff5f57; } .preview-dot.yellow { background: #febc2e; } .preview-dot.green { background: #28c840; }
    .preview-url { margin-left: 8px; font-size: 10px; color: #7a8d90; background: #fff; border: 1px solid #e3ebea; border-radius: 5px; padding: 2px 10px; }
    .preview-body { display: flex; }
    .preview-sidebar { width: 128px; background: linear-gradient(180deg, #08333a, #0b4d4f); padding: 12px 8px; flex-shrink: 0; }
    .preview-nav { display: flex; align-items: center; gap: 7px; color: #bfe3df; font-size: 10px; padding: 7px 8px; border-radius: 7px; margin-bottom: 3px; }
    .preview-nav i { font-size: 10px; }
    .preview-nav.active { background: #f4b942; color: #1b2b2e; font-weight: 800; }
    .preview-main { flex: 1; padding: 12px; min-width: 0; background: #f6f8f7; display: grid; gap: 10px; align-content: start; }
    .preview-banner { display: grid; gap: 2px; padding: 10px 12px; border-radius: 9px; border-left: 4px solid #a31d3f; background: linear-gradient(90deg, #fff 55%, #dcefe9); }
    .preview-banner b { font-size: 12px; color: #0a4147; } .preview-banner span { font-size: 9px; color: #6a7d80; }
    .preview-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .ps { display: flex; align-items: center; gap: 6px; background: #fff; border: 1px solid #e3ebea; border-radius: 9px; padding: 7px; min-width: 0; }
    .ps i { flex: none; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 7px; color: #fff; font-size: 11px; }
    .ps div { display: grid; min-width: 0; } .ps b { font-size: 12px; color: #0a4147; line-height: 1.1; } .ps span { font-size: 8px; color: #7a8d90; }
    .preview-charts { display: grid; grid-template-columns: 1fr 1.3fr 1fr; gap: 6px; }
    .pc { background: #fff; border: 1px solid #e3ebea; border-radius: 9px; padding: 8px; display: grid; gap: 6px; align-content: start; min-height: 92px; }
    .pc-t { font-size: 8.5px; font-weight: 800; color: #0a4147; }
    .pc-donut { width: 54px; height: 54px; margin: 2px auto 0; border-radius: 50%; background: conic-gradient(#2563eb 0 22%, #f59e0b 22% 62%, #10b981 62% 85%, #7c3aed 85% 100%); -webkit-mask: radial-gradient(circle 17px, transparent 98%, #000 100%); mask: radial-gradient(circle 17px, transparent 98%, #000 100%); }
    .pc svg { width: 100%; height: 54px; }
    .pc-bars { display: flex; align-items: flex-end; gap: 4px; height: 54px; }
    .pc-bars i { flex: 1; border-radius: 3px 3px 0 0; background: linear-gradient(180deg, #0d9488, #8fd3cb); }

    .strip { background: #fff; border-bottom: 1px solid #e3ebea; }
    .strip-inner { max-width: 1200px; margin: 0 auto; padding: 22px 24px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
    .strip-inner div { display: grid; gap: 2px; padding-left: 16px; border-left: 3px solid #f4b942; }
    .strip-inner strong { font-size: 20px; font-weight: 900; color: #0a4147; }
    .strip-inner span { font-size: 12px; color: #6a7d80; }

    .features { background: #f4f8f7; padding: 96px 24px; }
    .section-inner { max-width: 1200px; margin: 0 auto; }
    .eyebrow-tag { font-size: 12px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase; color: #0e7c7b; margin-bottom: 12px; }
    .eyebrow-tag.light { color: #ffe08a; }
    .features h2, .portals h2 { font-size: clamp(28px, 3.2vw, 38px); font-weight: 900; color: #0a4147; margin: 0 0 44px; line-height: 1.18; letter-spacing: -.6px; }
    .section-sub { color: #5c7074; font-size: 16px; margin: -28px 0 44px; line-height: 1.6; }
    .features-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 18px; }
    .feature-card { background: #fff; border: 1px solid #e3ebea; border-radius: 16px; padding: 24px; box-shadow: 0 4px 16px rgba(10,65,71,.05); transition: transform .18s, box-shadow .18s, border-color .18s; }
    .feature-card:hover { transform: translateY(-3px); border-color: #b9d8d4; box-shadow: 0 14px 30px rgba(10,65,71,.12); }
    .feature-icon { width: 48px; height: 48px; border-radius: 13px; display: grid; place-items: center; font-size: 22px; margin-bottom: 16px; }
    .feature-card h3 { font-size: 16px; font-weight: 800; color: #0a4147; margin: 0 0 8px; }
    .feature-card p { font-size: 13.5px; color: #5c7074; margin: 0; line-height: 1.65; }

    .portals { background: #e8f1ef; padding: 96px 24px; }
    .portals-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 16px; }
    .portal-card { border: 1px solid #dbe8e6; border-radius: 18px; padding: 24px; display: flex; flex-direction: column; gap: 12px; background: #fff; box-shadow: 0 6px 20px rgba(10,65,71,.06); }
    .admin-card { border-top: 4px solid #0a4147; }
    .teacher-card { border-top: 4px solid #2563eb; }
    .student-card { border-top: 4px solid #7c3aed; }
    .parent-card { border-top: 4px solid #f4b942; }
    .office-card { border-top: 4px solid #a31d3f; }
    .portal-icon { width: 46px; height: 46px; border-radius: 13px; display: grid; place-items: center; background: #e8f1ef; color: #0a4147; font-size: 20px; }
    .portal-card h3 { font-size: 18px; font-weight: 800; color: #0a4147; margin: 0; }
    .portal-card p { font-size: 13px; color: #5c7074; margin: 0; line-height: 1.6; }
    .portal-card ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 7px; }
    .portal-card li { font-size: 12.5px; color: #3f565a; padding-left: 20px; position: relative; }
    .portal-card li::before { content: "✓"; position: absolute; left: 0; color: #0e7c7b; font-weight: 800; }
    .portal-btn { display: flex; align-items: center; justify-content: center; gap: 8px; text-align: center; padding: 12px; border-radius: 11px; font-size: 13px; font-weight: 800; text-decoration: none; margin-top: auto; }
    .portal-btn:hover { opacity: .9; transform: translateY(-1px); }
    .admin-btn { background: #0a4147; color: #fff; } .teacher-btn { background: #2563eb; color: #fff; }
    .student-btn { background: #7c3aed; color: #fff; } .parent-btn { background: #f4b942; color: #3a2a00; } .office-btn { background: #a31d3f; color: #fff; }

    .contact { background:
        radial-gradient(700px 360px at 100% 0%, rgba(244,185,66,.16), transparent 60%),
        linear-gradient(135deg, #072d33, #0a4147); padding: 96px 24px; }
    .contact-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 64px; align-items: center; }
    .contact h2 { font-size: clamp(28px, 3.2vw, 38px); font-weight: 900; color: #fff; margin: 0 0 16px; line-height: 1.18; letter-spacing: -.6px; }
    .contact-sub { color: #b6d8d5; font-size: 16px; line-height: 1.7; margin: 0 0 8px; max-width: 480px; }
    .contact-list { display: flex; flex-direction: column; gap: 14px; margin-top: 26px; color: #d7efec; font-size: 15px; }
    .contact-list i { margin-right: 10px; color: #f4b942; }
    .cta-box { border-radius: 18px; overflow: hidden; box-shadow: 0 30px 70px rgba(0,0,0,.35); }

    .footer { background: #061f24; padding: 26px 24px; }
    .footer-inner { max-width: 1200px; margin: 0 auto; display: flex; align-items: center; gap: 24px; flex-wrap: wrap; }
    .footer-brand { display: flex; align-items: center; gap: 8px; color: #b6d8d5; font-size: 13px; }
    .footer-links { display: flex; gap: 20px; margin-left: auto; flex-wrap: wrap; }
    .footer-links a { color: #b6d8d5; font-size: 13px; text-decoration: none; }
    .footer-links a:hover { color: #fff; }
    .footer-copy { color: #6f8e92; font-size: 12px; }

    @media (max-width: 1180px) {
      .features-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .portals-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .portal-card.office-card { grid-column: 1 / -1; }
    }
    @media (max-width: 960px) {
      .hero { padding: 56px 24px 64px; }
      .hero-inner { grid-template-columns: 1fr; gap: 40px; }
      .dashboard-preview { transform: none; }
      .contact-grid { grid-template-columns: 1fr; gap: 36px; }
      .strip-inner { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .nav-demo { display: none; }
    }
    @media (max-width: 640px) {
      .nav-links { display: none; }
      .nav-inner { gap: 12px; }
      .nav-actions { margin-left: auto; }
      .features-grid, .portals-grid { grid-template-columns: 1fr; }
      .preview-sidebar { display: none; }
      .preview-charts { grid-template-columns: 1fr 1fr; } .preview-charts .pc:last-child { display: none; }
      .features, .portals, .contact { padding: 64px 20px; }
      .footer-links { margin-left: 0; }
    }
  `]
})
export class HomeComponent implements OnInit {
  year = new Date().getFullYear();
  cms = signal<any>(null);

  constructor(private api: ApiService) {}

  ngOnInit() {
    this.api.getPublicCms('bright-future').subscribe({
      next: site => this.cms.set(site),
      error: () => this.cms.set(null)
    });
    // Port 8380 serves the Bright Future site as the public front door.
    // A client-side visit to "/" would otherwise stay inside this app.
    if (location.port === '8380') location.assign('/');
  }
  features = [
    { icon: 'pi pi-users', title: 'Student Management', desc: 'Admissions, enrolments, guardian records and complete student lifecycle management.', bg: '#e3f4f1', color: '#0d7c72' },
    { icon: 'pi pi-check-square', title: 'Attendance', desc: 'Class-level attendance with Present, Absent, Late and Excused codes. Biometric-ready.', bg: '#fff4db', color: '#b45309' },
    { icon: 'pi pi-wallet', title: 'Fees & Payments', desc: 'Fee structures, instalment plans, online payments, receipts and reconciliation in the school currency.', bg: '#e6efff', color: '#1d4ed8' },
    { icon: 'pi pi-map', title: 'Transport & GPS', desc: 'Route management, vehicle tracking, trip logs and student transport assignments.', bg: '#e3f8ec', color: '#15803d' },
    { icon: 'pi pi-id-card', title: 'Staff & HRMS', desc: 'Employee records, departments, designations, leave management and payroll runs.', bg: '#fde8ee', color: '#a31d3f' },
    { icon: 'pi pi-book', title: 'Academics', desc: 'Teacher-subject-section assignments, homework, examinations and mark entry.', bg: '#efe9ff', color: '#6d28d9' },
    { icon: 'pi pi-chart-bar', title: 'Analytics', desc: 'Live dashboards for student strength, attendance trends, fee collection and staff reports.', bg: '#fff4db', color: '#b45309' },
    { icon: 'pi pi-lock', title: 'Security & Audit', desc: 'JWT auth, role-based access control, full audit trail and multi-tenant isolation.', bg: '#e3f4f1', color: '#0d7c72' },
  ];
}
