import { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, Pipe, PipeTransform, effect, inject, signal, untracked } from '@angular/core';
import { formatDate } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

/**
 * The interface languages. English text is the key: templates and code hold the English sentence, and the Persian
 * catalogues (`fa.ts` in each app and in this library) translate it. `npm run i18n` fails on a missing translation.
 */
export type Language = 'en' | 'fa';
export type Messages = Readonly<Record<string, string>>;
export type MessageValues = Readonly<Record<string, string | number>>;
export type DateStyle = 'short' | 'medium' | 'mediumDate';

/** Each language's own name, so people find theirs whatever the page is in. */
export const LANGUAGES: readonly { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'fa', name: 'فارسی' },
];

const STORAGE_KEY = 'ip-language';
const APP_NAME = 'Identity Platform';

/** Language and texts change together, so a page never shows one language's direction with the other's text. */
const state = signal<{ language: Language; messages: Messages }>({ language: 'en', messages: {} });
let loadPersian: () => Promise<Messages> = () => Promise.resolve({});
let latestRequest = 0;

export function language(): Language {
  return state().language;
}

/** The first supported language in a list of BCP 47 tags such as "fa-IR" (navigator.languages, ui_locales). */
export function matchLanguage(tags: readonly string[]): Language | null {
  for (const tag of tags) {
    const primary = tag.trim().toLowerCase().split('-')[0];
    const match = LANGUAGES.find((l) => l.code === primary);
    if (match) {
      return match.code;
    }
  }
  return null;
}

/**
 * Picks the start language before the app is drawn: the one asked for (`ui_locales`), then the user's last choice,
 * then the browser's. Persian texts are only downloaded when they are needed.
 */
export async function initLanguage(persian: () => Promise<Messages>, requested?: string | null): Promise<void> {
  loadPersian = async () => {
    const [shared, app] = await Promise.all([import('./fa'), persian()]);
    return { ...shared.sharedFa, ...app };
  };
  const start = matchLanguage((requested ?? '').split(' ')) ?? matchLanguage([stored() ?? '']) ?? matchLanguage(navigator.languages ?? []) ?? 'en';
  try {
    await apply(start);
  } catch {
    await apply('en'); // The texts could not be downloaded: English is built in.
  }
}

/** Switches the interface and remembers the choice for the next visit. */
export async function setLanguage(next: Language): Promise<void> {
  await apply(next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage can be blocked; the choice then lasts until the page is closed.
  }
}

async function apply(next: Language): Promise<void> {
  const request = ++latestRequest;
  const messages = next === 'fa' ? await loadPersian() : {};
  if (request !== latestRequest) {
    return; // A later choice won while the texts were downloading.
  }
  state.set({ language: next, messages });
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'fa' ? 'rtl' : 'ltr';
}

function stored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Translates an English text and fills in its {placeholders}. Reactive: templates and computeds follow the language. */
export function t(text: string, values?: MessageValues): string {
  const { language, messages } = state();
  // Own keys only: the text can come from the server.
  const translated = Object.hasOwn(messages, text) ? messages[text] : text;
  if (!values) {
    return translated;
  }
  return translated.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = values[name];
    if (value === undefined) {
      return placeholder;
    }
    if (typeof value === 'number') {
      return formatNumber(value);
    }
    // Isolates keep a left-to-right name or URL from reordering the Persian sentence around it.
    return language === 'fa' ? `\u2068${value}\u2069` : value;
  });
}

/** Marks an English text that is translated later, where it is shown (labels in constants, route titles). */
export function msg(text: string): string {
  return text;
}

export function formatNumber(value: number): string {
  return language() === 'fa' ? new Intl.NumberFormat('fa-IR', { useGrouping: false }).format(value) : String(value);
}

const PERSIAN_DATES: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  short: { dateStyle: 'short', timeStyle: 'short' },
  medium: { dateStyle: 'medium', timeStyle: 'short' },
  mediumDate: { dateStyle: 'medium' },
};

/** Persian dates use the Solar Hijri calendar, which is what fa-IR formats in. */
export function formatDateTime(value: string | number | Date, style: DateStyle = 'medium'): string {
  return language() === 'fa'
    ? new Intl.DateTimeFormat('fa-IR', PERSIAN_DATES[style]).format(new Date(value))
    : formatDate(value, style, 'en-US');
}

/** Persian and Arabic keyboards type their own digits; codes are checked and sent with ASCII digits. */
export function asciiDigits(text: string): string {
  return text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** `{{ 'Save' | t }}`. Impure so that it follows the language; it is a lookup, so running it often is cheap. */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  transform(text: string, values?: MessageValues): string {
    return t(text, values);
  }
}

/** `{{ value | when: 'medium' }}`: a date and time in the interface language. */
@Pipe({ name: 'when', pure: false })
export class WhenPipe implements PipeTransform {
  private key = '';
  private text = '';

  transform(value: string | number | Date | null | undefined, style: DateStyle = 'medium'): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    const key = `${language()}|${style}|${value instanceof Date ? value.getTime() : value}`;
    if (key !== this.key) {
      this.text = formatDateTime(value, style);
      this.key = key;
    }
    return this.text;
  }
}

/** Asks the API for its messages in the interface language. */
export const languageInterceptor: HttpInterceptorFn = (request, next) =>
  next(request.clone({ setHeaders: { 'Accept-Language': untracked(language) } }));

/** Browser tab titles: the route's title, translated, and the product name. */
@Injectable({ providedIn: 'root' })
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly current = signal<string | undefined>(undefined);

  constructor() {
    super();
    effect(() => {
      const title = this.current();
      this.title.setTitle(title ? `${t(title)} · ${APP_NAME}` : APP_NAME);
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.current.set(this.buildTitle(snapshot));
  }
}
