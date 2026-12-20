import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Placeholder for the themeable hosted sign-in app. Today the API renders the sign-in, registration,
 * password reset, two-step and passkey pages itself; this app takes them over once the API exposes
 * a login-flow endpoint it can drive (see README).
 */
@Component({
  selector: 'ip-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="ip-center-page">
      <section class="ip-card ip-stack" style="width: min(400px, 100%)">
        <h1>Sign in</h1>
        <p class="ip-muted">
          Sign-in pages are currently served by the Identity Platform API at
          <code>/tenants/&#123;tenant&#125;/realms/&#123;realm&#125;/protocol/openid-connect/auth</code>.
          Open the application you want to use and it will send you there.
        </p>
      </section>
    </main>
  `,
})
export class App {}
