import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isLoggedIn) return true;
  return router.createUrlTree([auth.loginPath()]);
};

export const roleGuard = (roles: string[]): CanActivateFn => (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLoggedIn) return router.createUrlTree([auth.loginPath()]);
  if (roles.some(r => auth.hasRole(r))) return true;
  // Signed in, but this page belongs to another role: send the person to their own home page.
  const home = auth.dashboardRoute();
  if (home && state.url.split('?')[0] !== home) return router.createUrlTree([home]);
  return router.createUrlTree(['/unauthorized']);
};
