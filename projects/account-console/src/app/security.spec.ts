import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '@ip/auth-client';
import { RUNTIME_CONFIG } from '@ip/shared';
import { SecurityPage } from './security';

const issuer = 'https://id.example/tenants/acme/realms/main';

describe('SecurityPage', () => {
  let http: HttpTestingController;
  const reauthenticate = vi.fn();

  async function render(linked: object[] = []) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RUNTIME_CONFIG, useValue: { issuer, clientId: 'account-console', apiBaseUrl: '' } },
        { provide: AuthService, useValue: { reauthenticate } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SecurityPage);
    TestBed.tick();
    http.expectOne(`${issuer}/account/credentials`).flush({ otp: { configured: false }, passkeysEnabled: true, passkeys: [], recentSignInSeconds: 300 });
    http.expectOne(`${issuer}/account/linked-accounts`).flush(linked);
    await fixture.whenStable();
    return fixture;
  }

  function button(root: HTMLElement, text: string): HTMLButtonElement {
    return Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
  }

  it('sets up an authenticator with the setup token and the typed code', async () => {
    const fixture = await render();
    const root = fixture.nativeElement as HTMLElement;
    button(root, 'Set up').click();
    http.expectOne(`${issuer}/account/credentials/otp/setup`).flush({
      secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/x', qrCode: 'data:image/svg+xml;base64,PHN2Zy8+', setupToken: 'tok', expiresIn: 600,
    });
    await fixture.whenStable();
    expect(root.textContent).toContain('JBSW Y3DP EHPK 3PXP');

    const input = root.querySelector('input[name=code]') as HTMLInputElement;
    input.value = '123456';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (root.querySelector('section form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const enroll = http.expectOne(`${issuer}/account/credentials/otp`);
    expect(enroll.request.body).toEqual({ setupToken: 'tok', code: '123456' });
    enroll.flush(null);
    TestBed.tick();
    http.expectOne(`${issuer}/account/credentials`).flush({ otp: { configured: true }, passkeysEnabled: true, passkeys: [], recentSignInSeconds: 300 });
    await fixture.whenStable();
    expect(root.textContent).toContain('Two-step verification is on.');
  });

  it('lists linked accounts and unlinks one', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const fixture = await render([
      { alias: 'corp', displayName: 'Corp SSO', linked: true, username: 'dana@corp', linkedAt: '2026-12-20T10:00:00Z' },
      { alias: 'google', displayName: 'Google', linked: false, username: null, linkedAt: null },
    ]);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('dana@corp');
    expect(root.textContent).toContain('Not linked');
    button(root, 'Unlink').click();
    expect(http.expectOne(`${issuer}/account/linked-accounts/corp`).request.method).toBe('DELETE');
  });

  it('offers a fresh sign-in when the API asks for one', async () => {
    const fixture = await render();
    const root = fixture.nativeElement as HTMLElement;
    button(root, 'Set up').click();
    http.expectOne(`${issuer}/account/credentials/otp/setup`).flush({ error: 'insufficient_user_authentication', max_age: 300 }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();
    expect(root.textContent).toContain('For your security, sign in again');
    button(root, 'Sign in again').click();
    expect(reauthenticate).toHaveBeenCalled();
  });
});
