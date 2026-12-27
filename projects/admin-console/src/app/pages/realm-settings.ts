import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ManagementApi, Realm, RealmSettings } from '@ip/api-client';
import { Alert } from '@ip/design-system';
import { Action, lines } from '../core/action';
import { RealmStore } from './realm-store';

type NumberSetting =
  | 'accessTokenLifetimeSeconds' | 'idTokenLifetimeSeconds' | 'refreshTokenLifetimeSeconds' | 'authorizationCodeLifetimeSeconds'
  | 'ssoSessionIdleSeconds' | 'ssoSessionMaxSeconds' | 'passwordMinLength' | 'maxLoginFailures' | 'lockoutSeconds';
type BoolSetting = 'registrationAllowed' | 'verifyEmail' | 'resetPasswordAllowed' | 'requireMfa' | 'passkeysEnabled';

const NUMBERS: { key: NumberSetting; label: string }[] = [
  { key: 'accessTokenLifetimeSeconds', label: 'Access token lifetime (s)' },
  { key: 'idTokenLifetimeSeconds', label: 'ID token lifetime (s)' },
  { key: 'refreshTokenLifetimeSeconds', label: 'Refresh token lifetime (s)' },
  { key: 'authorizationCodeLifetimeSeconds', label: 'Authorization code lifetime (s)' },
  { key: 'ssoSessionIdleSeconds', label: 'SSO session idle (s)' },
  { key: 'ssoSessionMaxSeconds', label: 'SSO session max (s)' },
  { key: 'passwordMinLength', label: 'Minimum password length' },
  { key: 'maxLoginFailures', label: 'Failed sign-ins before lockout' },
  { key: 'lockoutSeconds', label: 'Lockout duration (s)' },
];

const FLAGS: { key: BoolSetting; label: string }[] = [
  { key: 'registrationAllowed', label: 'Users can create an account' },
  { key: 'verifyEmail', label: 'Users must verify their email' },
  { key: 'resetPasswordAllowed', label: 'Users can reset a forgotten password' },
  { key: 'requireMfa', label: 'Every user needs two-step verification' },
  { key: 'passkeysEnabled', label: 'Offer passkeys' },
];

@Component({
  selector: 'ip-realm-settings',
  imports: [ReactiveFormsModule, Alert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.realm.hasValue()) {
      @let realm = store.realm.value();
      <div class="ip-stack">
        <form class="ip-card" [formGroup]="form" (ngSubmit)="save()">
          <section class="ip-section">
            <h2>General</h2>
            <div class="ip-stack">
              <label class="ip-field"><span>Display name</span><input formControlName="displayName" /></label>
              <dl class="ip-dl">
                <dt>Issuer</dt><dd><code>{{ realm.issuer }}</code></dd>
                <dt>Discovery</dt><dd><a [href]="realm.issuer + '/.well-known/openid-configuration'" target="_blank" rel="noopener">openid-configuration</a></dd>
              </dl>
            </div>
          </section>
          <section class="ip-section">
            <h2>Tokens, sessions and passwords</h2>
            <div class="ip-grid-2" formGroupName="numbers">
              @for (n of numbers; track n.key) {
                <label class="ip-field"><span>{{ n.label }}</span><input type="number" min="0" [formControlName]="n.key" /></label>
              }
            </div>
          </section>
          <section class="ip-section">
            <h2>Sign-in options</h2>
            <div class="ip-stack">
              <div formGroupName="flags" class="ip-stack" style="gap: var(--ip-space-2)">
                @for (f of flags; track f.key) {
                  <label class="ip-check"><input type="checkbox" [formControlName]="f.key" /> {{ f.label }}</label>
                }
              </div>
              <label class="ip-field">
                <span>Roles that need two-step verification</span>
                <input formControlName="mfaRequiredRoles" placeholder="admin, finance" />
                <small>Comma separated realm role names.</small>
              </label>

              <ip-alert [message]="saving.error()" />
              <ip-alert kind="success" [message]="saving.success()" />
              <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || saving.busy()">Save settings</button></div>
            </div>
          </section>
        </form>

        <section class="ip-card">
          <h2>Status</h2>
          <p class="ip-muted" style="margin-bottom: var(--ip-space-3)">A suspended realm refuses sign-ins and token requests.</p>
          <ip-alert [message]="status.error()" />
          @if (realm.status === 'Active') {
            <button type="button" class="ip-btn ip-btn-danger" [disabled]="status.busy()" (click)="setStatus('suspend')">Suspend realm</button>
          } @else {
            <button type="button" class="ip-btn" [disabled]="status.busy()" (click)="setStatus('activate')">Activate realm</button>
          }
        </section>
      </div>
    }
  `,
})
export class RealmSettingsPage {
  private readonly api = inject(ManagementApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly store = inject(RealmStore);
  protected readonly numbers = NUMBERS;
  protected readonly flags = FLAGS;
  protected readonly saving = new Action();
  protected readonly status = new Action();

  protected readonly form = this.fb.group({
    displayName: ['', Validators.required],
    numbers: this.fb.record(
      Object.fromEntries(NUMBERS.map((n) => [n.key, this.fb.control(0, [Validators.required, Validators.min(0)])])) as Record<string, FormControl<number>>,
    ),
    flags: this.fb.record(Object.fromEntries(FLAGS.map((f) => [f.key, this.fb.control(false)])) as Record<string, FormControl<boolean>>),
    mfaRequiredRoles: [''],
  });

  constructor() {
    effect(() => {
      if (this.store.realm.hasValue()) {
        this.reset(this.store.realm.value());
      }
    });
  }

  protected save(): void {
    const realm = this.store.realm.value();
    if (!realm) {
      return;
    }
    const value = this.form.getRawValue();
    const settings: RealmSettings = {
      ...realm.settings,
      ...(value.numbers as Record<NumberSetting, number>),
      ...(value.flags as Record<BoolSetting, boolean>),
      mfaRequiredRoles: lines(value.mfaRequiredRoles),
    };
    this.saving.run(
      this.api.updateRealm(this.store.requireRef(), { displayName: value.displayName, settings }),
      (updated) => this.store.realm.set(updated),
      'Settings saved.',
    );
  }

  protected setStatus(action: 'suspend' | 'activate'): void {
    if (action === 'suspend' && !confirm('Suspend this realm? Its users can no longer sign in.')) {
      return;
    }
    this.status.run(this.api.setRealmStatus(this.store.requireRef(), action), (updated) => this.store.realm.set(updated));
  }

  private reset(realm: Realm): void {
    this.form.reset({
      displayName: realm.displayName,
      numbers: Object.fromEntries(NUMBERS.map((n) => [n.key, realm.settings[n.key]])),
      flags: Object.fromEntries(FLAGS.map((f) => [f.key, realm.settings[f.key]])),
      mfaRequiredRoles: realm.settings.mfaRequiredRoles.join(', '),
    });
  }
}
