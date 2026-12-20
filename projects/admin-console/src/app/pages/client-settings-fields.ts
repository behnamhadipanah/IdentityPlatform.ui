import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ClientSettingsForm } from './client-form';

/** The shared settings fields of the register and edit client forms. */
@Component({
  selector: 'ip-client-settings-fields',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-form" [formGroup]="form()">
      <label class="ip-field"><span>Display name</span><input formControlName="displayName" /></label>
      <fieldset class="ip-stack" style="gap: var(--ip-space-2); border: 0; padding: 0; margin: 0">
        <legend style="font-weight: 500; margin-bottom: var(--ip-space-1)">Grant types</legend>
        <label class="ip-check"><input type="checkbox" formControlName="grantAuthorizationCode" /> Authorization code (with PKCE)</label>
        <label class="ip-check"><input type="checkbox" formControlName="grantRefreshToken" /> Refresh token</label>
        @if (confidential()) {
          <label class="ip-check"><input type="checkbox" formControlName="grantClientCredentials" /> Client credentials</label>
        }
        <label class="ip-check"><input type="checkbox" formControlName="grantUmaTicket" /> UMA ticket (requesting party tokens)</label>
      </fieldset>
      <label class="ip-field"><span>Redirect URIs</span><textarea formControlName="redirectUris"></textarea><small>One per line. Matched exactly.</small></label>
      <label class="ip-field"><span>Post-logout redirect URIs</span><textarea formControlName="postLogoutRedirectUris"></textarea></label>
      <label class="ip-field"><span>Allowed web origins (CORS)</span><textarea formControlName="allowedOrigins"></textarea><small>For browser apps, e.g. https://app.example.com</small></label>
      <label class="ip-field"><span>Allowed scopes</span><input formControlName="allowedScopes" /><small>Space separated.</small></label>
      <label class="ip-field"><span>Audiences</span><textarea formControlName="audiences"></textarea><small>Added to the access token's aud claim.</small></label>
      <label class="ip-field"><span>User attributes as claims</span><textarea formControlName="userAttributeClaims"></textarea><small>User attribute names copied into tokens, one per line.</small></label>
      <label class="ip-field"><span>User ID claim</span><input formControlName="userIdClaim" /><small>Optional attribute used as the sub claim for this client.</small></label>
    </div>
  `,
})
export class ClientSettingsFields {
  readonly form = input.required<ClientSettingsForm>();
  readonly confidential = input(false);
}
