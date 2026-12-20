import { HttpErrorResponse } from '@angular/common/http';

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
  if (error instanceof HttpErrorResponse) {
    const problem = error.error as ProblemDetails | null;
    if (problem && typeof problem === 'object' && (problem.title || problem.detail)) {
      return problem.detail ?? problem.title ?? 'Request failed.';
    }
    switch (error.status) {
      case 0:
        return 'The server could not be reached.';
      case 401:
        return 'Your session has ended. Sign in again.';
      case 403:
        return 'You do not have permission to do this.';
      case 404:
        return 'Not found.';
      default:
        return `Request failed (${error.status}).`;
    }
  }
  return error instanceof Error ? error.message : 'Something went wrong.';
}
