import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { Action, lines } from './action';

describe('lines', () => {
  it('splits on new lines and commas and drops blanks', () => {
    expect(lines(' https://a/cb \n\n https://b/cb, https://c/cb ')).toEqual(['https://a/cb', 'https://b/cb', 'https://c/cb']);
  });
});

describe('Action', () => {
  it('reports success', () => {
    const action = new Action();
    let value = 0;
    action.run(of(5), (v) => (value = v), 'Saved.');
    expect(value).toBe(5);
    expect(action.busy()).toBe(false);
    expect(action.success()).toBe('Saved.');
    expect(action.error()).toBeNull();
  });

  it('reports the API error message', () => {
    const action = new Action();
    action.run(throwError(() => new HttpErrorResponse({ status: 409, error: { title: 'Conflict', detail: 'Slug already in use.' } })));
    expect(action.error()).toBe('Slug already in use.');
    expect(action.busy()).toBe(false);
  });
});
