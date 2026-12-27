import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ClientWithSecret } from '@ip/api-client';
import { TranslatePipe } from '@ip/shared';

/** Shows a new client secret once. It is never stored by the console and cannot be read again from the API. */
@Component({
  selector: 'ip-secret-notice',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-alert success ip-stack" style="gap: var(--ip-space-2)" role="status">
      <strong>{{ 'Client {name} is ready.' | t: { name: result().client.clientId } }}</strong>
      @if (result().clientSecret; as secret) {
        <span>{{ 'Copy the client secret now. It will not be shown again.' | t }}</span>
        <div class="ip-row">
          <code style="user-select: all; word-break: break-all">{{ secret }}</code>
          <button type="button" class="ip-btn ip-btn-sm" (click)="copy(secret)">{{ (copied() ? 'Copied' : 'Copy') | t }}</button>
        </div>
      }
      <div><button type="button" class="ip-btn ip-btn-sm" (click)="dismiss.emit()">{{ 'Done' | t }}</button></div>
    </div>
  `,
})
export class SecretNotice {
  readonly result = input.required<ClientWithSecret>();
  readonly dismiss = output<void>();
  protected readonly copied = signal(false);

  protected async copy(secret: string): Promise<void> {
    await navigator.clipboard.writeText(secret);
    this.copied.set(true);
  }
}
