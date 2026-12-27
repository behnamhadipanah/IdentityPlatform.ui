import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import { ManagementApi, Role, User } from '@ip/api-client';
import { Alert, Icon, StatusBadge } from '@ip/design-system';
import { TranslatePipe, WhenPipe, errorMessage, t } from '@ip/shared';
import { Action } from '../core/action';
import { RealmStore } from './realm-store';
import { allRoles, roleLabel } from './role';

@Component({
  selector: 'ip-user',
  imports: [ReactiveFormsModule, RouterLink, Alert, Icon, StatusBadge, TranslatePipe, WhenPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="ip-back" routerLink=".."><ip-icon name="back" />{{ 'All users' | t }}</a>
    @if (user.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (user.hasValue()) {
      @let u = user.value();
      <div class="ip-stack">
        <header class="ip-row">
          <h1>{{ u.username }}</h1>
          <ip-status-badge [status]="u.enabled ? 'Enabled' : 'Disabled'" />
          <span class="ip-spacer"></span>
          <button type="button" class="ip-btn" [disabled]="account.busy()" (click)="unlock()">{{ 'Unlock' | t }}</button>
          @if (u.enabled) {
            <button type="button" class="ip-btn ip-btn-danger" [disabled]="account.busy()" (click)="setEnabled(false)">{{ 'Disable' | t }}</button>
          } @else {
            <button type="button" class="ip-btn" [disabled]="account.busy()" (click)="setEnabled(true)">{{ 'Enable' | t }}</button>
          }
          <button type="button" class="ip-btn ip-btn-danger" [disabled]="account.busy()" (click)="remove(u.username)">{{ 'Delete' | t }}</button>
        </header>
        <ip-alert [message]="account.error()" />
        <ip-alert kind="success" [message]="account.success()" />

        <div class="ip-split">
          <form class="ip-card ip-form" [formGroup]="profile" (ngSubmit)="saveProfile()">
            <h2>{{ 'Profile' | t }}</h2>
            <dl class="ip-dl">
              <dt>{{ 'ID' | t }}</dt><dd><code>{{ u.id }}</code></dd>
              <dt>{{ 'Created' | t }}</dt><dd>{{ u.createdAt | when: 'medium' }}</dd>
              <dt>{{ 'Password' | t }}</dt><dd>{{ (u.hasPassword ? 'Set' : 'Not set') | t }}</dd>
            </dl>
            <label class="ip-field"><span>{{ 'Email' | t }}</span><input type="email" formControlName="email" /></label>
            <label class="ip-check"><input type="checkbox" formControlName="emailVerified" /> {{ 'Email is verified' | t }}</label>
            <div class="ip-grid-2">
              <label class="ip-field"><span>{{ 'First name' | t }}</span><input formControlName="firstName" /></label>
              <label class="ip-field"><span>{{ 'Last name' | t }}</span><input formControlName="lastName" /></label>
            </div>
            <ip-alert [message]="profileSave.error()" />
            <ip-alert kind="success" [message]="profileSave.success()" />
            <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="profile.invalid || profileSave.busy()">{{ 'Save profile' | t }}</button></div>
          </form>

          <form class="ip-card ip-form" [formGroup]="password" (ngSubmit)="setPassword()">
            <h2>{{ 'Set password' | t }}</h2>
            <label class="ip-field"><span>{{ 'New password' | t }}</span><input type="password" formControlName="password" autocomplete="new-password" /><small>{{ "Must meet the realm's password policy." | t }}</small></label>
            <ip-alert [message]="passwordSave.error()" />
            <ip-alert kind="success" [message]="passwordSave.success()" />
            <div class="ip-row"><button type="submit" class="ip-btn" [disabled]="password.invalid || passwordSave.busy()">{{ 'Set password' | t }}</button></div>
          </form>
        </div>

        <section class="ip-card">
          <h2>{{ 'Roles' | t }}</h2>
          @if (roles.error(); as error) {
            <ip-alert [message]="describe(error)" />
          } @else if (roles.hasValue()) {
            @let r = roles.value();
            <p class="ip-muted" style="margin-top: 0">{{ 'Checked roles are assigned directly. Roles from groups and included roles are added on top.' | t }}</p>
            <div class="ip-stack" style="gap: var(--ip-space-2)">
              @for (role of r.all; track role.id) {
                <label class="ip-check">
                  <input type="checkbox" [checked]="r.direct.has(role.id)" [disabled]="roleSave.busy()" (change)="toggleRole(role.id, $any($event.target).checked)" />
                  <code>{{ label(role) }}</code>
                  @if (r.fromGroups.has(role.id)) { <span class="ip-badge">{{ 'from group' | t }}</span> }
                  @if (role.description) { <span class="ip-muted">— {{ role.description }}</span> }
                </label>
              } @empty {
                <p class="ip-muted">{{ 'This realm has no roles yet.' | t }}</p>
              }
            </div>
            <dl class="ip-dl" style="margin-top: var(--ip-space-3)">
              <dt>{{ 'Effective realm roles' | t }}</dt>
              <dd>{{ r.effective.realmRoles.join(', ') || ('none' | t) }}</dd>
              @for (entry of clientRoleEntries(r.effective.clientRoles); track entry[0]) {
                <dt>{{ entry[0] }}</dt><dd>{{ entry[1].join(', ') }}</dd>
              }
            </dl>
          }
          <ip-alert [message]="roleSave.error()" />
        </section>

        <section class="ip-card">
          <div class="ip-row" style="margin-bottom: var(--ip-space-3)">
            <h2>{{ 'Sessions' | t }}</h2>
            <span class="ip-spacer"></span>
            <button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="sessionSave.busy() || !activeSessions()" (click)="revokeAll()">{{ 'Sign out everywhere' | t }}</button>
          </div>
          @if (sessions.hasValue()) {
            <div class="ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>{{ 'Signed in' | t }}</th><th>{{ 'Last seen' | t }}</th><th>{{ 'Methods' | t }}</th><th>{{ 'Client' | t }}</th><th>{{ 'Status' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
                <tbody>
                  @for (s of sessions.value(); track s.id) {
                    <tr>
                      <td>{{ s.authenticatedAt | when: 'short' }}</td>
                      <td>{{ s.lastSeenAt | when: 'short' }}</td>
                      <td>{{ s.authenticationMethods.join(', ') }}</td>
                      <td class="ip-muted">{{ s.ipAddress ?? '' }}</td>
                      <td><ip-status-badge [status]="s.active ? 'Active' : 'Ended'" /></td>
                      <td class="ip-actions">
                        @if (s.active) {
                          <button type="button" class="ip-btn ip-btn-sm" [disabled]="sessionSave.busy()" (click)="revoke(s.id)">{{ 'Sign out' | t }}</button>
                        }
                      </td>
                    </tr>
                  } @empty {
                    <tr><td colspan="6" class="ip-muted">{{ 'No sessions.' | t }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
          <ip-alert [message]="sessionSave.error()" />
        </section>

        <section class="ip-card">
          <h2>{{ 'Credentials' | t }}</h2>
          <div class="ip-row" style="margin-bottom: var(--ip-space-3)">
            <span>{{ 'Authenticator app (TOTP)' | t }}</span>
            <span class="ip-spacer"></span>
            <button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="credentialSave.busy()" (click)="removeOtp()">{{ 'Remove authenticator' | t }}</button>
          </div>
          @if (passkeys.hasValue()) {
            <div class="ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>{{ 'Passkey' | t }}</th><th>{{ 'Added' | t }}</th><th>{{ 'Last used' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
                <tbody>
                  @for (p of passkeys.value(); track p.id) {
                    <tr>
                      <td>{{ p.name }}</td>
                      <td>{{ p.createdAt | when: 'short' }}</td>
                      <td>{{ p.lastUsedAt ? (p.lastUsedAt | when: 'short') : ('Never' | t) }}</td>
                      <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="credentialSave.busy()" (click)="removePasskey(p.id)">{{ 'Remove' | t }}</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="ip-muted">{{ 'No passkeys.' | t }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
          <ip-alert [message]="credentialSave.error()" />
          <ip-alert kind="success" [message]="credentialSave.success()" />
        </section>

        <section class="ip-card">
          <h2>{{ 'Identity provider links' | t }}</h2>
          @if (links.hasValue()) {
            <div class="ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>{{ 'Provider' | t }}</th><th>{{ 'External user' | t }}</th><th>{{ 'Subject' | t }}</th><th>{{ 'Linked on' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
                <tbody>
                  @for (l of links.value(); track l.alias) {
                    <tr>
                      <td>{{ l.displayName ?? l.alias }}</td>
                      <td>{{ l.username ?? '' }}</td>
                      <td><code style="word-break: break-all">{{ l.subject }}</code></td>
                      <td>{{ l.createdAt | when: 'short' }}</td>
                      <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="linkSave.busy()" (click)="removeLink(l.alias)">{{ 'Unlink' | t }}</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="ip-muted">{{ 'Not linked to any identity provider.' | t }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
          <ip-alert [message]="linkSave.error()" />
        </section>
      </div>
    } @else {
      <p class="ip-muted">{{ 'Loading…' | t }}</p>
    }
  `,
})
export class UserPage {
  readonly userId = input.required<string>();

  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly account = new Action();
  protected readonly profileSave = new Action();
  protected readonly passwordSave = new Action();
  protected readonly roleSave = new Action();
  protected readonly sessionSave = new Action();
  protected readonly credentialSave = new Action();

  protected readonly profile = this.fb.group({
    email: ['', Validators.email],
    emailVerified: [false],
    firstName: [''],
    lastName: [''],
  });
  protected readonly password = this.fb.group({ password: ['', Validators.required] });

  private readonly params = computed(() => {
    const ref = this.store.ref();
    return ref ? { ref, userId: this.userId() } : undefined;
  });

  protected readonly user = rxResource({ params: this.params, stream: ({ params }) => this.api.getUser(params.ref, params.userId) });
  protected readonly roles = rxResource({
    params: this.params,
    stream: ({ params }) =>
      forkJoin({ all: allRoles(this.api, params.ref), mappings: this.api.userRoleMappings(params.ref, params.userId) }).pipe(
        map(({ all, mappings }) => ({
          all,
          direct: new Set(mappings.direct.map((role) => role.id)),
          fromGroups: new Set(mappings.fromGroups.map((role) => role.id)),
          effective: mappings.effective,
        })),
      ),
  });
  protected readonly sessions = rxResource({ params: this.params, stream: ({ params }) => this.api.userSessions(params.ref, params.userId) });
  protected readonly links = rxResource({ params: this.params, stream: ({ params }) => this.api.federatedIdentities(params.ref, params.userId) });
  protected readonly linkSave = new Action();
  protected readonly passkeys = rxResource({ params: this.params, stream: ({ params }) => this.api.listPasskeys(params.ref, params.userId) });
  protected readonly activeSessions = computed(() => (this.sessions.hasValue() ? this.sessions.value().some((s) => s.active) : false));

  constructor() {
    effect(() => {
      if (this.user.hasValue()) {
        this.resetProfile(this.user.value());
      }
    });
  }

  protected setEnabled(enabled: boolean): void {
    this.account.run(this.api.setUserEnabled(this.store.requireRef(), this.userId(), enabled), (u) => this.user.set(u));
  }

  protected remove(username: string): void {
    if (!confirm(t('Delete {name}? Their sessions end and their roles, credentials and external links are removed. This cannot be undone.', { name: username }))) {
      return;
    }
    this.account.run(this.api.deleteUser(this.store.requireRef(), this.userId()), () => void this.router.navigate(['..'], { relativeTo: this.route }));
  }

  protected unlock(): void {
    this.account.run(this.api.unlockUser(this.store.requireRef(), this.userId()), undefined, t('Failed sign-in lockout cleared.'));
  }

  protected saveProfile(): void {
    const v = this.profile.getRawValue();
    this.profileSave.run(
      this.api.updateUser(this.store.requireRef(), this.userId(), {
        email: v.email.trim() || null,
        emailVerified: v.emailVerified,
        firstName: v.firstName.trim() || null,
        lastName: v.lastName.trim() || null,
      }),
      (u) => this.user.set(u),
      t('Profile saved.'),
    );
  }

  protected setPassword(): void {
    this.passwordSave.run(
      this.api.setPassword(this.store.requireRef(), this.userId(), this.password.getRawValue().password),
      () => {
        this.password.reset();
        this.user.reload();
      },
      t('Password set.'),
    );
  }

  protected toggleRole(roleId: string, assigned: boolean): void {
    this.roleSave.run(this.api.assignRole(this.store.requireRef(), roleId, this.userId(), assigned), () => this.roles.reload());
  }

  protected revoke(sessionId: string): void {
    this.sessionSave.run(this.api.revokeSession(this.store.requireRef(), sessionId), () => this.sessions.reload());
  }

  protected revokeAll(): void {
    this.sessionSave.run(this.api.revokeUserSessions(this.store.requireRef(), this.userId()), () => this.sessions.reload());
  }

  protected removeOtp(): void {
    if (!confirm(t('Remove the authenticator app of this user? They will set one up again at their next sign-in if it is required.'))) {
      return;
    }
    this.credentialSave.run(this.api.removeOtp(this.store.requireRef(), this.userId()), undefined, t('Authenticator removed.'));
  }

  protected removeLink(alias: string): void {
    if (!confirm(t('Unlink {name}? The next sign-in with it is treated as a first sign-in.', { name: alias }))) {
      return;
    }
    this.linkSave.run(this.api.removeFederatedIdentity(this.store.requireRef(), this.userId(), alias), () => this.links.reload());
  }

  protected removePasskey(passkeyId: string): void {
    this.credentialSave.run(this.api.removePasskey(this.store.requireRef(), this.userId(), passkeyId), () => this.passkeys.reload(), t('Passkey removed.'));
  }

  protected label(role: Role): string {
    return roleLabel(role);
  }

  protected clientRoleEntries(roles: Record<string, string[]>): [string, string[]][] {
    return Object.entries(roles);
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }

  private resetProfile(user: User): void {
    this.profile.reset({
      email: user.email ?? '',
      emailVerified: user.emailVerified,
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
    });
  }
}
