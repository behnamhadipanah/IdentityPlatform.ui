import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ManagementApi } from '@ip/api-client';
import { Alert, Paginator, StatusBadge } from '@ip/design-system';
import { TranslatePipe, errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { RealmStore } from './realm-store';

const PAGE_SIZE = 20;

@Component({
  selector: 'ip-users',
  imports: [ReactiveFormsModule, RouterLink, Alert, Paginator, StatusBadge, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <div class="ip-row">
        <input class="ip-input" type="search" [placeholder]="'Search username, email or name…' | t" [attr.aria-label]="'Search users' | t" style="max-width: 320px" [value]="search()" (input)="onSearch($event)" />
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-primary" (click)="creating.set(!creating())">{{ 'Add user' | t }}</button>
      </div>

      @if (creating()) {
        <form class="ip-card ip-form" [formGroup]="form" (ngSubmit)="create()">
          <h2>{{ 'Add user' | t }}</h2>
          <label class="ip-field"><span>{{ 'Username' | t }}</span><input formControlName="username" autocomplete="off" /></label>
          <label class="ip-field"><span>{{ 'Email' | t }}</span><input type="email" formControlName="email" autocomplete="off" /></label>
          <label class="ip-check"><input type="checkbox" formControlName="emailVerified" /> {{ 'Email is verified' | t }}</label>
          <div class="ip-grid-2">
            <label class="ip-field"><span>{{ 'First name' | t }}</span><input formControlName="firstName" /></label>
            <label class="ip-field"><span>{{ 'Last name' | t }}</span><input formControlName="lastName" /></label>
          </div>
          <label class="ip-field"><span>{{ 'Initial password' | t }}</span><input type="password" formControlName="password" autocomplete="new-password" /><small>{{ 'Optional. Leave empty to set it later.' | t }}</small></label>
          <ip-alert [message]="save.error()" />
          <div class="ip-row">
            <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || save.busy()">{{ 'Create user' | t }}</button>
            <button type="button" class="ip-btn" (click)="creating.set(false)">{{ 'Cancel' | t }}</button>
          </div>
        </form>
      }

      <div class="ip-card">
        @if (users.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (users.hasValue()) {
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>{{ 'Username' | t }}</th><th>{{ 'Email' | t }}</th><th>{{ 'Name' | t }}</th><th>{{ 'Status' | t }}</th></tr></thead>
              <tbody>
                @for (user of users.value().items; track user.id) {
                  <tr>
                    <td><a [routerLink]="[user.id]">{{ user.username }}</a></td>
                    <td>{{ user.email ?? '—' }} @if (user.email && !user.emailVerified) { <span class="ip-badge warning">{{ 'unverified' | t }}</span> }</td>
                    <td>{{ [user.firstName, user.lastName].join(' ').trim() || '—' }}</td>
                    <td><ip-status-badge [status]="user.enabled ? 'Enabled' : 'Disabled'" /></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="ip-muted">{{ 'No users found.' | t }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <ip-paginator [page]="page()" [pageSize]="pageSize" [totalCount]="users.value().totalCount" (pageChange)="page.set($event)" />
        } @else {
          <p class="ip-muted">{{ 'Loading…' | t }}</p>
        }
      </div>
    </div>
  `,
})
export class UsersPage {
  private readonly api = inject(ManagementApi);
  private readonly router = inject(Router);
  private readonly store = inject(RealmStore);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly page = signal(1);
  protected readonly search = signal('');
  protected readonly creating = signal(false);
  protected readonly save = new Action();
  protected readonly form = inject(NonNullableFormBuilder).group({
    username: ['', Validators.required],
    email: ['', Validators.email],
    emailVerified: [false],
    firstName: [''],
    lastName: [''],
    password: [''],
  });

  protected readonly users = rxResource({
    params: () => {
      const ref = this.store.ref();
      return ref ? { ref, page: this.page(), search: this.search() } : undefined;
    },
    stream: ({ params }) => this.api.listUsers(params.ref, { page: params.page, pageSize: PAGE_SIZE, search: params.search }),
  });

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  protected create(): void {
    const v = this.form.getRawValue();
    this.save.run(
      this.api.createUser(this.store.requireRef(), {
        username: v.username.trim(),
        email: v.email.trim() || null,
        emailVerified: v.emailVerified,
        firstName: v.firstName.trim() || null,
        lastName: v.lastName.trim() || null,
        password: v.password || null,
      }),
      (user) => {
        this.form.reset();
        void this.router.navigate(['/tenants', this.store.requireRef().tenantId, 'realms', this.store.requireRef().realmId, 'users', user.id]);
      },
    );
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
