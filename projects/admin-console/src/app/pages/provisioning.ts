import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClientWithSecret, ManagementApi } from '@ip/api-client';
import { Alert } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { canProvision, SCIM_SCOPE, scimBaseUrl, scimClient } from './provisioning-form';
import { RealmStore } from './realm-store';
import { SecretNotice } from './secret-notice';

/** SCIM 2.0 provisioning: where a directory such as Entra ID or Okta sends users and groups, and which clients may. */
@Component({
  selector: 'ip-provisioning',
  imports: [ReactiveFormsModule, RouterLink, Alert, SecretNotice],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.realm.hasValue()) {
      <div class="ip-stack">
        <section class="ip-card ip-stack">
          <h2>SCIM 2.0 provisioning</h2>
          <p class="ip-muted">
            A directory such as Microsoft Entra ID or Okta can create, update and remove this realm's users and groups through
            SCIM. Give it the values below. It signs in as a confidential client with the client credentials grant and the
            <code>{{ scope }}</code> scope.
          </p>
          <dl class="ip-dl">
            @for (item of endpoints(); track item.label) {
              <dt>{{ item.label }}</dt>
              <dd class="ip-row" style="gap: var(--ip-space-1)">
                <code style="word-break: break-all">{{ item.value }}</code>
                <button type="button" class="ip-btn ip-btn-sm" (click)="copy(item.value)">{{ copied() === item.value ? 'Copied' : 'Copy' }}</button>
              </dd>
            }
          </dl>
          <p class="ip-muted">
            Users are matched on <code>userName</code>. Emails sent by the directory count as verified, and a deleted user loses
            their sessions and role assignments.
          </p>
        </section>

        <section class="ip-card ip-stack">
          <h2>Provisioning clients</h2>
          @if (clients.error(); as error) {
            <ip-alert [message]="describe(error)" />
          } @else if (clients.hasValue()) {
            @if (provisioners().length > 0) {
              <ul class="ip-stack" style="gap: var(--ip-space-1); margin: 0; padding-left: 1.2rem">
                @for (c of provisioners(); track c.id) {
                  <li><a [routerLink]="['..', 'clients', c.id]"><code>{{ c.clientId }}</code></a> {{ c.displayName }}</li>
                }
              </ul>
            } @else {
              <p class="ip-muted">No client can call the SCIM API yet.</p>
            }
          }

          @if (created(); as result) {
            <ip-secret-notice [result]="result" (dismiss)="created.set(null)" />
          }
          <form class="ip-row" style="align-items: flex-end" [formGroup]="form" (ngSubmit)="create()">
            <label class="ip-field" style="flex: 1; max-width: 24rem">
              <span>New client ID</span><input formControlName="clientId" autocomplete="off" />
            </label>
            <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || creating.busy()">Create SCIM client</button>
          </form>
          <ip-alert [message]="creating.error()" />
          <small class="ip-muted">
            Or allow an existing confidential client: add the client credentials grant and the <code>{{ scope }}</code> scope to it.
          </small>
        </section>
      </div>
    }
  `,
})
export class ProvisioningPage {
  private readonly api = inject(ManagementApi);
  protected readonly store = inject(RealmStore);
  protected readonly scope = SCIM_SCOPE;
  protected readonly creating = new Action();
  protected readonly copied = signal<string | null>(null);
  protected readonly created = signal<ClientWithSecret | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    clientId: ['scim-provisioner', [Validators.required, Validators.maxLength(200)]],
  });

  protected readonly clients = rxResource({
    params: () => this.store.ref(),
    stream: ({ params }) => this.api.listClients(params, { pageSize: 100 }),
  });
  protected readonly provisioners = computed(() => (this.clients.hasValue() ? this.clients.value().items.filter(canProvision) : []));

  protected readonly endpoints = computed(() => {
    const realm = this.store.realm.value();
    if (!realm) {
      return [];
    }
    return [
      { label: 'SCIM base URL (tenant URL)', value: scimBaseUrl(realm.issuer) },
      { label: 'Token endpoint', value: `${realm.issuer}/protocol/openid-connect/token` },
      { label: 'Scope', value: SCIM_SCOPE },
    ];
  });

  protected create(): void {
    this.creating.run(this.api.registerClient(this.store.requireRef(), scimClient(this.form.controls.clientId.value)), (result) => {
      this.created.set(result);
      this.clients.reload();
    });
  }

  protected async copy(value: string): Promise<void> {
    await navigator.clipboard.writeText(value);
    this.copied.set(value);
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
