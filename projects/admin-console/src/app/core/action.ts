import { signal } from '@angular/core';
import { Observable } from 'rxjs';
import { errorMessage } from '@ip/shared';

/** Tracks one user action (save, delete, ...): busy flag, error and success message for the template. */
export class Action {
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  run<T>(request: Observable<T>, onSuccess?: (value: T) => void, successMessage?: string): void {
    this.busy.set(true);
    this.error.set(null);
    this.success.set(null);
    request.subscribe({
      next: (value) => {
        this.busy.set(false);
        this.success.set(successMessage ?? null);
        onSuccess?.(value);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(errorMessage(error));
      },
    });
  }
}

/** One value per non-empty line, trimmed. Used for URI and scope lists. */
export function lines(text: string): string[] {
  return text
    .split(/\r?\n|,/)
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}
