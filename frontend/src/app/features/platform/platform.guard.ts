import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PlatformSessionService } from './platform-session.service';

export const platformGuard: CanActivateFn = () => {
  const session = inject(PlatformSessionService);
  const router = inject(Router);
  if (session.isAuthenticated()) return true;
  session.logout();
  return router.createUrlTree(['/platform/login']);
};

export const platformGuestGuard: CanActivateFn = () => {
  const session = inject(PlatformSessionService);
  const router = inject(Router);
  if (!session.isAuthenticated()) return true;
  return router.createUrlTree(['/platform/dashboard']);
};
