import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token;
  if (req.url.includes('/api/platform/')) return next(req);
  if (req.url.includes('/api/')) {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (auth.tenantId) headers['X-Tenant-Id'] = auth.tenantId;
    if (Object.keys(headers).length) req = req.clone({ setHeaders: headers });
  }
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && token && !req.url.includes('/auth/login')) auth.logout();
      return throwError(() => error);
    })
  );
};
