import { Injectable, computed, signal } from '@angular/core';

export interface PlatformAdminProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

@Injectable({ providedIn: 'root' })
export class PlatformSessionService {
  private tokenSignal = signal(sessionStorage.getItem('platform_token'));
  private adminSignal = signal<PlatformAdminProfile | null>(this.readAdmin());
  readonly token = this.tokenSignal.asReadonly();
  readonly admin = this.adminSignal.asReadonly();
  readonly isAuthenticated = computed(() => {
    const token = this.tokenSignal();
    if (!token) return false;
    const expires = Number(sessionStorage.getItem('platform_expires') || 0);
    return !expires || expires > Date.now();
  });

  establish(response: { accessToken: string; expiresIn: number; admin: PlatformAdminProfile }) {
    sessionStorage.setItem('platform_token', response.accessToken);
    sessionStorage.setItem('platform_admin', JSON.stringify(response.admin));
    sessionStorage.setItem('platform_expires', String(Date.now() + response.expiresIn * 1000));
    this.tokenSignal.set(response.accessToken);
    this.adminSignal.set(response.admin);
  }

  logout() {
    sessionStorage.removeItem('platform_token');
    sessionStorage.removeItem('platform_admin');
    sessionStorage.removeItem('platform_expires');
    this.tokenSignal.set(null);
    this.adminSignal.set(null);
  }

  private readAdmin(): PlatformAdminProfile | null {
    const raw = sessionStorage.getItem('platform_admin');
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }
}
