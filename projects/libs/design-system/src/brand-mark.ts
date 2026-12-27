import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The platform's mark: a rosette of interlaced loops, after the engraved patterns on passports. */
@Component({
  selector: 'ip-brand-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      @for (angle of angles; track angle) {
        <ellipse cx="16" cy="16" rx="14" ry="5.5" [attr.transform]="'rotate(' + angle + ' 16 16)'" />
      }
    </svg>
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    svg { width: 28px; height: 28px; fill: none; stroke: currentColor; stroke-width: 1.6; }
  `,
})
export class BrandMark {
  protected readonly angles = [0, 45, 90, 135];
}
