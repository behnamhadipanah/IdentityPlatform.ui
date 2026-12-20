import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RUNTIME_CONFIG } from '@ip/shared';
import { SessionsPage, describeDevice } from './sessions';

const issuer = 'https://id.example/tenants/acme/realms/main';

describe('describeDevice', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0', 'Edge on Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15', 'Safari on macOS'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox on Linux'],
    ['Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', 'Chrome on Android'],
    ['curl/8.5.0', 'Unknown device'],
    [null, 'Unknown device'],
  ])('%s → %s', (agent, expected) => {
    expect(describeDevice(agent)).toBe(expected);
  });
});

describe('SessionsPage', () => {
  it('lists sessions, marks this device and signs out another one', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: RUNTIME_CONFIG, useValue: { issuer, clientId: 'account-console', apiBaseUrl: '' } }],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SessionsPage);
    TestBed.tick();
    const session = (id: string, current: boolean, userAgent: string) => ({
      id, current, userAgent, authenticatedAt: '2026-12-20T06:00:00Z', lastSeenAt: '2026-12-20T06:05:00Z', expiresAt: '2026-12-21T06:00:00Z',
      authenticationMethods: ['pwd', 'otp'], ipAddress: '203.0.113.7',
    });
    http.expectOne(`${issuer}/account/sessions`).flush([
      session('s1', true, 'Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0 Safari/537.36'),
      session('s2', false, 'Mozilla/5.0 (Windows NT 10.0) Firefox/140.0'),
    ]);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Chrome on Linux');
    expect(root.textContent).toContain('This device');
    expect(root.textContent).toContain('password and authenticator code');
    const buttons = Array.from(root.querySelectorAll('section button')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(1); // no sign-out button on this device
    buttons[0].click();
    const revoke = http.expectOne(`${issuer}/account/sessions/s2`);
    expect(revoke.request.method).toBe('DELETE');
    revoke.flush(null);
    TestBed.tick();
    http.expectOne(`${issuer}/account/sessions`).flush([]);
    http.verify();
  });
});
