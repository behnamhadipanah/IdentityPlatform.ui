import { HttpErrorResponse } from '@angular/common/http';
import { t } from './i18n';

/** RFC 7807 problem details as returned by the Identity Platform API. */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
}

/** Turns an HTTP error into a short message for the user. Never includes tokens or stack traces. */
export function errorMessage(error: unknown): string {
  // Angular resources wrap non-Error values (such as HttpErrorResponse) and keep the original as `cause`.
  if (!(error instanceof HttpErrorResponse) && error instanceof Error && error.cause instanceof HttpErrorResponse) {
    error = error.cause;
  }
  if (isStepUpRequired(error)) {
    return t('For your security, sign in again to make this change.');
  }
  if (error instanceof HttpErrorResponse) {
    const problem = error.error as ProblemDetails | null;
    if (problem && typeof problem === 'object' && (problem.title || problem.detail)) {
      return problem.detail ?? problem.title ?? t('Request failed.');
    }
    switch (error.status) {
      case 0:
        return t('The server could not be reached.');
      case 401:
        return t('Your session has ended. Sign in again.');
      case 403:
        return t('You do not have permission to do this.');
      case 404:
        return t('Not found.');
      default:
        return t('Request failed ({status}).', { status: error.status });
    }
  }
  return error instanceof Error ? error.message : t('Something went wrong.');
}

/**
 * True when the API asks for a fresh sign-in before a sensitive change (RFC 9470
 * `insufficient_user_authentication`). The body carries the error because browsers hide WWW-Authenticate cross-origin.
 */
export function isStepUpRequired(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) && error instanceof Error && error.cause instanceof HttpErrorResponse) {
    error = error.cause;
  }
  if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
    return false;
  }
  const body = error.error as { error?: unknown } | null;
  return !!body && typeof body === 'object' && body.error === 'insufficient_user_authentication';
}
