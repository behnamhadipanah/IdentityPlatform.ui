import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IdentityProvider, ManagementApi } from '@ip/api-client';
import { Alert, StatusBadge } from '@ip/design-system';
import { TranslatePipe, errorMessage, msg, t } from '@ip/shared';
import { Action } from '../core/action';
import {
  BROKER_NAME_ID_FORMATS, EMPTY_PROVIDER, formatCertificates, ProviderFormValue, providerFormValue, suggestAlias, toProviderInput,
} from './identity-provider-form';
import { RealmStore } from './realm-store';

const URL_PATTERN = /^https?:\/\/\S+$/;

/** External OpenID Connect and SAML 2.0 providers users can sign in with (Keycloak's identity providers). */
@Component({
  selector: 'ip-identity-providers',
  imports: [ReactiveFormsModule, Alert, StatusBadge, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <div class="ip-row">
        <p class="ip-muted">
          {{ 'Let users sign in with an external OpenID Connect or SAML 2.0 provider. New users are created on their first sign-in and linked to their external account.' | t }}
        </p>
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-primary" (click)="startCreate()">{{ 'New provider' | t }}</button>
      </div>

      @if (editing() !== null) {
        <form class="ip-card ip-stack" [formGroup]="form" (ngSubmit)="submit()">
          <h2>{{ editing() === '' ? ('New identity provider' | t) : ('Edit {name}' | t: { name: editing()! }) }}</h2>
          <label class="ip-field" style="max-width: 24rem">
            <span>{{ 'Protocol' | t }}</span>
            <select formControlName="type" (change)="applyType()">
              <option value="oidc">OpenID Connect</option>
              <option value="saml">SAML 2.0</option>
            </select>
            @if (editing() !== '') { <small>{{ 'The protocol cannot change.' | t }}</small> }
          </label>
          <div class="ip-grid-2">
            <label class="ip-field">
              <span>{{ 'Display name' | t }}</span><input formControlName="displayName" (input)="onDisplayName()" placeholder="Corporate SSO" />
              <small>{{ 'Shown on the sign-in page.' | t }}</small>
            </label>
            <label class="ip-field">
              <span>{{ 'Alias' | t }}</span><input formControlName="alias" autocomplete="off" [readonly]="editing() !== ''" />
              <small>{{ "Lowercase letters, digits and '-'. Part of the callback URL, so it cannot change." | t }}</small>
            </label>
          </div>

          @if (form.controls.type.value === 'oidc') {
          <div class="ip-row" style="align-items: flex-end">
            <label class="ip-field" style="flex: 1">
              <span>{{ 'Issuer' | t }}</span><input formControlName="issuer" type="url" placeholder="https://login.example.com/realms/main" />
            </label>
            <button type="button" class="ip-btn" [disabled]="!form.controls.issuer.value || discovering.busy()" (click)="discover()">
              {{ (discovering.busy() ? 'Reading…' : 'Fill from discovery') | t }}
            </button>
          </div>
          <ip-alert [message]="discovering.error()" />
          <div class="ip-grid-2">
            <label class="ip-field"><span>{{ 'Authorization URL' | t }}</span><input formControlName="authorizationUrl" type="url" /></label>
            <label class="ip-field"><span>{{ 'Token URL' | t }}</span><input formControlName="tokenUrl" type="url" /></label>
            <label class="ip-field"><span>{{ 'JWKS URL' | t }}</span><input formControlName="jwksUrl" type="url" /></label>
            <label class="ip-field">
              <span>{{ 'Userinfo URL' | t }}</span><input formControlName="userInfoUrl" type="url" />
              <small>{{ 'Optional. Read after the token exchange for claims missing from the ID token.' | t }}</small>
            </label>
          </div>

          <div class="ip-grid-2">
            <label class="ip-field"><span>{{ 'Client ID' | t }}</span><input formControlName="clientId" autocomplete="off" /></label>
            <label class="ip-field">
              <span>{{ 'Client secret' | t }}</span><input formControlName="clientSecret" type="password" autocomplete="new-password" />
              <small>{{ (editing() === '' ? 'Stored encrypted and never shown again.' : 'Leave empty to keep the stored secret.') | t }}</small>
            </label>
            <label class="ip-field">
              <span>{{ 'Client authentication' | t }}</span>
              <select formControlName="clientAuthMethod">
                <option value="client_secret_basic">{{ 'client_secret_basic (Authorization header)' | t }}</option>
                <option value="client_secret_post">{{ 'client_secret_post (form body)' | t }}</option>
              </select>
            </label>
            <label class="ip-field">
              <span>{{ 'Scopes' | t }}</span><input formControlName="scopes" />
              <small>{{ 'Must include openid.' | t }}</small>
            </label>
            <label class="ip-field">
              <span>{{ 'Username claim' | t }}</span><input formControlName="usernameClaim" />
              <small>{{ 'Becomes the username of new users (falls back to the email).' | t }}</small>
            </label>
          </div>
          } @else {
          @if (samlInfo(); as sp) {
            <div class="ip-stack" style="gap: var(--ip-space-2)">
              <strong>{{ 'Give these to the identity provider' | t }}</strong>
              @for (item of sp; track item.label) {
                <div class="ip-row" style="gap: var(--ip-space-1)">
                  <span class="ip-muted" style="min-width: 12rem">{{ item.label | t }}</span>
                  <code style="word-break: break-all">{{ item.value }}</code>
                  <button type="button" class="ip-btn ip-btn-sm" (click)="copy(item.value)">{{ (copied() === item.value ? 'Copied' : 'Copy') | t }}</button>
                </div>
              }
            </div>
          } @else {
            <p class="ip-muted">
              {{ 'After creating the provider, give its SP metadata URL (or entity ID and assertion consumer service URL) to the identity provider.' | t }}
            </p>
          }
          <div class="ip-row" style="align-items: flex-end">
            <label class="ip-field" style="flex: 1">
              <span>{{ 'IdP metadata URL' | t }}</span><input formControlName="samlMetadataUrl" type="url" placeholder="https://idp.example.com/saml/metadata" />
              <small>{{ 'Optional. When set, signing certificates are refreshed from it if a signature stops verifying (key rollover).' | t }}</small>
            </label>
            <button type="button" class="ip-btn" [disabled]="!form.controls.samlMetadataUrl.value || importing.busy()" (click)="importMetadata()">
              {{ (importing.busy() ? 'Reading…' : 'Import from URL') | t }}
            </button>
          </div>
          <details>
            <summary>{{ 'Paste the metadata XML instead' | t }}</summary>
            <div class="ip-stack" style="margin-top: var(--ip-space-2)">
              <label class="ip-field"><span>{{ 'Metadata XML' | t }}</span><textarea rows="5" [value]="metadataXml()" (input)="metadataXml.set($any($event.target).value)" placeholder="<EntityDescriptor …>"></textarea></label>
              <div><button type="button" class="ip-btn" [disabled]="!metadataXml().trim() || importing.busy()" (click)="importMetadata(true)">{{ 'Import XML' | t }}</button></div>
            </div>
          </details>
          <ip-alert [message]="importing.error()" />
          <div class="ip-grid-2">
            <label class="ip-field"><span>{{ 'IdP entity ID' | t }}</span><input formControlName="samlEntityId" /></label>
            <label class="ip-field"><span>{{ 'Single sign-on URL' | t }}</span><input formControlName="samlSingleSignOnUrl" type="url" /><small>{{ 'HTTP-Redirect binding.' | t }}</small></label>
          </div>
          <label class="ip-field">
            <span>{{ 'Signing certificates' | t }}</span>
            <textarea formControlName="samlCertificates" rows="6" spellcheck="false" style="font-family: var(--ip-font-mono, monospace); font-size: 0.8rem"></textarea>
            <small>{{ 'PEM or base64. Separate several certificates with a blank line; during a key rollover, keep both.' | t }}</small>
          </label>
          <div class="ip-grid-2">
            <label class="ip-field">
              <span>{{ 'NameID format' | t }}</span>
              <select formControlName="samlNameIdFormat">
                @for (f of nameIdFormats; track f.value) { <option [value]="f.value">{{ f.label | t }}</option> }
              </select>
            </label>
            <label class="ip-field">
              <span>{{ 'Principal attribute' | t }}</span><input formControlName="samlPrincipalAttribute" placeholder="NameID" />
              <small>{{ 'Attribute that identifies the user. Empty uses the NameID.' | t }}</small>
            </label>
            <label class="ip-field">
              <span>{{ 'Username attribute' | t }}</span><input formControlName="samlUsernameAttribute" placeholder="NameID" />
              <small>{{ 'Becomes the username of new users. Empty uses the NameID, then the email.' | t }}</small>
            </label>
            <label class="ip-field"><span>{{ 'Email attribute' | t }}</span><input formControlName="samlEmailAttribute" /></label>
            <label class="ip-field"><span>{{ 'First name attribute' | t }}</span><input formControlName="samlFirstNameAttribute" /></label>
            <label class="ip-field"><span>{{ 'Last name attribute' | t }}</span><input formControlName="samlLastNameAttribute" /></label>
          </div>
          <label class="ip-check"><input type="checkbox" formControlName="samlWantAssertionsSigned" /> {{ 'Require signed assertions (a signed response alone is refused)' | t }}</label>
          }

          <div class="ip-grid-2">
            <label class="ip-field">
              <span>{{ 'Profile sync' | t }}</span>
              <select formControlName="syncMode">
                <option value="import">{{ 'Import: copy the profile on the first sign-in only' | t }}</option>
                <option value="force">{{ 'Force: update email and names at every sign-in' | t }}</option>
              </select>
            </label>
            <label class="ip-field"><span>{{ 'Display order' | t }}</span><input formControlName="displayOrder" type="number" min="0" max="1000" /></label>
          </div>

          <div class="ip-stack" style="gap: var(--ip-space-2)">
            <label class="ip-check"><input type="checkbox" formControlName="enabled" /> {{ 'Enabled' | t }}</label>
            <label class="ip-check"><input type="checkbox" formControlName="hideOnLogin" /> {{ 'Hide on the sign-in page (reachable with kc_idp_hint)' | t }}</label>
            <label class="ip-check">
              <input type="checkbox" formControlName="trustEmail" /> {{ 'Trust emails verified by this provider' | t }}
            </label>
            <small class="ip-muted">
              {{ 'When trusted, new users get a verified email, and an existing user with the same verified email is linked without signing in again. Only trust providers that verify email ownership.' | t }}
            </small>
          </div>

          <ip-alert [message]="save.error()" />
          <div class="ip-row">
            <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || save.busy()">
              {{ (editing() === '' ? 'Create' : 'Save') | t }}
            </button>
            <button type="button" class="ip-btn" (click)="editing.set(null)">{{ 'Cancel' | t }}</button>
          </div>
        </form>
      }

      <ip-alert [message]="action.error()" />
      <div class="ip-card">
        @if (providers.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (providers.hasValue()) {
          <div class="ip-table-wrap" tabindex="0" role="region" [attr.aria-label]="'Identity providers' | t">
            <table class="ip-table">
              <thead><tr><th>{{ 'Name' | t }}</th><th>{{ 'Alias' | t }}</th><th>{{ 'Issuer / entity ID' | t }}</th><th>{{ 'Callback URL' | t }}</th><th>{{ 'Status' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
              <tbody>
                @for (p of providers.value(); track p.id) {
                  <tr>
                    <td>
                      {{ p.displayName }}
                      @if (p.hideOnLogin) { <span class="ip-badge">{{ 'hidden' | t }}</span> }
                      @if (p.trustEmail) { <span class="ip-badge">{{ 'trusts email' | t }}</span> }
                    </td>
                    <td><code>{{ p.alias }}</code></td>
                    <td>
                      <span class="ip-badge">{{ p.type === 'saml' ? 'SAML' : 'OIDC' }}</span>
                      <code style="word-break: break-all">{{ p.oidc?.issuer ?? p.saml?.entityId }}</code>
                    </td>
                    <td>
                      <div class="ip-row" style="gap: var(--ip-space-1); flex-wrap: nowrap">
                        <code style="word-break: break-all">{{ p.redirectUri }}</code>
                        <button type="button" class="ip-btn ip-btn-sm" (click)="copy(p.redirectUri)">{{ (copied() === p.redirectUri ? 'Copied' : 'Copy') | t }}</button>
                      </div>
                    </td>
                    <td><ip-status-badge [status]="p.enabled ? 'Enabled' : 'Disabled'" /></td>
                    <td class="ip-actions">
                      <button type="button" class="ip-btn ip-btn-sm" (click)="startEdit(p)">{{ 'Edit' | t }}</button>
                      <button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="remove(p.alias)">{{ 'Delete' | t }}</button>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="ip-muted">{{ 'No identity providers.' | t }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <p class="ip-muted" style="margin-top: var(--ip-space-3)">
            {{ 'For OpenID Connect, register the callback URL as a redirect URI of the client at the external provider. For SAML, it is the assertion consumer service URL; the SP metadata shown when editing the provider has it too.' | t }}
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
  protected readonly importing = new Action();
  protected readonly nameIdFormats = BROKER_NAME_ID_FORMATS;
  protected readonly metadataXml = signal('');
  /** Service provider details of the SAML provider being edited. */
  protected readonly samlInfo = signal<{ label: string; value: string }[] | null>(null);
  private aliasTouched = false;

  protected readonly form = this.fb.group({
    alias: [EMPTY_PROVIDER.alias, [Validators.required, Validators.pattern(/^[a-z0-9][a-z0-9-]{0,49}$/)]],
    displayName: [EMPTY_PROVIDER.displayName, [Validators.required, Validators.maxLength(100)]],
    enabled: [EMPTY_PROVIDER.enabled],
    hideOnLogin: [EMPTY_PROVIDER.hideOnLogin],
    trustEmail: [EMPTY_PROVIDER.trustEmail],
    syncMode: [EMPTY_PROVIDER.syncMode],
    displayOrder: [EMPTY_PROVIDER.displayOrder],
    type: [EMPTY_PROVIDER.type],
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
    samlEntityId: [EMPTY_PROVIDER.samlEntityId, [Validators.required, Validators.maxLength(1024)]],
    samlSingleSignOnUrl: [EMPTY_PROVIDER.samlSingleSignOnUrl, [Validators.required, Validators.pattern(URL_PATTERN)]],
    samlCertificates: [EMPTY_PROVIDER.samlCertificates, Validators.required],
    samlMetadataUrl: [EMPTY_PROVIDER.samlMetadataUrl, Validators.pattern(URL_PATTERN)],
    samlNameIdFormat: [EMPTY_PROVIDER.samlNameIdFormat],
    samlWantAssertionsSigned: [EMPTY_PROVIDER.samlWantAssertionsSigned],
    samlPrincipalAttribute: [EMPTY_PROVIDER.samlPrincipalAttribute],
    samlUsernameAttribute: [EMPTY_PROVIDER.samlUsernameAttribute],
    samlEmailAttribute: [EMPTY_PROVIDER.samlEmailAttribute],
    samlFirstNameAttribute: [EMPTY_PROVIDER.samlFirstNameAttribute],
    samlLastNameAttribute: [EMPTY_PROVIDER.samlLastNameAttribute],
  });

  private static readonly OIDC_CONTROLS = [
    'issuer', 'authorizationUrl', 'tokenUrl', 'jwksUrl', 'userInfoUrl', 'clientId', 'clientSecret', 'clientAuthMethod', 'scopes', 'usernameClaim',
  ] as const;
  private static readonly SAML_CONTROLS = [
    'samlEntityId', 'samlSingleSignOnUrl', 'samlCertificates', 'samlMetadataUrl', 'samlNameIdFormat', 'samlWantAssertionsSigned',
    'samlPrincipalAttribute', 'samlUsernameAttribute', 'samlEmailAttribute', 'samlFirstNameAttribute', 'samlLastNameAttribute',
  ] as const;

  protected readonly providers = rxResource({ params: () => this.store.ref(), stream: ({ params }) => this.api.listIdentityProviders(params) });

  protected startCreate(): void {
    this.reset(EMPTY_PROVIDER);
    this.form.controls.clientSecret.setValidators(Validators.required);
    this.form.controls.clientSecret.updateValueAndValidity();
    this.aliasTouched = false;
    this.samlInfo.set(null);
    this.form.controls.type.enable();
    this.applyType();
    this.editing.set('');
  }

  protected startEdit(provider: IdentityProvider): void {
    this.reset(providerFormValue(provider));
    this.form.controls.clientSecret.clearValidators();
    this.form.controls.clientSecret.updateValueAndValidity();
    this.aliasTouched = true;
    const sp = provider.saml;
    this.samlInfo.set(
      sp
        ? [
            { label: msg('SP entity ID'), value: sp.serviceProviderEntityId },
            { label: msg('Assertion consumer service'), value: provider.redirectUri },
            { label: msg('SP metadata URL'), value: sp.serviceProviderMetadataUrl },
          ]
        : null,
    );
    this.form.controls.type.disable();
    this.applyType();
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

  /** Turns on the controls of the chosen protocol, so only they are validated. */
  protected applyType(): void {
    const saml = this.form.controls.type.value === 'saml';
    for (const name of IdentityProvidersPage.OIDC_CONTROLS) {
      if (saml) { this.form.controls[name].disable(); } else { this.form.controls[name].enable(); }
    }
    for (const name of IdentityProvidersPage.SAML_CONTROLS) {
      if (saml) { this.form.controls[name].enable(); } else { this.form.controls[name].disable(); }
    }
  }

  protected importMetadata(fromXml = false): void {
    const source = fromXml ? { metadataXml: this.metadataXml() } : { metadataUrl: this.form.controls.samlMetadataUrl.value.trim() };
    this.importing.run(this.api.importSamlMetadata(this.store.requireRef(), source), (found) => {
      this.form.patchValue({
        samlEntityId: found.entityId,
        samlSingleSignOnUrl: found.singleSignOnUrl,
        samlCertificates: formatCertificates(found.signingCertificates),
        samlMetadataUrl: found.metadataUrl ?? this.form.controls.samlMetadataUrl.value,
      });
      this.form.markAsDirty();
    });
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
    if (!confirm(t('Delete {name}? Users lose their link to it, and users without another way to sign in cannot sign in.', { name: alias }))) {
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
    this.importing.reset();
    this.metadataXml.set('');
    this.form.reset(value);
  }
}
