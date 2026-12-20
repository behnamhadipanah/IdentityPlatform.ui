import { signal } from '@angular/core';
import { Observable } from 'rxjs';
import { errorMessage, isStepUpRequired } from './errors';

/** Tracks one user action (save, delete, ...): busy flag, error and success message for the template. */
export class Action {
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  /** The API wants a fresh sign-in before it accepts this action. */
  readonly stepUp = signal(false);

  /** Runs the request; `onError` lets the caller undo optimistic UI state (e.g. a checkbox the server refused). */
  run<T>(request: Observable<T>, onSuccess?: (value: T) => void, successMessage?: string, onError?: (error: unknown) => void): void {
    this.busy.set(true);
    this.error.set(null);
    this.success.set(null);
    this.stepUp.set(false);
    request.subscribe({
      next: (value) => {
        this.busy.set(false);
        this.success.set(successMessage ?? null);
        onSuccess?.(value);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.stepUp.set(isStepUpRequired(error));
        this.error.set(errorMessage(error));
        onError?.(error);
      },
    });
  }

  reset(): void {
    this.error.set(null);
    this.success.set(null);
    this.stepUp.set(false);
  }
}
