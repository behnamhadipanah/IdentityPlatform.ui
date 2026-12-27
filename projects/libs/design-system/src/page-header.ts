import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Page title with optional subtitle; projected content becomes the action area on the right. */
@Component({
  selector: 'ip-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ip-page-header">
      <div>
        <h1>{{ title() }}</h1>
        @if (subtitle()) {
          <p class="ip-muted">{{ subtitle() }}</p>
        }
      </div>
      <span class="ip-spacer"></span>
      <ng-content />
    </header>
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
}
