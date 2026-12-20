import { HttpErrorResponse } from '@angular/common/http';
import { errorMessage, isStepUpRequired } from './errors';

describe('errorMessage', () => {
  it('prefers the problem details detail, then title', () => {
    expect(errorMessage(new HttpErrorResponse({ status: 400, error: { title: 'Bad', detail: 'Slug is taken.' } }))).toBe('Slug is taken.');
    expect(errorMessage(new HttpErrorResponse({ status: 400, error: { title: 'Validation failed' } }))).toBe('Validation failed');
  });

  it('describes common statuses without a body', () => {
    expect(errorMessage(new HttpErrorResponse({ status: 0 }))).toBe('The server could not be reached.');
    expect(errorMessage(new HttpErrorResponse({ status: 403 }))).toBe('You do not have permission to do this.');
    expect(errorMessage(new HttpErrorResponse({ status: 500 }))).toBe('Request failed (500).');
  });

  it('unwraps errors that carry an HTTP error as cause (Angular resources)', () => {
    const wrapped = new Error('wrapped', { cause: new HttpErrorResponse({ status: 404 }) });
    expect(errorMessage(wrapped)).toBe('Not found.');
  });

  it('falls back for other values', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage('x')).toBe('Something went wrong.');
  });
});

describe('isStepUpRequired', () => {
  it('recognises the RFC 9470 error in the body', () => {
    const stepUp = new HttpErrorResponse({ status: 401, error: { error: 'insufficient_user_authentication', max_age: 300 } });
    expect(isStepUpRequired(stepUp)).toBe(true);
    expect(errorMessage(stepUp)).toBe('For your security, sign in again to make this change.');
    expect(isStepUpRequired(new HttpErrorResponse({ status: 401, error: { error: 'invalid_token' } }))).toBe(false);
    expect(isStepUpRequired(new HttpErrorResponse({ status: 403, error: { error: 'insufficient_user_authentication' } }))).toBe(false);
  });
});
