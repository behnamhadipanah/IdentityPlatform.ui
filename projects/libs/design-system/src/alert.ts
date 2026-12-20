import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type AlertKind = 'danger' | 'success' | 'warning';

@Component({
  selector: 'ip-alert',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) {
      <div class="ip-alert" [class]="kind()" [attr.role]="kind() === 'danger' ? 'alert' : 'status'">{{ message() }}</div>
    }
  `,
})
export class Alert {
  readonly message = input<string | null>(null);
  readonly kind = input<AlertKind>('danger');
}
