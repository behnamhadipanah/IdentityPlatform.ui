import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IdentityProvider, ManagementApi } from '@ip/api-client';
import { Alert, StatusBadge } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { EMPTY_PROVIDER, ProviderFormValue, providerFormValue, suggestAlias, toProviderInput } from './identity-provider-form';
import { RealmStore } from './realm-store';

const URL_PATTERN = /^https?:\/\/\S+$/;

/** External OpenID Connect providers users can sign in with (Keycloak's identity providers). */
@Component({
  selector: 'ip-identity-providers',
  imports: [ReactiveFormsModule, Alert, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <div class="ip-row">
        <p class="ip-muted">
          Let users sign in with an external OpenID Connect provider. New users are created on their first sign-in and linked to
          their external account.
        </p>
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-primary" (click)="startCreate()">New provider</button>
      </div>

      @if (editing() !== null) {
        <form class="ip-card ip-stack" [formGroup]="form" (ngSubmit)="submit()">
          <h2>{{ editing() === '' ? 'New identity provider' : 'Edit ' + editing() }}</h2>
          <div class="ip-grid-2">
            <label class="ip-field">
              <span>Display name</span><input formControlName="displayName" (input)="onDisplayName()" placeholder="Corporate SSO" />
              <small>Shown on the sign-in page.</small>
            </label>
            <label class="ip-field">
              <span>Alias</span><input formControlName="alias" autocomplete="off" [readonly]="editing() !== ''" />
              <small>Lowercase letters, digits and '-'. Part of the callback URL, so it cannot change.</small>
            </label>
          </div>

          <div class="ip-row" style="align-items: flex-end">
            <label class="ip-field" style="flex: 1">
              <span>Issuer</span><input formControlName="issuer" type="url" placeholder="https://login.example.com/realms/main" />
            </label>
            <button type="button" class="ip-btn" [disabled]="!form.controls.issuer.value || discovering.busy()" (click)="discover()">
              {{ discovering.busy() ? 'Reading…' : 'Fill from discovery' }}
            </button>
          </div>
          <ip-alert [message]="discovering.error()" />
          <div class="ip-grid-2">
            <label class="ip-field"><span>Authorization URL</span><input formControlName="authorizationUrl" type="url" /></label>
            <label class="ip-field"><span>Token URL</span><input formControlName="tokenUrl" type="url" /></label>
            <label class="ip-field"><span>JWKS URL</span><input formControlName="jwksUrl" type="url" /></label>
            <label class="ip-field">
              <span>Userinfo URL</span><input formControlName="userInfoUrl" type="url" />
              <small>Optional. Read after the token exchange for claims missing from the ID token.</small>
            </label>
          </div>

          <div class="ip-grid-2">
            <label class="ip-field"><span>Client ID</span><input formControlName="clientId" autocomplete="off" /></label>
            <label class="ip-field">
              <span>Client secret</span><input formControlName="clientSecret" type="password" autocomplete="new-password" />
              <small>{{ editing() === '' ? 'Stored encrypted and never shown again.' : 'Leave empty to keep the stored secret.' }}</small>
            </label>
            <label class="ip-field">
              <span>Client authentication</span>
              <select formControlName="clientAuthMethod">
                <option value="client_secret_basic">client_secret_basic (Authorization header)</option>
                <option value="client_secret_post">client_secret_post (form body)</option>
              </select>
            </label>
            <label class="ip-field">
              <span>Scopes</span><input formControlName="scopes" />
              <small>Must include openid.</small>
            </label>
            <label class="ip-field">
              <span>Username claim</span><input formControlName="usernameClaim" />
              <small>Becomes the username of new users (falls back to the email).</small>
            </label>
            <label class="ip-field">
              <span>Profile sync</span>
              <select formControlName="syncMode">
                <option value="import">Import: copy the profile on the first sign-in only</option>
                <option value="force">Force: update email and names at every sign-in</option>
              </select>
            </label>
            <label class="ip-field"><span>Display order</span><input formControlName="displayOrder" type="number" min="0" max="1000" /></label>
          </div>

          <div class="ip-stack" style="gap: var(--ip-space-2)">
            <label class="ip-check"><input type="checkbox" formControlName="enabled" /> Enabled</label>
            <label class="ip-check"><input type="checkbox" formControlName="hideOnLogin" /> Hide on the sign-in page (reachable with kc_idp_hint)</label>
            <label class="ip-check">
              <input type="checkbox" formControlName="trustEmail" /> Trust emails verified by this provider
            </label>
            <small class="ip-muted">
              When trusted, new users get a verified email, and an existing user with the same verified email is linked without
              signing in again. Only trust providers that verify email ownership.
            </small>
          </div>

          <ip-alert [message]="save.error()" />
          <div class="ip-row">
            <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || save.busy()">
              {{ editing() === '' ? 'Create' : 'Save' }}
            </button>
            <button type="button" class="ip-btn" (click)="editing.set(null)">Cancel</button>
          </div>
        </form>
      }

      <ip-alert [message]="action.error()" />
      <div class="ip-card">
        @if (providers.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (providers.hasValue()) {
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>Name</th><th>Alias</th><th>Issuer</th><th>Callback URL</th><th>Status</th><th></th></tr></thead>
              <tbody>
                @for (p of providers.value(); track p.id) {
                  <tr>
                    <td>
                      {{ p.displayName }}
                      @if (p.hideOnLogin) { <span class="ip-badge">hidden</span> }
                      @if (p.trustEmail) { <span class="ip-badge">trusts email</span> }
                    </td>
                    <td><code>{{ p.alias }}</code></td>
                    <td><code style="word-break: break-all">{{ p.oidc.issuer }}</code></td>
                    <td>
                      <div class="ip-row" style="gap: var(--ip-space-1); flex-wrap: nowrap">
                        <code style="word-break: break-all">{{ p.redirectUri }}</code>
                        <button type="button" class="ip-btn ip-btn-sm" (click)="copy(p.redirectUri)">{{ copied() === p.redirectUri ? 'Copied' : 'Copy' }}</button>
                      </div>
                    </td>
                    <td><ip-status-badge [status]="p.enabled ? 'Enabled' : 'Disabled'" /></td>
                    <td class="ip-actions">
                      <button type="button" class="ip-btn ip-btn-sm" (click)="startEdit(p)">Edit</button>
                      <button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="remove(p.alias)">Delete</button>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="ip-muted">No identity providers.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <p class="ip-muted" style="margin-top: var(--ip-space-3)">
            Register the callback URL as a redirect URI of the client at the external provider.
          </p>
        }
      </div>
    </div>
  `,
})
export class IdentityProvidersPage {
  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  private readonly fb = inject(FormBuilder).nonNullable;

  /** null: no form; '': creating; otherwise the alias being edited. */
  protected readonly editing = signal<string | null>(null);
  protected readonly copied = signal<string | null>(null);
  protected readonly save = new Action();
  protected readonly action = new Action();
  protected readonly discovering = new Action();
  private aliasTouched = false;

  protected readonly form = this.fb.group({
    alias: [EMPTY_PROVIDER.alias, [Validators.required, Validators.pattern(/^[a-z0-9][a-z0-9-]{0,49}$/)]],
    displayName: [EMPTY_PROVIDER.displayName, [Validators.required, Validators.maxLength(100)]],
    enabled: [EMPTY_PROVIDER.enabled],
    hideOnLogin: [EMPTY_PROVIDER.hideOnLogin],
    trustEmail: [EMPTY_PROVIDER.trustEmail],
    syncMode: [EMPTY_PROVIDER.syncMode],
    displayOrder: [EMPTY_PROVIDER.displayOrder],
    issuer: [EMPTY_PROVIDER.issuer, Validators.required],
    authorizationUrl: [EMPTY_PROVIDER.authorizationUrl, [Validators.required, Validators.pattern(URL_PATTERN)]],
    tokenUrl: [EMPTY_PROVIDER.tokenUrl, [Validators.required, Validators.pattern(URL_PATTERN)]],
    jwksUrl: [EMPTY_PROVIDER.jwksUrl, [Validators.required, Validators.pattern(URL_PATTERN)]],
    userInfoUrl: [EMPTY_PROVIDER.userInfoUrl, Validators.pattern(URL_PATTERN)],
    clientId: [EMPTY_PROVIDER.clientId, Validators.required],
    clientSecret: [EMPTY_PROVIDER.clientSecret],
    clientAuthMethod: [EMPTY_PROVIDER.clientAuthMethod],
    scopes: [EMPTY_PROVIDER.scopes, Validators.required],
    usernameClaim: [EMPTY_PROVIDER.usernameClaim, Validators.required],
  });

  protected readonly providers = rxResource({ params: () => this.store.ref(), stream: ({ params }) => this.api.listIdentityProviders(params) });

  protected startCreate(): void {
    this.reset(EMPTY_PROVIDER);
    this.form.controls.clientSecret.setValidators(Validators.required);
    this.form.controls.clientSecret.updateValueAndValidity();
    this.aliasTouched = false;
    this.editing.set('');
  }

  protected startEdit(provider: IdentityProvider): void {
    this.reset(providerFormValue(provider));
    this.form.controls.clientSecret.clearValidators();
    this.form.controls.clientSecret.updateValueAndValidity();
    this.aliasTouched = true;
    this.editing.set(provider.alias);
  }

  protected onDisplayName(): void {
    if (this.editing() === '' && !this.aliasTouched && !this.form.controls.alias.dirty) {
      this.form.controls.alias.setValue(suggestAlias(this.form.controls.displayName.value));
    }
  }

  protected discover(): void {
    this.discovering.run(this.api.discoverIdentityProvider(this.store.requireRef(), this.form.controls.issuer.value.trim()), (found) =>
      this.form.patchValue({
        issuer: found.issuer,
        authorizationUrl: found.authorizationUrl,
        tokenUrl: found.tokenUrl,
        jwksUrl: found.jwksUrl,
        userInfoUrl: found.userInfoUrl ?? '',
      }),
    );
  }

  protected submit(): void {
    const alias = this.editing();
    if (alias === null) {
      return;
    }
    const creating = alias === '';
    const body = toProviderInput(this.form.getRawValue(), creating);
    const ref = this.store.requireRef();
    const request = creating ? this.api.createIdentityProvider(ref, body) : this.api.updateIdentityProvider(ref, alias, body);
    this.save.run(request, () => {
      this.editing.set(null);
      this.providers.reload();
    });
  }

  protected remove(alias: string): void {
    if (!confirm(`Delete ${alias}? Users lose their link to it, and users without another way to sign in cannot sign in.`)) {
      return;
    }
    this.action.run(this.api.deleteIdentityProvider(this.store.requireRef(), alias), () => {
      if (this.editing() === alias) {
        this.editing.set(null);
      }
      this.providers.reload();
    });
  }

  protected async copy(value: string): Promise<void> {
    await navigator.clipboard.writeText(value);
    this.copied.set(value);
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }

  private reset(value: ProviderFormValue): void {
    this.save.reset();
    this.discovering.reset();
    this.form.reset(value);
  }
}
