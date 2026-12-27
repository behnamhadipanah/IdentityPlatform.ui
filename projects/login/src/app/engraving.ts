import { ChangeDetectionStrategy, Component } from '@angular/core';

const SIZE = 1000;

/** One closed line whose radius swings `lobes` times around the circle. */
export function rosetteLine(radius: number, swing: number, lobes: number, phase: number, points = lobes * 24): string {
  const step = (2 * Math.PI) / points;
  let path = '';
  for (let i = 0; i < points; i++) {
    const angle = i * step;
    const r = radius + swing * Math.sin(lobes * angle + phase);
    path += `${i ? 'L' : 'M'}${(SIZE / 2 + r * Math.cos(angle)).toFixed(1)} ${(SIZE / 2 + r * Math.sin(angle)).toFixed(1)}`;
  }
  return path + 'Z';
}

/** A ring of `count` lines, each shifted a little, which interlace into the woven look of banknotes and passports. */
function ring(radius: number, swing: number, lobes: number, count: number): string {
  return Array.from({ length: count }, (_, i) => rosetteLine(radius, swing, lobes, (2 * Math.PI * i) / count)).join('');
}

/** Guilloche rosette in two inks, the engraving that protects identity documents. Decorative. */
@Component({
  selector: 'ip-engraving',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 1000 1000" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ip-inks" gradientUnits="userSpaceOnUse" x1="100" y1="100" x2="900" y2="900">
          <stop offset="0.15" class="first" />
          <stop offset="0.85" class="second" />
        </linearGradient>
      </defs>
      @for (path of rings; track $index) {
        <path [attr.d]="path" />
      }
    </svg>
  `,
  styles: `
    :host { display: block; pointer-events: none; }
    svg { display: block; width: 100%; height: 100%; }
    path { fill: none; stroke: url(#ip-inks); stroke-width: 1.1; }
    .first { stop-color: var(--ip-primary); }
    .second { stop-color: var(--ip-ink-second); }
  `,
})
export class Engraving {
  protected readonly rings = [ring(425, 55, 24, 8), ring(300, 78, 12, 12), ring(150, 82, 8, 10)];
}
