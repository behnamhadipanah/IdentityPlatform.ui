import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { RUNTIME_CONFIG, isStepUpRequired } from '@ip/shared';
import { AuthService } from './auth.service';

/**
 * Adds the bearer token to management API and account API calls only, never to other hosts. A 401 starts a new
 * sign-in, except a step-up request, which the page handles so the user keeps their context.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const config = inject(RUNTIME_CONFIG);
  if (!isApiRequest(request.url, config.apiBaseUrl) && !isAccountRequest(request.url, config.issuer)) {
    return next(request);
  }
  const token = auth.accessToken();
  const authorized = token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
  return next(authorized).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && !isStepUpRequired(error)) {
        void auth.login();
      }
      return throwError(() => error);
    }),
  );
};

export function isApiRequest(url: string, apiBaseUrl: string): boolean {
  if (apiBaseUrl) {
    return url === apiBaseUrl || url.startsWith(apiBaseUrl + '/');
  }
  return url.startsWith('/api/');
}

/** The realm's account API lives under the issuer at /account. */
export function isAccountRequest(url: string, issuer: string): boolean {
  const base = issuer + '/account';
  return url === base || url.startsWith(base + '/') || url.startsWith(base + '?');
}
