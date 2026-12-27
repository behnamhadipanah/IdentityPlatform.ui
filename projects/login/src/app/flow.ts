import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Location, NgTemplateOutlet } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { BrandMark, Icon, LanguageSwitch } from '@ip/design-system';
import { Language, TranslatePipe, asciiDigits, errorMessage, msg, t } from '@ip/shared';
import { FlowContext, IdentityProviderLink, LoginApi, LoginPage, LoginStep, PasskeyPrompt, readContext, safeLocation } from './login-api';
import { passkeysSupported, runPasskeyCeremony } from './passkeys';

const INCOMPLETE = msg('This sign-in link is incomplete. Go back to the application and try again.');

/** Window navigation, behind a seam so tests can watch it. */
export const navigation = {
  assign: (url: string) => window.location.assign(url),
  /** Posts a form with hidden fields (the SAML HTTP-POST binding). */
  post: (action: string, fields: Record<string, string>) => {
    const form = document.createElement('form');
    form.method = 'post';
    form.action = action;
    for (const [name, value] of Object.entries(fields)) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  },
};

/**
 * One page of the hosted login (sign-in, two-step, registration, forgot/reset password). It asks the realm for the
 * current step, shows it, posts the user's answer and shows the next step until the server sends the browser on.
 */
@Component({
  selector: 'ip-flow',
  imports: [BrandMark, Icon, LanguageSwitch, NgTemplateOutlet, ReactiveFormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ip-language-switch class="language" (changed)="onLanguage($event)"><ip-icon name="language" /></ip-language-switch>
    <section class="ip-stack ip-login">
      @if (realmName(); as name) {
        <p class="ip-login-realm"><ip-brand-mark />{{ name }}</p>
      }
      @if (fatal(); as message) {
        <h1>{{ 'Cannot sign in' | t }}</h1>
        <div class="ip-alert danger" role="alert">{{ message }}</div>
      } @else if (step(); as s) {
        @switch (s.step) {
          @case ('login') {
            <h1>{{ 'Sign in' | t }}</h1>
            @if (s.pendingLink; as link) {
              <div class="ip-alert info" role="status">{{ link.message }}</div>
            }
            <form class="ip-stack" [formGroup]="loginForm" (ngSubmit)="submitLogin()">
              <label class="ip-field"><span>{{ 'Username or email' | t }}</span><input name="username" formControlName="username" autocomplete="username webauthn" autofocus /></label>
              <label class="ip-field"><span>{{ 'Password' | t }}</span><input name="password" formControlName="password" type="password" autocomplete="current-password" /></label>
              @if (s.error) {
                <div class="ip-alert danger" role="alert">{{ s.error }}</div>
              }
              <button type="submit" class="ip-btn ip-btn-primary" [disabled]="loginForm.invalid || busy()">{{ 'Sign in' | t }}</button>
            </form>
            @if (s.passkey && passkeys) {
              <button type="button" class="ip-btn" [disabled]="busy()" (click)="usePasskey(s.passkey)"><ip-icon name="passkey" />{{ s.passkey.label }}</button>
            }
            <ng-container *ngTemplateOutlet="passkeyError" />
            @if (providerLinks(s.identityProviders); as providers) {
              @if (providers.length) {
                <p class="ip-login-or">{{ 'Or sign in with' | t }}</p>
                @for (p of providers; track p.alias) {
                  <a class="ip-btn" [href]="p.loginUrl">{{ p.displayName }}</a>
                }
              }
            }
            <div class="ip-row ip-login-links">
              @if (s.resetPasswordAllowed) {
                <a routerLink="/forgot-password" queryParamsHandling="preserve">{{ 'Forgot password?' | t }}</a>
              }
              <span class="ip-spacer"></span>
              @if (s.registrationAllowed) {
                <a routerLink="/register" queryParamsHandling="preserve">{{ 'Create an account' | t }}</a>
              }
            </div>
          }
          @case ('otp') {
            <h1>{{ 'Two-step verification' | t }}</h1>
            @if (s.otp) {
              <p class="ip-muted">{{ 'Enter the 6-digit code from your authenticator app.' | t }}</p>
              <form class="ip-stack" [formGroup]="otpForm" (ngSubmit)="submitOtp(s.loginTicket)">
                <label class="ip-field"><span>{{ 'Code' | t }}</span><input name="otp" formControlName="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" autofocus /></label>
                @if (s.error) {
                  <div class="ip-alert danger" role="alert">{{ s.error }}</div>
                }
                <button type="submit" class="ip-btn ip-btn-primary" [disabled]="otpForm.invalid || busy()">{{ 'Verify' | t }}</button>
              </form>
            } @else if (s.error) {
              <div class="ip-alert danger" role="alert">{{ s.error }}</div>
            }
            @if (s.passkey && passkeys) {
              <button type="button" class="ip-btn" [class.ip-btn-primary]="!s.otp" [disabled]="busy()" (click)="usePasskey(s.passkey, s.loginTicket)"><ip-icon name="passkey" />{{ s.passkey.label }}</button>
            }
            <ng-container *ngTemplateOutlet="passkeyError" />
          }
          @case ('otp-setup') {
            <h1>{{ 'Set up two-step verification' | t }}</h1>
            <p class="ip-muted">{{ 'Scan this code with an authenticator app, then enter the 6-digit code it shows.' | t }}</p>
            <img class="ip-login-qr" [src]="s.qrCode" [alt]="'QR code for your authenticator app' | t" width="180" height="180" />
            <p class="ip-muted">{{ "Can't scan? Enter this key:" | t }} <code class="ip-login-secret">{{ grouped(s.secret) }}</code></p>
            <form class="ip-stack" [formGroup]="otpForm" (ngSubmit)="submitOtp(s.loginTicket)">
              <label class="ip-field"><span>{{ 'Code' | t }}</span><input name="otp" formControlName="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" /></label>
              @if (s.error) {
                <div class="ip-alert danger" role="alert">{{ s.error }}</div>
              }
              <button type="submit" class="ip-btn ip-btn-primary" [disabled]="otpForm.invalid || busy()">{{ 'Turn on and continue' | t }}</button>
            </form>
            @if (s.passkey && passkeys) {
              <button type="button" class="ip-btn" [disabled]="busy()" (click)="usePasskey(s.passkey, s.loginTicket)"><ip-icon name="passkey" />{{ s.passkey.label }}</button>
            }
            <ng-container *ngTemplateOutlet="passkeyError" />
          }
          @case ('register') {
            <h1>{{ 'Create an account' | t }}</h1>
            <form class="ip-stack" [formGroup]="registerForm" (ngSubmit)="submitRegister()">
              <label class="ip-field"><span>{{ 'Email' | t }}</span><input formControlName="email" type="email" autocomplete="email" /></label>
              <label class="ip-field"><span>{{ 'Username' | t }}</span><input formControlName="username" autocomplete="username" /></label>
              <div class="ip-grid-2">
                <label class="ip-field"><span>{{ 'First name' | t }}</span><input formControlName="firstName" autocomplete="given-name" /></label>
                <label class="ip-field"><span>{{ 'Last name' | t }}</span><input formControlName="lastName" autocomplete="family-name" /></label>
              </div>
              <label class="ip-field">
                <span>{{ 'Password' | t }}</span><input formControlName="password" type="password" autocomplete="new-password" />
                <small>{{ 'At least {count} characters.' | t: { count: s.passwordMinLength } }}</small>
              </label>
              <label class="ip-field"><span>{{ 'Confirm password' | t }}</span><input formControlName="confirmPassword" type="password" autocomplete="new-password" /></label>
              @if (s.error) {
                <div class="ip-alert danger" role="alert">{{ s.error }}</div>
              }
              <button type="submit" class="ip-btn ip-btn-primary" [disabled]="registerForm.invalid || busy()">{{ 'Create account' | t }}</button>
            </form>
            <a routerLink="/" queryParamsHandling="preserve">{{ 'Already have an account? Sign in' | t }}</a>
          }
          @case ('forgot-password') {
            <h1>{{ 'Forgot your password?' | t }}</h1>
            <p class="ip-muted">{{ "Enter your username or email. If an account matches, we'll email it a link to choose a new password." | t }}</p>
            <form class="ip-stack" [formGroup]="forgotForm" (ngSubmit)="submitForgot()">
              <label class="ip-field"><span>{{ 'Username or email' | t }}</span><input formControlName="username" autocomplete="username" autofocus /></label>
              <button type="submit" class="ip-btn ip-btn-primary" [disabled]="forgotForm.invalid || busy()">{{ 'Send link' | t }}</button>
            </form>
            <a routerLink="/" queryParamsHandling="preserve">{{ 'Back to sign in' | t }}</a>
          }
          @case ('reset-password') {
            <h1>{{ 'Choose a new password' | t }}</h1>
            <form class="ip-stack" [formGroup]="resetForm" (ngSubmit)="submitReset(s.token)">
              <label class="ip-field">
                <span>{{ 'New password' | t }}</span><input formControlName="password" type="password" autocomplete="new-password" autofocus />
                <small>{{ 'At least {count} characters.' | t: { count: s.passwordMinLength } }}</small>
              </label>
              <label class="ip-field"><span>{{ 'Confirm new password' | t }}</span><input formControlName="confirmPassword" type="password" autocomplete="new-password" /></label>
              @if (s.error) {
                <div class="ip-alert danger" role="alert">{{ s.error }}</div>
              }
              <button type="submit" class="ip-btn ip-btn-primary" [disabled]="resetForm.invalid || busy()">{{ 'Change password' | t }}</button>
            </form>
          }
          @case ('message') {
            <h1>{{ s.title }}</h1>
            <p>{{ s.message }}</p>
            @if (s.link) {
              <button type="button" class="ip-btn ip-btn-primary" (click)="follow(s.link.url)">{{ s.link.text }}</button>
            }
          }
          @case ('redirect') {
            <p class="ip-muted">{{ 'Continuing…' | t }}</p>
          }
          @case ('saml-post') {
            <p class="ip-muted">{{ 'Returning you to the application…' | t }}</p>
          }
        }
      } @else {
        <p class="ip-muted">{{ 'Loading…' | t }}</p>
      }
    </section>

    <ng-template #passkeyError>
      @if (passkeyFailed()) {
        <div class="ip-alert warning" role="status">{{ 'The passkey was not used. Try again, or use another way to sign in.' | t }}</div>
      }
    </ng-template>
  `,
  styles: `
    :host { display: block; width: min(360px, 100%); }
    .language { position: absolute; inset-block-start: var(--ip-space-4); inset-inline-start: var(--ip-space-4); }
    .ip-login { --ip-control-height: 44px; font-size: 15px; }
    h1 { font-size: 30px; letter-spacing: -0.02em; margin-bottom: var(--ip-space-2); text-wrap: wrap; }
    .ip-grid-2 { grid-template-columns: 1fr 1fr; }
    .ip-login-realm { display: flex; align-items: center; gap: 10px; margin-bottom: var(--ip-space-4); font-weight: 600; overflow-wrap: anywhere; }
    ip-brand-mark { color: var(--ip-primary); }
    .ip-login-links { font-size: 14px; }
    .ip-login-or { display: flex; align-items: center; gap: var(--ip-space-3); font-size: 13px; color: var(--ip-text-muted); }
    .ip-login-or::before, .ip-login-or::after { content: ''; flex: 1; border-top: 1px solid var(--ip-border); }
    .ip-login-qr { align-self: center; background: #fff; border-radius: var(--ip-radius-sm); padding: var(--ip-space-2); }
    .ip-login-secret { user-select: all; word-break: break-all; }
  `,
})
export class FlowPage implements OnInit {
  private readonly api = inject(LoginApi);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly fb = inject(FormBuilder).nonNullable;

  /** From the route's data. */
  readonly page = input<LoginPage>('auth');

  protected readonly passkeys = passkeysSupported();
  protected readonly step = signal<LoginStep | null>(null);
  protected readonly fatal = signal<string | null>(null);
  protected readonly busy = signal(false);

  /** Provider buttons, keeping only same-origin paths (the broker lives under the issuer). */
  protected providerLinks(providers: IdentityProviderLink[] | undefined): IdentityProviderLink[] {
    return (providers ?? []).filter((p) => p.loginUrl.startsWith('/') && !p.loginUrl.startsWith('//'));
  }
  protected readonly passkeyFailed = signal(false);
  protected readonly realmName = computed(() => this.step()?.realm?.name ?? null);
  private context: FlowContext | null = null;
  /** Nothing posted yet, so the current step can be asked for again. */
  private untouched = true;

  protected readonly loginForm = this.fb.group({ username: ['', Validators.required], password: ['', Validators.required] });
  protected readonly otpForm = this.fb.group({ otp: ['', [Validators.required, Validators.pattern(/^\s*[\d۰-۹٠-٩]{6}\s*$/)]] });
  protected readonly forgotForm = this.fb.group({ username: ['', Validators.required] });
  protected readonly registerForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    username: ['', Validators.required],
    firstName: [''],
    lastName: [''],
    password: ['', Validators.required],
    confirmPassword: ['', Validators.required],
  });
  protected readonly resetForm = this.fb.group({ password: ['', Validators.required], confirmPassword: ['', Validators.required] });

  ngOnInit(): void {
    const url = this.router.parseUrl(this.router.url);
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(url.queryParams)) {
      query.set(key, String(value));
    }
    this.context = readContext(query, this.page());
    if (!this.context) {
      this.fatal.set(t(INCOMPLETE));
      return;
    }
    this.run(this.api.start(this.page(), this.context));
  }

  /** Later steps, emails and a reload follow the new language; what the server already said is asked for again. */
  protected onLanguage(language: Language): void {
    const url = this.router.parseUrl(this.location.path());
    url.queryParams = { ...url.queryParams, ui_locales: language };
    this.location.replaceState(this.router.serializeUrl(url));
    if (!this.context) {
      this.fatal.set(t(INCOMPLETE));
      return;
    }
    if (this.page() !== 'reset-password') {
      this.context.params['ui_locales'] = language;
    }
    const step = this.step()?.step;
    if (this.untouched && (step === 'login' || step === 'message')) {
      this.run(this.api.start(this.page(), this.context));
    }
  }

  protected submitLogin(): void {
    const v = this.loginForm.getRawValue();
    this.post('auth', { username: v.username.trim(), password: v.password });
  }

  protected submitOtp(loginTicket: string): void {
    this.post('auth', { login_ticket: loginTicket, otp: asciiDigits(this.otpForm.getRawValue().otp.trim()) });
  }

  protected submitRegister(): void {
    const v = this.registerForm.getRawValue();
    this.post('register', {
      email: v.email.trim(), username: v.username.trim(), firstName: v.firstName.trim(), lastName: v.lastName.trim(),
      password: v.password, confirmPassword: v.confirmPassword,
    });
  }

  protected submitForgot(): void {
    this.post('forgot-password', { username: this.forgotForm.getRawValue().username.trim() });
  }

  protected submitReset(token: string): void {
    const v = this.resetForm.getRawValue();
    this.post('reset-password', { token, password: v.password, confirmPassword: v.confirmPassword });
  }

  protected async usePasskey(prompt: PasskeyPrompt, loginTicket?: string): Promise<void> {
    this.passkeyFailed.set(false);
    let response: string;
    try {
      response = await runPasskeyCeremony(prompt);
    } catch {
      this.passkeyFailed.set(true);
      return;
    }
    const fields: Record<string, string> = { passkey_state: prompt.state, passkey_response: response };
    if (loginTicket) {
      fields['login_ticket'] = loginTicket;
    }
    this.post('auth', fields);
  }

  /** Links in messages point at the platform's pages (which send the browser back here) or the application. */
  protected follow(url: string): void {
    const target = safeLocation(url);
    if (target) {
      navigation.assign(target);
    }
  }

  protected grouped(secret: string): string {
    return secret.replace(/(.{4})/g, '$1 ').trim();
  }

  private post(page: LoginPage, fields: Record<string, string>): void {
    if (!this.context) {
      return;
    }
    this.untouched = false;
    const antiforgery = this.step()?.antiforgery;
    // The reset page posts only the token and the passwords, not the OAuth parameters.
    const context = page === 'reset-password' ? { ...this.context, params: {} } : this.context;
    this.run(this.api.submit(page, context, antiforgery, fields));
  }

  private run(request: Observable<LoginStep>): void {
    this.busy.set(true);
    this.passkeyFailed.set(false);
    request.subscribe({
      next: (next) => {
        this.busy.set(false);
        if (next.step === 'redirect') {
          const target = safeLocation(next.location);
          if (!target) {
            this.fatal.set(t('The sign-in could not continue.'));
            return;
          }
          this.step.set(next);
          navigation.assign(target);
          return;
        }
        if (next.step === 'saml-post') {
          const target = safeLocation(next.action);
          if (!target) {
            this.fatal.set(t('The sign-in could not continue.'));
            return;
          }
          this.step.set(next);
          navigation.post(target, next.fields);
          return;
        }
        this.prepare(next);
        this.step.set(next);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.fatal.set(errorMessage(error));
      },
    });
  }

  /** Keeps what the user typed where the server echoes it back, and clears secrets between steps. */
  private prepare(next: LoginStep): void {
    switch (next.step) {
      case 'login':
        this.loginForm.reset({ username: next.username ?? this.loginForm.getRawValue().username, password: '' });
        break;
      case 'otp':
      case 'otp-setup':
        this.otpForm.reset();
        break;
      case 'register':
        this.registerForm.reset({
          email: next.values.email ?? '', username: next.values.username ?? '', firstName: next.values.firstName ?? '',
          lastName: next.values.lastName ?? '', password: '', confirmPassword: '',
        });
        break;
      case 'reset-password':
        this.resetForm.reset();
        break;
    }
  }
}
