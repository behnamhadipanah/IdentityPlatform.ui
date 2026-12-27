import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Engraving } from './engraving';

@Component({
  selector: 'ip-root',
  imports: [RouterOutlet, Engraving],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="form"><router-outlet /></main>
    <div class="art"><ip-engraving /></div>
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      grid-template-columns: minmax(480px, 5fr) 6fr;
      min-height: 100vh;
      min-height: 100dvh;
      background: var(--ip-surface);
    }
    .form { position: relative; display: grid; place-items: center; padding: var(--ip-space-6) max(var(--ip-space-5), env(safe-area-inset-left)); }
    .art { position: relative; overflow: hidden; background: var(--ip-bg); border-inline-start: 1px solid var(--ip-border); }
    ip-engraving { position: absolute; top: 50%; left: 50%; width: max(118vh, 100%); aspect-ratio: 1; transform: translate(-50%, -50%); }

    /* Narrow screens keep the engraving as a watermark at the foot of the page. */
    @media (max-width: 900px) {
      :host { grid-template-columns: minmax(0, 1fr); }
      .form { position: relative; z-index: 1; place-items: start center; padding: max(56px, 9vh) var(--ip-space-5) var(--ip-space-6); }
      .art { position: absolute; inset: 0; background: none; border: 0; opacity: .16; }
      ip-engraving { top: auto; bottom: -300px; width: 560px; transform: translateX(-50%); }
    }
  `,
})
export class App {}
