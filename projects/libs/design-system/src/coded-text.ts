import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { t } from '@ip/shared';

/** A translated sentence whose {placeholders} are shown as code, wherever the language puts them. */
@Component({
  selector: 'ip-coded-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (part of parts(); track $index) {@if (part.code) {<code>{{ part.text }}</code>} @else {{{ part.text }}}}`,
})
export class CodedText {
  /** The English sentence. */
  readonly text = input.required<string>();
  readonly codes = input.required<Record<string, string>>();
  protected readonly parts = computed(() => {
    const codes = this.codes();
    // split() with one group alternates between text and placeholder names.
    return t(this.text())
      .split(/\{(\w+)\}/)
      .map((text, index) => (index % 2 ? { code: true, text: codes[text] ?? '' } : { code: false, text }));
  });
}
