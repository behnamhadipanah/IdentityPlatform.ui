import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslatePipe, asciiDigits, formatDateTime, initLanguage, language, languageInterceptor, matchLanguage, setLanguage, t } from './i18n';

const fa = { Save: 'ذخیره', 'Delete {name}?': '{name} حذف شود؟', '{count} user(s)': '{count} کاربر' };

describe('languages', () => {
  beforeEach(async () => {
    localStorage.clear();
    await initLanguage(() => Promise.resolve(fa), 'en');
  });
  afterEach(() => setLanguage('en'));

  it('matches regional tags and skips languages it does not have', () => {
    expect(matchLanguage(['fa-IR'])).toBe('fa');
    expect(matchLanguage(['de-DE', 'en-GB', 'fa'])).toBe('en');
    expect(matchLanguage(['de', ''])).toBeNull();
  });

  it('turns the page right to left in Persian and back', async () => {
    await setLanguage('fa');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('fa');
    expect(t('Save')).toBe('ذخیره');
    await setLanguage('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(t('Save')).toBe('Save');
  });

  it('brings the texts of the shared libraries along with the app\'s own', async () => {
    await setLanguage('fa');
    expect(t('Sign out')).toBe('خروج');
  });

  it('keeps names isolated and writes numbers with Persian digits', async () => {
    await setLanguage('fa');
    expect(t('Delete {name}?', { name: 'alice' })).toBe('\u2068alice\u2069 حذف شود؟');
    expect(t('{count} user(s)', { count: 12 })).toBe('۱۲ کاربر');
  });

  it('shows text without a translation as it is, also when it looks like an object member', async () => {
    await setLanguage('fa');
    expect(t('Custom')).toBe('Custom');
    expect(t('constructor')).toBe('constructor');
  });

  it('starts in the requested language, then the stored one', async () => {
    await setLanguage('fa');
    await initLanguage(() => Promise.resolve(fa), 'de en');
    expect(language()).toBe('en');
    await initLanguage(() => Promise.resolve(fa));
    expect(language()).toBe('fa');
  });

  it('falls back to English when the Persian texts cannot be loaded', async () => {
    await initLanguage(() => Promise.reject(new Error('offline')), 'fa');
    expect(language()).toBe('en');
  });

  it('writes Persian dates in the Solar Hijri calendar', async () => {
    await setLanguage('fa');
    expect(formatDateTime('2026-12-27T12:00:00Z', 'mediumDate')).toContain('۱۴۰۵');
  });

  it('reads codes typed with Persian or Arabic digits', () => {
    expect(asciiDigits('۱۲۳۴۵۶')).toBe('123456');
    expect(asciiDigits('٠٩٨')).toBe('098');
  });

  it('updates pages that are open and tells the API the language', async () => {
    @Component({ selector: 'ip-test', imports: [TranslatePipe], template: `{{ 'Save' | t }}` })
    class Host {}
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([languageInterceptor])), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toBe('Save');
    await setLanguage('fa');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toBe('ذخیره');

    TestBed.inject(HttpClient).get('/x').subscribe();
    expect(TestBed.inject(HttpTestingController).expectOne('/x').request.headers.get('Accept-Language')).toBe('fa');
  });
});
