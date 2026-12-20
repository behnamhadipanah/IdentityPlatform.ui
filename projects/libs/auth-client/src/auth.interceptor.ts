import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { RUNTIME_CONFIG } from '@ip/shared';
import { AuthService } from './auth.service';

/** Adds the bearer token to management API calls only, never to other hosts. A 401 starts a new sign-in. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const config = inject(RUNTIME_CONFIG);
  if (!isApiRequest(request.url, config.apiBaseUrl)) {
    return next(request);
  }
  const token = auth.accessToken();
  const authorized = token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
  return next(authorized).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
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
