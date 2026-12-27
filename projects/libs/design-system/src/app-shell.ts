import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { BrandMark } from './brand-mark';
import { Icon } from './icon';
import { LanguageSwitch } from './language-switch';
import { TranslatePipe } from '@ip/shared';

/**
 * Console frame: navigation at the side, page content next to it. On small screens the navigation is a drawer behind a
 * menu button. Project the links in an element marked `ipNav`; everything else becomes the page.
 */
@Component({
  selector: 'ip-app-shell',
  imports: [BrandMark, Icon, LanguageSwitch, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <a class="ip-skip-link" href="#content" (click)="skip($event)">{{ 'Skip to content' | t }}</a>
    <div class="ip-shell">
      <header class="ip-topbar">
        <button #menuButton type="button" class="ip-icon-btn" [attr.aria-label]="'Open menu' | t" aria-controls="ip-sidebar" [attr.aria-expanded]="open()" (click)="show()">
          <ip-icon name="menu" />
        </button>
        <span class="ip-topbar-title">{{ brand() }}</span>
      </header>
      @if (open()) {
        <div class="ip-backdrop" (click)="close()"></div>
      }
      <aside id="ip-sidebar" class="ip-sidebar" [class.open]="open()" (click)="onSidebarClick($event)">
        <div class="ip-brand">
          <ip-brand-mark />
          <span translate="no">{{ brand() }}</span>
          <button #closeButton type="button" class="ip-icon-btn ip-sidebar-close" [attr.aria-label]="'Close menu' | t" (click)="close()"><ip-icon name="close" /></button>
        </div>
        <nav class="ip-nav" [attr.aria-label]="navLabel() ?? ('Main' | t)"><ng-content select="[ipNav]" /></nav>
        <div class="ip-account">
          <div class="ip-account-name">
            <strong [title]="user()">{{ user() }}</strong>
            @if (role()) {
              <span>{{ role() }}</span>
            }
          </div>
          <ip-language-switch buttonClass="ip-nav-link"><ip-icon name="language" /></ip-language-switch>
          <button type="button" class="ip-nav-link" (click)="signOut.emit()"><ip-icon name="sign-out" />{{ 'Sign out' | t }}</button>
        </div>
      </aside>
      <main #content id="content" class="ip-content" tabindex="-1" [attr.inert]="open() ? '' : null"><ng-content /></main>
    </div>
  `,
})
export class AppShell {
  readonly brand = input.required<string>();
  readonly navLabel = input<string | null>(null);
  readonly user = input('');
  readonly role = input<string | null>(null);
  readonly signOut = output<void>();

  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');

  protected show(): void {
    this.open.set(true);
    // The drawer only becomes focusable once the class is applied.
    requestAnimationFrame(() => this.closeButton().nativeElement.focus());
  }

  protected close(): void {
    if (!this.open()) {
      return;
    }
    this.open.set(false);
    if (this.host.nativeElement.contains(document.activeElement)) {
      this.menuButton().nativeElement.focus();
    }
  }

  /** Following a link closes the drawer. */
  protected onSidebarClick(event: Event): void {
    if ((event.target as Element).closest('a')) {
      this.close();
    }
  }

  /** Moves focus without touching the URL, which belongs to the router (a bare # link would also follow <base>). */
  protected skip(event: Event): void {
    event.preventDefault();
    this.content().nativeElement.focus();
  }
}
