import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '@ip/auth-client';
import { RUNTIME_CONFIG } from '@ip/shared';
import { AccountPage } from './account';

describe('AccountPage', () => {
  it('shows the profile from the userinfo endpoint', async () => {
    const profile = signal({ sub: 'u1', auth_time: 1766188800, amr: ['pwd', 'otp'] });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RUNTIME_CONFIG, useValue: { issuer: 'https://id.example/tenants/acme/realms/main', clientId: 'account-console', apiBaseUrl: '' } },
        { provide: AuthService, useValue: { accessToken: () => 'token', profile: computed(() => profile()), logout: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(AccountPage);
    TestBed.tick();

    const request = TestBed.inject(HttpTestingController).expectOne('https://id.example/tenants/acme/realms/main/protocol/openid-connect/userinfo');
    expect(request.request.headers.get('Authorization')).toBe('Bearer token');
    request.flush({ sub: 'u1', preferred_username: 'dana', email: 'dana@example.com', email_verified: true });
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('dana');
    expect(text).toContain('dana@example.com');
    expect(text).toContain('verified');
    expect(text).toContain('pwd, otp');
  });
});
