import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccountApi, AccountProfile } from '@ip/api-client';
import { Alert, PageHeader } from '@ip/design-system';
import { Action, TranslatePipe, errorMessage, t } from '@ip/shared';

@Component({
  selector: 'ip-profile',
  imports: [ReactiveFormsModule, Alert, PageHeader, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ip-page-header [title]="'Personal info' | t" [subtitle]="'How you appear to the applications you sign in to.' | t" />
    @if (profile.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (profile.hasValue()) {
      @let p = profile.value();
      <form class="ip-card ip-stack" [formGroup]="form" (ngSubmit)="save()">
        <label class="ip-field">
          <span>{{ 'Username' | t }}</span><input [value]="p.username" disabled />
          <small>{{ 'Ask an administrator to change your username.' | t }}</small>
        </label>
        <div class="ip-grid-2">
          <label class="ip-field"><span>{{ 'First name' | t }}</span><input formControlName="firstName" autocomplete="given-name" /></label>
          <label class="ip-field"><span>{{ 'Last name' | t }}</span><input formControlName="lastName" autocomplete="family-name" /></label>
        </div>
        <label class="ip-field">
          <span>
            {{ 'Email' | t }}
            @if (p.email) {
              <span class="ip-badge" [class.success]="p.emailVerified" [class.warning]="!p.emailVerified">{{ (p.emailVerified ? 'verified' : 'not verified') | t }}</span>
            }
          </span>
          <input formControlName="email" type="email" autocomplete="email" />
          <small>{{ 'A new address has to be verified again.' | t }}</small>
        </label>
        <ip-alert [message]="action.error()" />
        <ip-alert [message]="action.success()" kind="success" />
        <div class="ip-row">
          <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || form.pristine || action.busy()">{{ 'Save' | t }}</button>
        </div>
      </form>
    } @else {
      <p class="ip-muted">{{ 'Loading…' | t }}</p>
    }
  `,
})
export class ProfilePage {
  private readonly api = inject(AccountApi);
  protected readonly action = new Action();
  protected readonly profile = rxResource({ stream: () => this.api.profile() });
  protected readonly form = inject(FormBuilder).nonNullable.group({
    firstName: ['', Validators.maxLength(100)],
    lastName: ['', Validators.maxLength(100)],
    email: ['', [Validators.email, Validators.maxLength(254)]],
  });

  constructor() {
    effect(() => {
      if (this.profile.hasValue()) {
        this.fill(this.profile.value());
      }
    });
  }

  protected save(): void {
    const v = this.form.getRawValue();
    this.action.run(
      this.api.updateProfile({ firstName: v.firstName.trim(), lastName: v.lastName.trim(), email: v.email.trim() }),
      (updated) => this.profile.set(updated),
      t('Saved.'),
    );
  }

  private fill(p: AccountProfile): void {
    this.form.reset({ firstName: p.firstName ?? '', lastName: p.lastName ?? '', email: p.email ?? '' });
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
