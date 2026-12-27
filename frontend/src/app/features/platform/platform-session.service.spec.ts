import { TestBed } from '@angular/core/testing';
import { PlatformSessionService } from './platform-session.service';

describe('PlatformSessionService', () => {
  let service: PlatformSessionService;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(PlatformSessionService);
  });

  it('starts signed out', () => {
    expect(service.isAuthenticated()).toBeFalse();
  });

  it('stores a platform session separately from the school token', () => {
    sessionStorage.setItem('erp_token', 'school-token');
    service.establish({
      accessToken: 'platform-token',
      expiresIn: 3600,
      admin: { id: '1', email: 'platform@educampus.io', firstName: 'Platform', lastName: 'Admin' }
    });
    expect(service.isAuthenticated()).toBeTrue();
    expect(sessionStorage.getItem('platform_token')).toBe('platform-token');
    expect(sessionStorage.getItem('erp_token')).toBe('school-token');
    service.logout();
    expect(service.isAuthenticated()).toBeFalse();
    expect(sessionStorage.getItem('erp_token')).toBe('school-token');
  });
});
