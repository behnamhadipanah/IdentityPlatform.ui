import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { setLanguage } from '@ip/shared';
import { FlowPage, navigation } from './flow';

const base = '/tenants/acme/realms/main/protocol/openid-connect';

describe('FlowPage', () => {
  let http: HttpTestingController;

  async function render(url: string, page: 'auth' | 'register' = 'auth') {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    await TestBed.inject(Router).navigateByUrl(url);
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(FlowPage);
    fixture.componentRef.setInput('page', page);
    fixture.detectChanges();
    return fixture;
  }

  const login = {
    step: 'login', username: null, error: null, registrationAllowed: true, resetPasswordAllowed: false, passkey: null,
    antiforgery: { field: '__RequestVerificationToken', token: 'af1' }, realm: { name: 'Acme', issuer: 'x' },
  };

  it('asks for the step in JSON mode, posts the credentials with the antiforgery token and follows the redirect', async () => {
    const assign = vi.spyOn(navigation, 'assign').mockImplementation(() => undefined);
    const fixture = await render('/?tenant=acme&realm=main&client_id=spa&state=s1');
    const start = http.expectOne((r) => r.url === `${base}/auth`);
    expect(start.request.headers.get('X-IdentityPlatform-Login')).toBe('json');
    expect(start.request.params.get('client_id')).toBe('spa');
    start.flush(login);
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Acme');
    expect(root.textContent).toContain('Create an account');
    expect(root.textContent).not.toContain('Forgot password?');

    const set = (name: string, value: string) => {
      const input = root.querySelector(`input[name=${name}]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    set('username', 'dana');
    set('password', 'secret-password');
    fixture.detectChanges();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const post = http.expectOne((r) => r.method === 'POST' && r.url === `${base}/auth`);
    const body = new URLSearchParams(post.request.body as string);
    expect(body.get('client_id')).toBe('spa');
    expect(body.get('username')).toBe('dana');
    expect(body.get('__RequestVerificationToken')).toBe('af1');
    post.flush({ step: 'redirect', location: 'https://app.example/cb?code=c1&state=s1' });
    expect(assign).toHaveBeenCalledWith('https://app.example/cb?code=c1&state=s1');
  });

  it('forwards a SAML request and posts the SAML response to the service provider', async () => {
    const post = vi.spyOn(navigation, 'post').mockImplementation(() => undefined);
    const fixture = await render('/?tenant=acme&realm=main&saml_request=h1');
    const start = http.expectOne((r) => r.url === `${base}/auth`);
    expect(start.request.params.get('saml_request')).toBe('h1');
    start.flush(login);
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const set = (name: string, value: string) => {
      const input = root.querySelector(`input[name=${name}]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    set('username', 'dana');
    set('password', 'secret-password');
    fixture.detectChanges();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const submitted = http.expectOne((r) => r.method === 'POST' && r.url === `${base}/auth`);
    expect(new URLSearchParams(submitted.request.body as string).get('saml_request')).toBe('h1');
    submitted.flush({ step: 'saml-post', action: 'https://sp.example/acs', fields: { SAMLResponse: 'PHI+', RelayState: 'r1' } });
    expect(post).toHaveBeenCalledWith('https://sp.example/acs', { SAMLResponse: 'PHI+', RelayState: 'r1' });
    fixture.detectChanges();
    expect(root.textContent).toContain('Returning you to the application');
  });

  it('shows the step the server returns with a 400, such as a wrong password', async () => {
    const fixture = await render('/?tenant=acme&realm=main&client_id=spa');
    http.expectOne((r) => r.url === `${base}/auth`).flush({ ...login, error: 'Invalid username or password.', username: 'dana' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Invalid username or password.');
    expect((root.querySelector('input[name=username]') as HTMLInputElement).value).toBe('dana');
  });

  it('offers identity providers as same-origin links and shows a pending link', async () => {
    const fixture = await render('/?tenant=acme&realm=main&client_id=spa');
    http.expectOne((r) => r.url === `${base}/auth`).flush({
      ...login,
      username: 'bob@corp.test',
      identityProviders: [
        { alias: 'corp', displayName: 'Corp SSO', loginUrl: '/tenants/acme/realms/main/broker/corp/login?client_id=spa' },
        { alias: 'evil', displayName: 'Evil', loginUrl: 'https://evil.example/login' },
      ],
      pendingLink: { provider: 'Google', email: 'bob@corp.test', message: 'Sign in to it once to link your Google account.' },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const links = [...root.querySelectorAll('a.ip-btn')] as HTMLAnchorElement[];
    expect(links.map((a) => a.textContent?.trim())).toEqual(['Corp SSO']);
    expect(links[0].getAttribute('href')).toBe('/tenants/acme/realms/main/broker/corp/login?client_id=spa');
    expect(root.textContent).toContain('link your Google account');
  });

  it('explains an incomplete link instead of calling the server', async () => {
    const fixture = await render('/?client_id=spa');
    http.expectNone(() => true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('This sign-in link is incomplete');
  });

  it('asks again in the new language, and keeps it for the next steps', async () => {
    const fixture = await render('/?tenant=acme&realm=main&client_id=spa');
    http.expectOne((r) => r.url === `${base}/auth`).flush(login);
    await fixture.whenStable();
    (fixture.nativeElement.querySelector('ip-language-switch button') as HTMLButtonElement).click();
    const again = await vi.waitFor(() => http.expectOne((r) => r.url === `${base}/auth`));
    expect(again.request.params.get('ui_locales')).toBe('fa');
    again.flush(login);
    await setLanguage('en');
  });

  it('accepts a code typed with Persian digits', async () => {
    const fixture = await render('/?tenant=acme&realm=main&client_id=spa');
    http.expectOne((r) => r.url === `${base}/auth`).flush({ step: 'otp', loginTicket: 't', error: null, otp: true, passkey: null });
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('input[name=otp]')!;
    input.value = '۱۲۳۴۵۶';
    input.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(http.expectOne((r) => r.method === 'POST').request.body).toContain('otp=123456');
  });
});
