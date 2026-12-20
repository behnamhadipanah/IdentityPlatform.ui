import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ClientWithSecret } from '@ip/api-client';

/** Shows a new client secret once. It is never stored by the console and cannot be read again from the API. */
@Component({
  selector: 'ip-secret-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-alert success ip-stack" style="gap: var(--ip-space-2)" role="status">
      <strong>Client {{ result().client.clientId }} is ready.</strong>
      @if (result().clientSecret; as secret) {
        <span>Copy the client secret now. It will not be shown again.</span>
        <div class="ip-row">
          <code style="user-select: all; word-break: break-all">{{ secret }}</code>
          <button type="button" class="ip-btn ip-btn-sm" (click)="copy(secret)">{{ copied() ? 'Copied' : 'Copy' }}</button>
        </div>
      }
      <div><button type="button" class="ip-btn ip-btn-sm" (click)="dismiss.emit()">Done</button></div>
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
