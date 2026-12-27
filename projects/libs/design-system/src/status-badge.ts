import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ip/shared';

// Status words from the API and the pages.
// i18n: 'Active', 'Enabled', 'Success', 'Suspended', 'Passive', 'Disabled', 'Retired', 'Failure', 'Denied', 'Ended'
const TONES: Record<string, string> = {
  active: 'success',
  enabled: 'success',
  success: 'success',
  suspended: 'warning',
  passive: 'warning',
  disabled: 'danger',
  retired: 'danger',
  failure: 'danger',
  denied: 'danger',
};

/** Colours a status word (Active, Suspended, Disabled, ...) consistently across pages. */
@Component({
  selector: 'ip-status-badge',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="ip-badge ip-status" [class]="tone()">{{ status() | t }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<string>();
  protected readonly tone = computed(() => TONES[this.status().toLowerCase()] ?? '');
}
