import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('login App', () => {
  it('explains where sign-in happens today', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe('Sign in');
  });
});
