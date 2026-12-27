import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClientWithSecret, ManagementApi } from '@ip/api-client';
import { Alert, CodedText } from '@ip/design-system';
import { TranslatePipe, errorMessage, msg } from '@ip/shared';
import { Action } from '../core/action';
import { canProvision, SCIM_SCOPE, scimBaseUrl, scimClient } from './provisioning-form';
import { RealmStore } from './realm-store';
import { SecretNotice } from './secret-notice';

/** SCIM 2.0 provisioning: where a directory such as Entra ID or Okta sends users and groups, and which clients may. */
@Component({
  selector: 'ip-provisioning',
  imports: [ReactiveFormsModule, RouterLink, Alert, SecretNotice, TranslatePipe, CodedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.realm.hasValue()) {
      <div class="ip-stack">
        <section class="ip-card ip-stack">
          <h2>{{ 'SCIM 2.0 provisioning' | t }}</h2>
          <p class="ip-muted">
            <ip-coded-text text="A directory such as Microsoft Entra ID or Okta can create, update and remove the users and groups of this realm through SCIM. Give it the values below. It signs in as a confidential client with the client credentials grant and the {scope} scope." [codes]="{ scope }" />
          </p>
          <dl class="ip-dl">
            @for (item of endpoints(); track item.label) {
              <dt>{{ item.label | t }}</dt>
              <dd class="ip-row" style="gap: var(--ip-space-1)">
                <code style="word-break: break-all">{{ item.value }}</code>
                <button type="button" class="ip-btn ip-btn-sm" (click)="copy(item.value)">{{ (copied() === item.value ? 'Copied' : 'Copy') | t }}</button>
              </dd>
            }
          </dl>
          <p class="ip-muted">
            <ip-coded-text text="Users are matched on {attribute}. Emails sent by the directory count as verified, and a deleted user loses their sessions and role assignments." [codes]="{ attribute: 'userName' }" />
          </p>
        </section>

        <section class="ip-card ip-stack">
          <h2>{{ 'Provisioning clients' | t }}</h2>
          @if (clients.error(); as error) {
            <ip-alert [message]="describe(error)" />
          } @else if (clients.hasValue()) {
            @if (provisioners().length > 0) {
              <ul class="ip-stack" style="gap: var(--ip-space-1); margin: 0; padding-inline-start: 1.2rem">
                @for (c of provisioners(); track c.id) {
                  <li><a [routerLink]="['..', 'clients', c.id]"><code>{{ c.clientId }}</code></a> {{ c.displayName }}</li>
                }
              </ul>
            } @else {
              <p class="ip-muted">{{ 'No client can call the SCIM API yet.' | t }}</p>
            }
          }

          @if (created(); as result) {
            <ip-secret-notice [result]="result" (dismiss)="created.set(null)" />
          }
          <form class="ip-row" style="align-items: flex-end" [formGroup]="form" (ngSubmit)="create()">
            <label class="ip-field" style="flex: 1; max-width: 24rem">
              <span>{{ 'New client ID' | t }}</span><input formControlName="clientId" autocomplete="off" />
            </label>
            <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || creating.busy()">{{ 'Create SCIM client' | t }}</button>
          </form>
          <ip-alert [message]="creating.error()" />
          <small class="ip-muted">
            <ip-coded-text text="Or allow an existing confidential client: add the client credentials grant and the {scope} scope to it." [codes]="{ scope }" />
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
      { label: msg('SCIM base URL (tenant URL)'), value: scimBaseUrl(realm.issuer) },
      { label: msg('Token endpoint'), value: `${realm.issuer}/protocol/openid-connect/token` },
      { label: msg('Scope'), value: SCIM_SCOPE },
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
