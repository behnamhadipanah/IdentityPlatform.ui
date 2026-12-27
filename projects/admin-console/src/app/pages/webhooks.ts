import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { of } from 'rxjs';
import { CreateWebhook, CreatedWebhook, ManagementApi, WEBHOOK_EVENT_TYPES } from '@ip/api-client';
import { Alert, StatusBadge } from '@ip/design-system';
import { TranslatePipe, WhenPipe, errorMessage, t } from '@ip/shared';
import { Action } from '../core/action';
import { RealmStore } from './realm-store';

/** Realm webhooks: signed user events posted to applications, with their delivery history. */
@Component({
  selector: 'ip-webhooks',
  imports: [ReactiveFormsModule, Alert, StatusBadge, TranslatePipe, WhenPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <div class="ip-row">
        <p class="ip-muted">
          {{ 'User events are signed with HMAC-SHA256 and posted in the background, with retries for up to a day.' | t }}
        </p>
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-primary" (click)="creating.set(!creating())">{{ 'New webhook' | t }}</button>
      </div>

      @if (created(); as result) {
        <div class="ip-alert success ip-stack" style="gap: var(--ip-space-2)" role="status">
          <strong>{{ 'Webhook {name} is ready.' | t: { name: result.webhook.name } }}</strong>
          <span>{{ 'Copy the signing secret now. It will not be shown again.' | t }}</span>
          <div class="ip-row">
            <code style="user-select: all; word-break: break-all">{{ result.secret }}</code>
            <button type="button" class="ip-btn ip-btn-sm" (click)="copy(result.secret)">{{ (copied() ? 'Copied' : 'Copy') | t }}</button>
          </div>
          <div><button type="button" class="ip-btn ip-btn-sm" (click)="created.set(null)">{{ 'Done' | t }}</button></div>
        </div>
      }

      @if (creating()) {
        <form class="ip-card ip-stack" [formGroup]="form" (ngSubmit)="create()">
          <h2>{{ 'New webhook' | t }}</h2>
          <label class="ip-field"><span>{{ 'Name' | t }}</span><input formControlName="name" /></label>
          <label class="ip-field">
            <span>{{ 'URL' | t }}</span><input formControlName="url" type="url" autocomplete="off" />
            <small>{{ 'HTTPS only (HTTP is accepted for localhost). Redirects are not followed.' | t }}</small>
          </label>
          <fieldset class="ip-stack" style="gap: var(--ip-space-1); border: 0; padding: 0; margin: 0">
            <legend class="ip-muted">{{ 'Events' | t }}</legend>
            @for (type of eventTypes; track type) {
              <label class="ip-check">
                <input type="checkbox" [checked]="selected().has(type)" (change)="toggle(type)" /> <code>{{ type }}</code>
              </label>
            }
          </fieldset>
          <label class="ip-field">
            <span>{{ 'Signature header' | t }}</span><input formControlName="signatureHeader" placeholder="X-IdentityPlatform-Signature" />
          </label>
          <label class="ip-field">
            <span>{{ 'Secret' | t }}</span><input formControlName="secret" autocomplete="off" />
            <small>{{ 'Base64, at least 32 bytes. Leave empty to have one generated.' | t }}</small>
          </label>
          <ip-alert [message]="save.error()" />
          <div class="ip-row">
            <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || !selected().size || save.busy()">{{ 'Create' | t }}</button>
            <button type="button" class="ip-btn" (click)="creating.set(false)">{{ 'Cancel' | t }}</button>
          </div>
        </form>
      }

      <ip-alert [message]="action.error()" />
      <div class="ip-card">
        @if (webhooks.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (webhooks.hasValue()) {
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>{{ 'Name' | t }}</th><th>{{ 'URL' | t }}</th><th>{{ 'Events' | t }}</th><th>{{ 'Status' | t }}</th><th>{{ 'Created' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
              <tbody>
                @for (hook of webhooks.value(); track hook.id) {
                  <tr>
                    <td>{{ hook.name }}</td>
                    <td><code style="word-break: break-all">{{ hook.url }}</code></td>
                    <td>{{ hook.eventTypes.join(', ') }}</td>
                    <td><ip-status-badge [status]="hook.enabled ? 'Enabled' : 'Disabled'" /></td>
                    <td>{{ hook.createdAt | when: 'medium' }}</td>
                    <td class="ip-actions">
                      <button type="button" class="ip-btn ip-btn-sm" (click)="showDeliveries(hook.id)">{{ 'Deliveries' | t }}</button>
                      <button type="button" class="ip-btn ip-btn-sm" [disabled]="action.busy()" (click)="setEnabled(hook.id, !hook.enabled)">
                        {{ (hook.enabled ? 'Disable' : 'Enable') | t }}
                      </button>
                      <button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="remove(hook.id)">{{ 'Delete' | t }}</button>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="ip-muted">{{ 'No webhooks.' | t }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      @if (deliveriesFor()) {
        <section class="ip-card ip-stack">
          <div class="ip-row">
            <h2>{{ 'Recent deliveries' | t }}</h2>
            <span class="ip-spacer"></span>
            <button type="button" class="ip-btn ip-btn-sm" (click)="deliveries.reload()">{{ 'Refresh' | t }}</button>
            <button type="button" class="ip-btn ip-btn-sm" (click)="deliveriesFor.set(null)">{{ 'Close' | t }}</button>
          </div>
          @if (deliveries.error(); as error) {
            <ip-alert [message]="describe(error)" />
          } @else if (deliveries.hasValue()) {
            <div class="ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>{{ 'Event' | t }}</th><th>{{ 'Queued' | t }}</th><th>{{ 'Attempts' | t }}</th><th>{{ 'Result' | t }}</th><th>{{ 'Last error' | t }}</th></tr></thead>
                <tbody>
                  @for (d of deliveries.value(); track d.id) {
                    <tr>
                      <td><code>{{ d.eventType }}</code></td>
                      <td>{{ d.createdAt | when: 'medium' }}</td>
                      <td>{{ d.attempts }}</td>
                      <td>
                        @if (d.deliveredAt) {
                          <span class="ip-badge success">{{ 'Delivered {date}' | t: { date: (d.deliveredAt | when: 'short') } }}</span>
                        } @else if (d.failedAt) {
                          <span class="ip-badge danger">{{ 'Gave up {date}' | t: { date: (d.failedAt | when: 'short') } }}</span>
                        } @else {
                          <span class="ip-badge warning">{{ 'Next try {date}' | t: { date: (d.nextAttemptAt | when: 'short') } }}</span>
                        }
                      </td>
                      <td class="ip-muted">{{ d.lastError ?? '' }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="ip-muted">{{ 'No deliveries yet.' | t }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class WebhooksPage {
  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly eventTypes = WEBHOOK_EVENT_TYPES;
  protected readonly creating = signal(false);
  protected readonly created = signal<CreatedWebhook | null>(null);
  protected readonly copied = signal(false);
  protected readonly selected = signal<ReadonlySet<string>>(new Set(WEBHOOK_EVENT_TYPES));
  protected readonly deliveriesFor = signal<string | null>(null);
  protected readonly save = new Action();
  protected readonly action = new Action();

  protected readonly form = this.fb.group({
    name: [''],
    url: ['', [Validators.required, Validators.pattern(/^https?:\/\/\S+$/)]],
    signatureHeader: [''],
    secret: [''],
  });

  protected readonly webhooks = rxResource({ params: () => this.store.ref(), stream: ({ params }) => this.api.listWebhooks(params) });

  protected readonly deliveries = rxResource({
    params: () => {
      const id = this.deliveriesFor();
      const ref = this.store.ref();
      return id && ref ? { ref, id } : undefined;
    },
    stream: ({ params }) => (params ? this.api.webhookDeliveries(params.ref, params.id) : of([])),
  });

  protected toggle(type: string): void {
    const next = new Set(this.selected());
    if (!next.delete(type)) {
      next.add(type);
    }
    this.selected.set(next);
  }

  protected create(): void {
    const v = this.form.getRawValue();
    const body: CreateWebhook = {
      name: v.name.trim() || null,
      url: v.url.trim(),
      eventTypes: [...this.selected()],
      signatureHeader: v.signatureHeader.trim() || null,
      secret: v.secret.trim() || null,
    };
    this.save.run(this.api.createWebhook(this.store.requireRef(), body), (result) => {
      this.created.set(result);
      this.copied.set(false);
      this.creating.set(false);
      this.form.reset();
      this.selected.set(new Set(WEBHOOK_EVENT_TYPES));
      this.webhooks.reload();
    });
  }

  protected setEnabled(id: string, enabled: boolean): void {
    this.action.run(this.api.setWebhookEnabled(this.store.requireRef(), id, enabled), () => this.webhooks.reload());
  }

  protected remove(id: string): void {
    if (!confirm(t('Delete this webhook? Queued deliveries are dropped.'))) {
      return;
    }
    this.action.run(this.api.deleteWebhook(this.store.requireRef(), id), () => {
      if (this.deliveriesFor() === id) {
        this.deliveriesFor.set(null);
      }
      this.webhooks.reload();
    });
  }

  protected showDeliveries(id: string): void {
    this.deliveriesFor.set(id);
  }

  protected async copy(secret: string): Promise<void> {
    await navigator.clipboard.writeText(secret);
    this.copied.set(true);
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
