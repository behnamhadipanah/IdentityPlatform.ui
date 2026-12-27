import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { AuthService } from '@ip/auth-client';
import { Action, TranslatePipe } from '@ip/shared';
import { Alert } from '@ip/design-system';

/** Shows an action's error; when the API asks for a fresh sign-in, offers it right there. */
@Component({
  selector: 'ip-action-error',
  imports: [Alert, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.ip-empty]': '!action().error()' },
  template: `
    @if (action().stepUp()) {
      <div class="ip-alert warning ip-row" role="alert">
        <span>{{ action().error() }}</span>
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-sm" (click)="auth.reauthenticate()">{{ 'Sign in again' | t }}</button>
      </div>
    } @else {
      <ip-alert [message]="action().error()" />
    }
  `,
})
export class ActionError {
  readonly action = input.required<Action>();
  protected readonly auth = inject(AuthService);
}
