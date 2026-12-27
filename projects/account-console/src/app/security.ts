import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { AccountApi, OtpSetup } from '@ip/api-client';
import { Alert, PageHeader } from '@ip/design-system';
import { Action, TranslatePipe, WhenPipe, asciiDigits, errorMessage, t } from '@ip/shared';
import { ActionError } from './step-up-alert';

function matchingPasswords(group: AbstractControl): ValidationErrors | null {
  const value = group.value as { newPassword: string; confirm: string };
  return value.newPassword && value.confirm && value.newPassword !== value.confirm ? { mismatch: true } : null;
}

/** Password, two-step verification, passkeys and linked accounts. */
@Component({
  selector: 'ip-security',
  imports: [ReactiveFormsModule, Alert, PageHeader, ActionError, TranslatePipe, WhenPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ip-page-header [title]="'Signing in' | t" [subtitle]="'Your password and the extra steps that protect your account.' | t" />
    <div class="ip-stack">
      <form class="ip-card ip-stack" [formGroup]="passwordForm" (ngSubmit)="changePassword()">
        <h2>{{ 'Password' | t }}</h2>
        <label class="ip-field"><span>{{ 'Current password' | t }}</span><input type="password" formControlName="currentPassword" autocomplete="current-password" /></label>
        <div class="ip-grid-2">
          <label class="ip-field"><span>{{ 'New password' | t }}</span><input type="password" formControlName="newPassword" autocomplete="new-password" /></label>
          <label class="ip-field"><span>{{ 'Confirm new password' | t }}</span><input type="password" formControlName="confirm" autocomplete="new-password" /></label>
        </div>
        @if (passwordForm.hasError('mismatch')) {
          <small class="ip-muted">{{ 'The new passwords do not match.' | t }}</small>
        }
        <ip-alert [message]="password.error()" />
        <ip-alert [message]="password.success()" kind="success" />
        <div class="ip-row">
          <button type="submit" class="ip-btn ip-btn-primary" [disabled]="passwordForm.invalid || password.busy()">{{ 'Change password' | t }}</button>
          <span class="ip-muted">{{ 'You stay signed in here; other devices are signed out.' | t }}</span>
        </div>
      </form>

      <section class="ip-card ip-stack">
        <h2>{{ 'Two-step verification' | t }}</h2>
        @if (credentials.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (credentials.hasValue()) {
          @let c = credentials.value();
          @if (setup(); as s) {
            <p>{{ 'Scan the code with an authenticator app (such as Google Authenticator, Microsoft Authenticator or 1Password), then enter the 6-digit code it shows.' | t }}</p>
            <div class="ip-row" style="align-items: flex-start; gap: var(--ip-space-5); flex-wrap: wrap">
              <img [src]="s.qrCode" [alt]="'QR code for your authenticator app' | t" width="180" height="180" style="background: #fff; border-radius: var(--ip-radius-sm)" />
              <div class="ip-stack" style="gap: var(--ip-space-2); min-width: 220px">
                <span class="ip-muted">{{ "Can't scan? Enter this key:" | t }}</span>
                <code style="user-select: all; word-break: break-all">{{ groups(s.secret) }}</code>
                <form class="ip-stack" style="gap: var(--ip-space-2)" [formGroup]="otpForm" (ngSubmit)="enroll(s)">
                  <label class="ip-field">
                    <span>{{ 'Code' | t }}</span>
                    <input name="code" formControlName="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" />
                  </label>
                  <div class="ip-row">
                    <button type="submit" class="ip-btn ip-btn-primary" [disabled]="otpForm.invalid || otp.busy()">{{ 'Turn on' | t }}</button>
                    <button type="button" class="ip-btn" (click)="cancelSetup()">{{ 'Cancel' | t }}</button>
                  </div>
                </form>
              </div>
            </div>
          } @else if (c.otp.configured) {
            <div class="ip-row">
              <span class="ip-badge success">{{ 'On' | t }}</span>
              <span>{{ "An authenticator app is set up. You'll be asked for a code when you sign in." | t }}</span>
              <span class="ip-spacer"></span>
              <button type="button" class="ip-btn ip-btn-sm" [disabled]="otp.busy()" (click)="startSetup()">{{ 'Replace' | t }}</button>
              <button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="otp.busy()" (click)="removeOtp()">{{ 'Remove' | t }}</button>
            </div>
          } @else {
            <div class="ip-row">
              <span class="ip-badge">{{ 'Off' | t }}</span>
              <span>{{ 'Add an authenticator app so a password alone is not enough to get into your account.' | t }}</span>
              <span class="ip-spacer"></span>
              <button type="button" class="ip-btn ip-btn-primary ip-btn-sm" [disabled]="otp.busy()" (click)="startSetup()">{{ 'Set up' | t }}</button>
            </div>
          }
          <ip-action-error [action]="otp" />
          <ip-alert [message]="otp.success()" kind="success" />
        }
      </section>

      @if (credentials.hasValue() && (credentials.value().passkeysEnabled || credentials.value().passkeys.length)) {
        <section class="ip-card ip-stack">
          <h2>{{ 'Passkeys' | t }}</h2>
          <p class="ip-muted">{{ 'Sign in with your fingerprint, face or device PIN instead of a password. You can add a passkey on the sign-in page when you set up two-step verification.' | t }}</p>
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>{{ 'Name' | t }}</th><th>{{ 'Added' | t }}</th><th>{{ 'Last used' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
              <tbody>
                @for (passkey of credentials.value().passkeys; track passkey.id) {
                  <tr>
                    <td>{{ passkey.name }}</td>
                    <td>{{ passkey.createdAt | when: 'mediumDate' }}</td>
                    <td>{{ passkey.lastUsedAt ? (passkey.lastUsedAt | when: 'medium') : ('Never' | t) }}</td>
                    <td class="ip-actions">
                      <button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="passkeys.busy()" (click)="removePasskey(passkey.id)">{{ 'Remove' | t }}</button>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="ip-muted">{{ 'No passkeys yet.' | t }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <ip-action-error [action]="passkeys" />
        </section>
      }

      @if (linkedAccounts.hasValue() && linkedAccounts.value().length) {
        <section class="ip-card ip-stack">
          <h2>{{ 'Linked accounts' | t }}</h2>
          <p class="ip-muted">{{ 'Accounts at other providers you can sign in with. To link one, choose it on the sign-in page and confirm with this account.' | t }}</p>
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>{{ 'Provider' | t }}</th><th>{{ 'Account' | t }}</th><th>{{ 'Linked on' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
              <tbody>
                @for (account of linkedAccounts.value(); track account.alias) {
                  <tr>
                    <td>{{ account.displayName }}</td>
                    <td>{{ account.linked ? (account.username ?? ('Linked' | t)) : ('Not linked' | t) }}</td>
                    <td>{{ account.linkedAt ? (account.linkedAt | when: 'mediumDate') : '' }}</td>
                    <td class="ip-actions">
                      @if (account.linked) {
                        <button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="links.busy()" (click)="unlink(account.alias, account.displayName)">{{ 'Unlink' | t }}</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <ip-action-error [action]="links" />
        </section>
      }
    </div>
  `,
})
export class SecurityPage {
  private readonly api = inject(AccountApi);

  protected readonly password = new Action();
  protected readonly otp = new Action();
  protected readonly passkeys = new Action();
  protected readonly setup = signal<OtpSetup | null>(null);
  protected readonly credentials = rxResource({ stream: () => this.api.credentials() });
  protected readonly linkedAccounts = rxResource({ stream: () => this.api.linkedAccounts() });
  protected readonly links = new Action();

  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly otpForm = this.fb.group({ code: ['', [Validators.required, Validators.pattern(/^\s*[\d۰-۹٠-٩]{6}\s*$/)]] });

  protected readonly passwordForm = this.fb.group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', Validators.required],
      confirm: ['', Validators.required],
    },
    { validators: matchingPasswords },
  );

  protected changePassword(): void {
    const v = this.passwordForm.getRawValue();
    this.password.run(this.api.changePassword(v.currentPassword, v.newPassword), () => this.passwordForm.reset(), t('Your password was changed.'));
  }

  protected startSetup(): void {
    this.otpForm.reset();
    this.otp.run(this.api.startOtpSetup(), (s) => this.setup.set(s));
  }

  protected cancelSetup(): void {
    this.setup.set(null);
    this.otp.reset();
  }

  protected enroll(s: OtpSetup): void {
    this.otp.run(
      this.api.enrollOtp(s.setupToken, asciiDigits(this.otpForm.getRawValue().code.trim())),
      () => {
        this.setup.set(null);
        this.credentials.reload();
      },
      t('Two-step verification is on.'),
    );
  }

  protected removeOtp(): void {
    if (!confirm(t('Remove your authenticator app? If your organisation requires two-step verification, you will set up a new one at your next sign-in.'))) {
      return;
    }
    this.otp.run(this.api.removeOtp(), () => this.credentials.reload(), t('Your authenticator app was removed.'));
  }

  protected removePasskey(id: string): void {
    if (!confirm(t('Remove this passkey? You can no longer sign in with it.'))) {
      return;
    }
    this.passkeys.run(this.api.removePasskey(id), () => this.credentials.reload());
  }

  protected unlink(alias: string, name: string): void {
    if (!confirm(t('Unlink your {name} account? You can no longer sign in with it.', { name }))) {
      return;
    }
    this.links.run(this.api.unlinkAccount(alias), () => this.linkedAccounts.reload());
  }

  /** Shows the key in groups of four so it is easier to type. */
  protected groups(secret: string): string {
    return secret.replace(/(.{4})/g, '$1 ').trim();
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
