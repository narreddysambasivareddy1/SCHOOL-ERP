import { Injectable, signal } from '@angular/core';

export interface PlatformToast { id: number; kind: 'ok' | 'err'; text: string; }
export interface PlatformConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
  resolve: (value: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class PlatformUiService {
  toasts = signal<PlatformToast[]>([]);
  confirm = signal<PlatformConfirm | null>(null);
  private nextId = 1;

  toast(text: string, kind: 'ok' | 'err' = 'ok') {
    const id = this.nextId++;
    this.toasts.update(list => [...list, { id, kind, text }]);
    setTimeout(() => this.dismiss(id), 4200);
  }

  dismiss(id: number) {
    this.toasts.update(list => list.filter(t => t.id !== id));
  }

  ask(title: string, message: string, confirmLabel = 'Confirm', danger = false) {
    return new Promise<boolean>(resolve => this.confirm.set({ title, message, confirmLabel, danger, resolve }));
  }

  answer(value: boolean) {
    const pending = this.confirm();
    this.confirm.set(null);
    pending?.resolve(value);
  }

  errorMessage(err: any, fallback: string) {
    return err?.error?.error || err?.error?.message || fallback;
  }
}
