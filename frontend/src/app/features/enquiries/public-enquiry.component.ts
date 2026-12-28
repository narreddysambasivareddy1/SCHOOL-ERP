import { Component, Input, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';

/** Seconds a visitor must wait before asking for another code. Matches the backend cooldown. */
const RESEND_SECONDS = 30;

@Component({
  selector: 'app-public-enquiry',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <form class="box" (ngSubmit)="step() === 1 ? request() : verify()" novalidate>
      <h3>{{ title }}</h3>
      @if (mode === 'demo') {
        <p class="text-muted">Tell us about your school. We verify your mobile number with a 6-digit code, then our team contacts you to arrange the demo.</p>
      } @else {
        <p class="text-muted">We verify your mobile number with a 6-digit code first. Unverified submissions are not saved.</p>
      }

      @if (error()) { <div class="alert" role="alert">{{ error() }}</div> }
      @if (ok()) { <div class="ok" role="status"><i class="pi pi-check-circle" aria-hidden="true"></i> {{ ok() }}</div> }

      <!-- Honeypot: hidden from people. Bots that fill every field are ignored by the server. -->
      <div class="hp" aria-hidden="true">
        <label for="enq-website">Leave this field empty</label>
        <input id="enq-website" [(ngModel)]="hp" name="website" tabindex="-1" autocomplete="off" />
      </div>
      <!-- CAPTCHA placeholder: to add one later, render the widget here and send its token with the request. -->

      @if (step() === 1) {
        @if (mode === 'demo') {
          <label for="enq-parent">Your name</label>
          <input id="enq-parent" [(ngModel)]="parentName" name="parentName" required autocomplete="name" />
          <label for="enq-school">School name</label>
          <input id="enq-school" [(ngModel)]="schoolName" name="schoolName" required autocomplete="organization" />
          <label for="enq-phone">Mobile number (WhatsApp preferred)</label>
          <input id="enq-phone" [(ngModel)]="phone" name="phone" required type="tel" inputmode="tel" autocomplete="tel"
            placeholder="10-digit mobile, e.g. 98765 43210" />
          <label for="enq-email">Work email</label>
          <input id="enq-email" [(ngModel)]="email" name="email" type="email" required autocomplete="email" placeholder="name@school.com" />
          <label for="enq-count">Approximate number of students (optional)</label>
          <input id="enq-count" [(ngModel)]="studentCount" name="studentCount" inputmode="numeric" placeholder="e.g. 800" />
          <label for="enq-message">Anything you would like to see in the demo? (optional)</label>
          <textarea id="enq-message" [(ngModel)]="message" name="message" rows="3"></textarea>
        } @else {
          <label for="enq-kind">Enquiry type</label>
          <select id="enq-kind" [(ngModel)]="kind" name="kind">
            <option>Admission</option><option>Fees</option><option>General</option>
          </select>
          <label for="enq-parent">Parent name</label>
          <input id="enq-parent" [(ngModel)]="parentName" name="parentName" required autocomplete="name" />
          <label for="enq-phone">Mobile number (WhatsApp preferred)</label>
          <input id="enq-phone" [(ngModel)]="phone" name="phone" required type="tel" inputmode="tel" autocomplete="tel"
            placeholder="10-digit mobile, e.g. 98765 43210" />
          <label for="enq-email">Email</label>
          <input id="enq-email" [(ngModel)]="email" name="email" type="email" required autocomplete="email" placeholder="name@example.com" />
          <label for="enq-grade">Student / grade</label>
          <input id="enq-grade" [(ngModel)]="grade" name="grade" placeholder="e.g. Grade 5" />
          <label for="enq-message">Message</label>
          <textarea id="enq-message" [(ngModel)]="message" name="message" rows="3" required></textarea>
        }
        <label class="consent">
          <input type="checkbox" [(ngModel)]="consent" name="consent" />
          <span>I agree to be contacted about this {{ mode === 'demo' ? 'demo request' : 'enquiry' }} by phone, WhatsApp, SMS or email.</span>
        </label>
        <button type="submit" class="primary" [disabled]="busy()">{{ busy() ? 'Sending code…' : 'Send verification code' }}</button>
      } @else {
        <p class="sent">{{ sentNote() }}</p>
        @if (demoCode()) { <div class="demo" role="status">Demo mode · your code is <b>{{ demoCode() }}</b></div> }
        <label for="enq-otp">6-digit code</label>
        <input id="enq-otp" class="otp" [ngModel]="otp" (ngModelChange)="onOtp($event)" name="otp" maxlength="6"
          inputmode="numeric" autocomplete="one-time-code" placeholder="••••••" required />
        <button type="submit" class="primary" [disabled]="busy() || otp.length !== 6">{{ busy() ? 'Verifying…' : 'Verify and submit enquiry' }}</button>
        <div class="row">
          <button type="button" class="ghost" [disabled]="resendIn() > 0 || busy()" (click)="request(true)">
            {{ resendIn() > 0 ? 'Resend code in ' + resendIn() + 's' : 'Resend code' }}
          </button>
          <button type="button" class="ghost" (click)="changeDetails()">Change details</button>
        </div>
      }
    </form>
  `,
  styles: [`
    .box { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 20px; }
    label { display: block; font-size: 12px; font-weight: 700; margin: 12px 0 4px; }
    input, select, textarea { width: 100%; min-height: 44px; border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; box-sizing: border-box; font: inherit; }
    textarea { min-height: 88px; }
    .otp { font-size: 24px; letter-spacing: .5em; text-align: center; }
    button { margin-top: 12px; border: 0; border-radius: 10px; padding: 12px 16px; min-height: 44px; cursor: pointer; font: inherit; font-weight: 700; }
    button[disabled] { opacity: .6; cursor: not-allowed; }
    .primary { width: 100%; background: var(--primary); color: #fff; }
    .row { display: flex; flex-wrap: wrap; gap: 8px; }
    .row .ghost { flex: 1 1 140px; }
    .ghost { background: var(--surface); color: var(--ink); border: 1px solid var(--line); }
    .alert { background: var(--warn-soft); color: var(--warn); padding: 10px 12px; border-radius: 10px; margin: 8px 0; }
    .ok { background: #e5f8f1; color: #087d68; padding: 10px 12px; border-radius: 10px; margin: 8px 0; }
    .sent { margin: 12px 0 0; color: var(--ink); }
    .consent { display: flex; align-items: flex-start; gap: 10px; margin: 14px 0 0; font-size: 13px; font-weight: 500; line-height: 1.4; }
    .consent input { width: 18px; min-height: 18px; margin-top: 2px; flex: none; }
    .demo { margin: 10px 0 0; padding: 10px 12px; border-radius: 10px; background: #fff7e0; color: #7a5200; font-size: 13px; }
    .demo b { font-size: 18px; letter-spacing: .25em; }
    .hp { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
  `]
})
export class PublicEnquiryComponent implements OnDestroy {
  @Input() schoolCode = 'bright-future';
  @Input() title = 'Admission / fee enquiry';
  /** 'demo' turns the form into a school demo request for the sales site. */
  @Input() mode: 'enquiry' | 'demo' = 'enquiry';
  schoolName = '';
  studentCount = '';
  kind = 'Admission';
  parentName = '';
  phone = '';
  email = '';
  grade = '';
  message = '';
  otp = '';
  hp = '';
  consent = false;
  challengeId = '';
  demoCode = signal<string | null>(null);
  step = signal(1);
  busy = signal(false);
  error = signal<string | null>(null);
  ok = signal<string | null>(null);
  sentNote = signal('');
  resendIn = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private api: ApiService) {}

  ngOnDestroy() { this.stopTimer(); }

  /** Sends the first code, or a new one when the visitor taps Resend. */
  request(isResend = false) {
    this.error.set(null);
    this.ok.set(null);
    if (this.mode === 'demo') {
      if (!this.parentName.trim() || !this.schoolName.trim()) {
        this.error.set('Please fill in your name and your school name.');
        return;
      }
    } else if (!this.parentName.trim() || !this.message.trim()) {
      this.error.set('Please fill in your name and message.');
      return;
    }
    if (!this.validPhone(this.phone)) {
      this.error.set('Enter a valid mobile number, for example 98765 43210.');
      return;
    }
    if (!this.validEmail(this.email)) {
      this.error.set('Enter a valid email address (for example name@school.com).');
      return;
    }
    if (!this.consent) {
      this.error.set('Please tick the box to agree to be contacted.');
      return;
    }
    this.busy.set(true);
    this.api.requestEnquiryOtp(this.schoolCode, {
      kind: this.mode === 'demo' ? 'General' : this.kind, parentName: this.parentName.trim(), phone: this.phone.trim(), email: this.email.trim(),
      studentName: null, gradeInterested: this.mode === 'demo' ? '' : this.grade, message: this.payloadMessage(), hp: this.hp
    }).subscribe({
      next: r => {
        this.challengeId = r.challengeId;
        this.otp = '';
        this.demoCode.set(r.sandboxOtp || null);
        this.sentNote.set((r.message || 'Verification code sent.') + ' It is valid for 5 minutes.');
        this.step.set(2);
        this.startTimer(RESEND_SECONDS);
        if (isResend) this.ok.set('A new code has been sent.');
        this.busy.set(false);
      },
      error: e => {
        const wait = Number(e?.error?.retryAfterSeconds);
        if (e?.status === 429 && wait > 0) this.startTimer(wait);
        this.error.set(e?.error?.error || (e?.status === 429
          ? 'Too many requests. Please wait a moment and try again.'
          : 'Could not send the code. Please try again.'));
        this.busy.set(false);
      }
    });
  }

  verify() {
    if (this.otp.length !== 6) { this.error.set('Enter the 6-digit code.'); return; }
    this.busy.set(true);
    this.error.set(null);
    this.api.verifyEnquiryOtp(this.schoolCode, { challengeId: this.challengeId, otp: this.otp }).subscribe({
      next: r => {
        const demo = this.mode === 'demo';
        this.resetForm();
        this.ok.set(demo
          ? 'Thank you. Your demo request is received and your number is verified. Our team will contact you shortly.'
          : (r.message || 'Thank you. Your number is verified and your enquiry has been received.'));
        this.busy.set(false);
      },
      error: e => {
        this.error.set(e?.error?.error || 'Verification failed. Please try again.');
        this.busy.set(false);
      }
    });
  }

  onOtp(value: string) {
    this.otp = (value || '').replace(/\D/g, '').slice(0, 6);
  }

  changeDetails() {
    this.stopTimer();
    this.resendIn.set(0);
    this.error.set(null);
    this.ok.set(null);
    this.otp = '';
    this.demoCode.set(null);
    this.step.set(1);
  }

  private startTimer(seconds: number) {
    this.stopTimer();
    this.resendIn.set(seconds);
    this.timer = setInterval(() => {
      const next = this.resendIn() - 1;
      this.resendIn.set(next > 0 ? next : 0);
      if (next <= 0) this.stopTimer();
    }, 1000);
  }

  private stopTimer() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  /** A demo request is stored as a General enquiry whose message carries the school details. */
  private payloadMessage(): string {
    if (this.mode !== 'demo') return this.message;
    const parts = ['[Demo request]', `School: ${this.schoolName.trim()}`];
    if (this.studentCount.trim()) parts.push(`Students: ${this.studentCount.trim()}`);
    if (this.message.trim()) parts.push(`Notes: ${this.message.trim()}`);
    return parts.join(' | ');
  }

  private resetForm() {
    this.stopTimer();
    this.resendIn.set(0);
    this.kind = 'Admission';
    this.parentName = '';
    this.phone = '';
    this.email = '';
    this.grade = '';
    this.message = '';
    this.schoolName = '';
    this.studentCount = '';
    this.otp = '';
    this.hp = '';
    this.consent = false;
    this.challengeId = '';
    this.demoCode.set(null);
    this.step.set(1);
  }

  /** Indian mobile (with or without +91 / 0), or any international number written with a leading +. */
  private validPhone(value: string) {
    const text = (value || '').trim();
    const digits = text.replace(/\D/g, '');
    if (/^(0|91|0091)?[6-9]\d{9}$/.test(digits)) return true;
    return text.startsWith('+') && digits.length >= 8 && digits.length <= 15;
  }

  private validEmail(value: string) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((value || '').trim());
  }
}
