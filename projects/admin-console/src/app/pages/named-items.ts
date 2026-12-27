import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { inject } from '@angular/core';
import { Alert } from '@ip/design-system';

export interface NamedItem {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
}

/** List + create + delete for simple named realm objects (roles, groups). */
@Component({
  selector: 'ip-named-items',
  imports: [ReactiveFormsModule, DatePipe, Alert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <form class="ip-card ip-row" [formGroup]="form" (ngSubmit)="submit()">
        <input class="ip-input" style="max-width: 240px" formControlName="name" [placeholder]="noun() + ' name'" [attr.aria-label]="noun() + ' name'" />
        <input class="ip-input" style="max-width: 360px" formControlName="description" placeholder="Description (optional)" aria-label="Description" />
        <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || busy()">Add {{ noun().toLowerCase() }}</button>
      </form>
      <ip-alert [message]="error()" />
      <div class="ip-card">
        <div class="ip-table-wrap">
          <table class="ip-table">
            <thead><tr><th>Name</th><th>Description</th><th>Created</th><th><span class="ip-visually-hidden">Actions</span></th></tr></thead>
            <tbody>
              @for (item of items(); track item.id) {
                <tr>
                  <td><code>{{ item.name }}</code></td>
                  <td>{{ item.description ?? '' }}</td>
                  <td>{{ item.createdAt | date: 'medium' }}</td>
                  <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="busy()" (click)="remove.emit(item)">Delete</button></td>
                </tr>
              } @empty {
                <tr><td colspan="4" class="ip-muted">None yet.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class NamedItems {
  readonly noun = input.required<string>();
  readonly items = input.required<NamedItem[]>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly create = output<{ name: string; description: string | null }>();
  readonly remove = output<NamedItem>();

  protected readonly form = inject(NonNullableFormBuilder).group({ name: ['', Validators.required], description: [''] });

  protected submit(): void {
    const v = this.form.getRawValue();
    this.create.emit({ name: v.name.trim(), description: v.description.trim() || null });
    this.form.reset();
  }
}
