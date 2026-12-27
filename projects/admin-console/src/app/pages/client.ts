import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClientWithSecret, ManagementApi } from '@ip/api-client';
import { Alert, Icon, StatusBadge } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { ClientSettingsFields } from './client-settings-fields';
import { clientSettingsForm, fillClientSettings, toClientSettings } from './client-form';
import { RealmStore } from './realm-store';
import { SecretNotice } from './secret-notice';
import { NamedItem, NamedItems } from './named-items';

@Component({
  selector: 'ip-client',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, Alert, Icon, StatusBadge, ClientSettingsFields, SecretNotice, NamedItems],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="ip-back" routerLink=".."><ip-icon name="back" />All clients</a>
    @if (client.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (client.hasValue()) {
      @let c = client.value();
      <div class="ip-stack">
        <header class="ip-row">
          <h1><code>{{ c.clientId }}</code></h1>
          <ip-status-badge [status]="c.enabled ? 'Enabled' : 'Disabled'" />
          <span class="ip-badge">{{ c.protocol === 'saml' ? 'SAML' : c.type }}</span>
          <span class="ip-spacer"></span>
          @if (c.type === 'confidential') {
            <a class="ip-btn" routerLink="authorization">Authorization</a>
            <button type="button" class="ip-btn" [disabled]="actions.busy()" (click)="rotate()">Rotate secret</button>
          }
          @if (c.enabled) {
            <button type="button" class="ip-btn ip-btn-danger" [disabled]="actions.busy()" (click)="setEnabled(false)">Disable</button>
          } @else {
            <button type="button" class="ip-btn" [disabled]="actions.busy()" (click)="setEnabled(true)">Enable</button>
          }
        </header>
        <ip-alert [message]="actions.error()" />
        @if (rotated(); as result) {
          <ip-secret-notice [result]="result" (dismiss)="rotated.set(null)" />
        }
        <section class="ip-card">
          <dl class="ip-dl">
            <dt>ID</dt><dd><code>{{ c.id }}</code></dd>
            <dt>Created</dt><dd>{{ c.createdAt | date: 'medium' }}</dd>
            @if (c.protocol === 'saml' && issuer(); as iss) {
              <dt>IdP metadata</dt><dd><code>{{ iss }}/protocol/saml/descriptor</code></dd>
              <dt>IdP SSO URL</dt><dd><code>{{ iss }}/protocol/saml</code></dd>
            }
            @if (c.secretRotatedAt) {
              <dt>Secret rotated</dt><dd>{{ c.secretRotatedAt | date: 'medium' }}</dd>
            }
          </dl>
        </section>
        <form class="ip-card ip-form" (submit)="$event.preventDefault(); save()">
          <h2>Settings</h2>
          <ip-client-settings-fields [form]="form" [confidential]="confidential()" [saml]="saml()" />
          <ip-alert [message]="saving.error()" />
          <ip-alert kind="success" [message]="saving.success()" />
          <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || saving.busy()">Save</button></div>
        </form>
        <section class="ip-stack">
          <h2>Client roles</h2>
          <p class="ip-muted" style="margin: 0">
            @if (c.protocol === 'saml') {
              Assertions for this client carry them in the <code>roles</code> attribute.
            } @else {
              Tokens carry them as <code>resource_access.{{ c.clientId }}.roles</code>.
            }
            To include one in a realm role, open that role on the Roles tab.
          </p>
          <ip-named-items
            noun="Client role"
            [items]="clientRoles.hasValue() ? clientRoles.value().items : []"
            [busy]="roleActions.busy()"
            [error]="roleActions.error()"
            (create)="createRole($event)"
            (remove)="removeRole($event)"
          />
        </section>
      </div>
    } @else {
      <p class="ip-muted">Loading…</p>
    }
  `,
})
export class ClientPage {
  /** Internal client id (GUID) from the route. */
  readonly clientId = input.required<string>();

  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  protected readonly form = clientSettingsForm(inject(NonNullableFormBuilder));
  protected readonly actions = new Action();
  protected readonly saving = new Action();
  protected readonly rotated = signal<ClientWithSecret | null>(null);

  protected readonly client = rxResource({
    params: () => {
      const ref = this.store.ref();
      return ref ? { ref, id: this.clientId() } : undefined;
    },
    stream: ({ params }) => this.api.getClient(params.ref, params.id),
  });
  protected readonly roleActions = new Action();
  protected readonly clientRoles = rxResource({
    params: () => {
      const ref = this.store.ref();
      return ref && this.client.hasValue() ? { ref, clientId: this.client.value().clientId } : undefined;
    },
    stream: ({ params }) => this.api.listRoles(params.ref, { clientId: params.clientId }),
  });
  protected readonly confidential = computed(() => this.client.hasValue() && this.client.value().type === 'confidential');
  protected readonly saml = computed(() => this.client.hasValue() && this.client.value().protocol === 'saml');
  protected readonly issuer = computed(() => (this.store.realm.hasValue() ? this.store.realm.value().issuer : null));

  constructor() {
    effect(() => {
      if (this.client.hasValue()) {
        fillClientSettings(this.form, this.client.value());
      }
    });
  }

  protected save(): void {
    this.saving.run(this.api.updateClient(this.store.requireRef(), this.clientId(), toClientSettings(this.form, this.saml())), (c) => this.client.set(c), 'Client saved.');
  }

  protected setEnabled(enabled: boolean): void {
    this.actions.run(this.api.setClientEnabled(this.store.requireRef(), this.clientId(), enabled), (c) => this.client.set(c));
  }

  protected rotate(): void {
    if (!confirm('Rotate the client secret? The current secret stops working immediately.')) {
      return;
    }
    this.actions.run(this.api.rotateClientSecret(this.store.requireRef(), this.clientId()), (result) => {
      this.rotated.set(result);
      this.client.set(result.client);
    });
  }

  protected createRole(body: { name: string; description: string | null }): void {
    const clientId = this.client.value()?.clientId;
    this.roleActions.run(this.api.createRole(this.store.requireRef(), { ...body, clientId }), () => this.clientRoles.reload());
  }

  protected removeRole(role: NamedItem): void {
    if (!confirm(`Delete client role ${role.name}?`)) {
      return;
    }
    this.roleActions.run(this.api.deleteRole(this.store.requireRef(), role.id), () => this.clientRoles.reload());
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
