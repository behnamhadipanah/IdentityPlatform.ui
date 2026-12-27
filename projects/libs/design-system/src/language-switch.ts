import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { LANGUAGES, Language, language, setLanguage, t } from '@ip/shared';

/** Offers the other language, under its own name. */
@Component({
  selector: 'ip-language-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" [class]="buttonClass()" [attr.lang]="other().code" [disabled]="busy()" (click)="change()">
      <ng-content />{{ other().name }}
    </button>
    @if (failed()) {
      <small role="alert">{{ failed() }}</small>
    }
  `,
  styles: `small { display: block; padding: var(--ip-space-1) var(--ip-space-2); }`,
})
export class LanguageSwitch {
  readonly buttonClass = input('ip-btn ip-btn-sm');
  readonly changed = output<Language>();
  protected readonly other = computed(() => LANGUAGES.find((l) => l.code !== language())!);
  protected readonly busy = signal(false);
  protected readonly failed = signal<string | null>(null);

  protected async change(): Promise<void> {
    const next = this.other().code;
    this.busy.set(true);
    this.failed.set(null);
    try {
      await setLanguage(next);
      this.changed.emit(next);
    } catch {
      this.failed.set(t('The language could not be loaded. Try again.'));
    } finally {
      this.busy.set(false);
    }
  }
}
