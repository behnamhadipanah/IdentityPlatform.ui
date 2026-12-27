import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, forkJoin, map, of, switchMap, throwError } from 'rxjs';
import {
  AuthzPermission, AuthzPolicy, AuthzPolicyInput, AuthzResource, DecisionStrategy, EvaluationResponse, ManagementApi, POLICY_TYPES,
  PolicyDefinition, PolicyLogic, PolicyType, RealmRef,
} from '@ip/api-client';
import { Alert, Icon } from '@ip/design-system';
import { TranslatePipe, errorMessage, msg, t } from '@ip/shared';
import { Action } from '../core/action';
import { describePolicy, describeTarget, list, parseConditions, parseContext, toIso } from './authz-forms';
import { RealmStore } from './realm-store';
import { allRoles, roleLabel } from './role';

type Tab = 'resources' | 'policies' | 'permissions' | 'evaluate';

/** Authorization services of one resource server (a confidential client): resources, policies, permissions, what-if. */
@Component({
  selector: 'ip-authorization',
  imports: [ReactiveFormsModule, RouterLink, Alert, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .checks { display: flex; flex-wrap: wrap; gap: var(--ip-space-2) var(--ip-space-4); }
    .granted { color: var(--ip-success); font-weight: 600; }
    .denied { color: var(--ip-danger); font-weight: 600; }
    .why { font-size: 0.85em; }
  `,
  template: `
    <a class="ip-back" routerLink=".."><ip-icon name="back" />{{ 'Client' | t }}</a>
    @if (data.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (data.hasValue()) {
      @let d = data.value();
      <div class="ip-stack">
        <header class="ip-row">
          <h1>{{ 'Authorization' | t }} · <code>{{ d.clientId }}</code></h1>
        </header>
        <p class="ip-muted" style="margin: 0">
          {{ 'Access is denied unless a permission grants it, and every permission that applies must grant. Resource servers can also register resources and ask for UMA tickets through the protection API with their own client credentials token.' | t }}
        </p>
        <nav class="ip-tabs" [attr.aria-label]="'Authorization' | t">
          @for (tab of tabs; track tab.id) {
            <button type="button" class="ip-tab" [class.active]="active() === tab.id" [attr.aria-current]="active() === tab.id ? 'true' : null" (click)="selectTab(tab.id)">{{ tab.label | t }}</button>
          }
        </nav>
        <ip-alert [message]="action.error()" />
        <ip-alert kind="success" [message]="action.success()" />

        @switch (active()) {
          @case ('resources') {
            <form class="ip-card ip-form" [formGroup]="resourceForm" (ngSubmit)="createResource()">
              <h2>{{ 'New resource' | t }}</h2>
              <label class="ip-field"><span>{{ 'Name' | t }}</span><input formControlName="name" /></label>
              <label class="ip-field"><span>{{ 'Scopes' | t }}</span><input formControlName="scopes" placeholder="read, write" /><small>{{ 'Comma separated. Leave empty to protect the resource as a whole.' | t }}</small></label>
              <label class="ip-field"><span>{{ 'Type' | t }}</span><input formControlName="type" placeholder="urn:my-api:documents" /><small>{{ 'Optional. Permissions can target every resource of a type.' | t }}</small></label>
              <label class="ip-field"><span>{{ 'URIs' | t }}</span><textarea formControlName="uris"></textarea><small>{{ 'Optional, one per line.' | t }}</small></label>
              <label class="ip-check"><input type="checkbox" formControlName="ownerManagedAccess" /> {{ 'Owners may share it (UMA)' | t }}</label>
              <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="resourceForm.invalid || action.busy()">{{ 'Add resource' | t }}</button></div>
            </form>
            <div class="ip-card ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>{{ 'Name' | t }}</th><th>{{ 'Type' | t }}</th><th>{{ 'Scopes' | t }}</th><th>{{ 'Owner' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
                <tbody>
                  @for (r of d.resources; track r.id) {
                    <tr>
                      <td><code>{{ r.name }}</code></td>
                      <td>{{ r.type ?? '' }}</td>
                      <td>{{ r.scopes.join(', ') || '—' }}</td>
                      <td>
                        @if (r.ownerId) { <a [routerLink]="['../../../users', r.ownerId]">{{ 'user' | t }}</a> } @else { <span class="ip-muted">{{ 'resource server' | t }}</span> }
                        @if (r.ownerManagedAccess) { <span class="ip-badge">{{ 'shareable' | t }}</span> }
                      </td>
                      <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="deleteResource(r)">{{ 'Delete' | t }}</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="ip-muted">{{ 'No resources yet.' | t }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @case ('policies') {
            <form class="ip-card ip-form" [formGroup]="policyForm" (ngSubmit)="createPolicy()">
              <h2>{{ 'New policy' | t }}</h2>
              <div class="ip-row">
                <label class="ip-field" style="flex: 1"><span>{{ 'Name' | t }}</span><input formControlName="name" /></label>
                <label class="ip-field"><span>{{ 'Type' | t }}</span>
                  <select formControlName="type">
                    @for (type of policyTypes; track type) { <option [value]="type">{{ type | t }}</option> }
                  </select>
                </label>
                <label class="ip-field"><span>{{ 'Logic' | t }}</span>
                  <select formControlName="logic"><option value="positive">{{ 'positive' | t }}</option><option value="negative">{{ 'negative (invert)' | t }}</option></select>
                </label>
              </div>
              @switch (policyForm.controls.type.value) {
                @case ('role') {
                  <label class="ip-field"><span>{{ 'Roles' | t }}</span><input formControlName="roles" list="ip-role-labels" placeholder="editor, billing/admin" />
                    <small>{{ 'Comma separated. Client roles as clientId/role.' | t }}</small></label>
                  <datalist id="ip-role-labels">@for (label of d.roleLabels; track label) { <option [value]="label"></option> }</datalist>
                  <label class="ip-check"><input type="checkbox" formControlName="requireAllRoles" /> {{ 'Require all of them' | t }}</label>
                }
                @case ('user') {
                  <label class="ip-field"><span>{{ 'Usernames' | t }}</span><input formControlName="users" placeholder="alice, bob" /><small>{{ 'Comma separated; checked when you save.' | t }}</small></label>
                }
                @case ('group') {
                  <fieldset class="checks" style="border: 0; padding: 0">
                    @for (g of d.groups; track g.id) {
                      <label class="ip-check"><input type="checkbox" [checked]="picked().has(g.id)" (change)="toggle(g.id)" /> {{ g.name }}</label>
                    } @empty { <span class="ip-muted">{{ 'This realm has no groups.' | t }}</span> }
                  </fieldset>
                }
                @case ('client') {
                  <label class="ip-field"><span>{{ 'Clients' | t }}</span><input formControlName="clients" placeholder="web-app" /><small>{{ 'Client ids of the requesting applications, comma separated.' | t }}</small></label>
                }
                @case ('time') {
                  <div class="ip-row">
                    <label class="ip-field"><span>{{ 'Not before' | t }}</span><input type="datetime-local" formControlName="notBefore" /></label>
                    <label class="ip-field"><span>{{ 'Not on or after' | t }}</span><input type="datetime-local" formControlName="notOnOrAfter" /></label>
                    <label class="ip-field"><span>{{ 'From hour (UTC)' | t }}</span><input type="number" min="0" max="23" formControlName="hourFrom" /></label>
                    <label class="ip-field"><span>{{ 'To hour (UTC)' | t }}</span><input type="number" min="0" max="23" formControlName="hourTo" /></label>
                  </div>
                }
                @case ('attribute') {
                  <label class="ip-field"><span>{{ 'Conditions' | t }}</span>
                    <textarea formControlName="conditions" placeholder="subject.department equals finance&#10;resource.classification in public, internal&#10;context.network exists"></textarea>
                    <small>{{ 'One per line: source.key operator values. Sources: subject (user attributes, username, email), resource (attributes, name, type, owner), context. Operators: equals, not_equals, in, not_in, exists, not_exists.' | t }}</small>
                  </label>
                }
                @case ('aggregate') {
                  <fieldset class="checks" style="border: 0; padding: 0">
                    @for (p of d.policies; track p.id) {
                      <label class="ip-check"><input type="checkbox" [checked]="picked().has(p.id)" (change)="toggle(p.id)" /> {{ p.name }}</label>
                    } @empty { <span class="ip-muted">{{ 'Create other policies first.' | t }}</span> }
                  </fieldset>
                  <label class="ip-field"><span>{{ 'Decision' | t }}</span>
                    <select formControlName="strategy">
                      <option value="unanimous">{{ 'unanimous (all grant)' | t }}</option><option value="affirmative">{{ 'affirmative (any grants)' | t }}</option><option value="consensus">{{ 'consensus (majority)' | t }}</option>
                    </select>
                  </label>
                }
              }
              <label class="ip-field"><span>{{ 'Description' | t }}</span><input formControlName="description" /></label>
              <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="policyForm.invalid || action.busy()">{{ 'Add policy' | t }}</button></div>
            </form>
            <div class="ip-card ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>{{ 'Name' | t }}</th><th>{{ 'Type' | t }}</th><th>{{ 'Checks' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
                <tbody>
                  @for (p of d.policies; track p.id) {
                    <tr>
                      <td>{{ p.name }}</td>
                      <td><span class="ip-badge">{{ p.type | t }}</span></td>
                      <td>{{ summary(p) }}</td>
                      <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="deletePolicy(p)">{{ 'Delete' | t }}</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="ip-muted">{{ 'No policies yet.' | t }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @case ('permissions') {
            <form class="ip-card ip-form" [formGroup]="permissionForm" (ngSubmit)="createPermission()">
              <h2>{{ 'New permission' | t }}</h2>
              <label class="ip-field"><span>{{ 'Name' | t }}</span><input formControlName="name" /></label>
              <fieldset class="ip-stack" style="border: 0; padding: 0; gap: var(--ip-space-2)">
                <legend style="font-weight: 500">{{ 'Resources' | t }}</legend>
                <div class="checks">
                  @for (r of d.resources; track r.id) {
                    <label class="ip-check"><input type="checkbox" [checked]="pickedResources().has(r.id)" (change)="toggleResource(r.id)" /> {{ r.name }}</label>
                  } @empty { <span class="ip-muted">{{ 'No resources yet.' | t }}</span> }
                </div>
              </fieldset>
              <label class="ip-field"><span>{{ '…or resource type' | t }}</span><input formControlName="resourceType" /></label>
              <label class="ip-field"><span>{{ 'Scopes' | t }}</span><input formControlName="scopes" placeholder="read" /><small>{{ 'Empty: the whole resource, all scopes. With no resources or type, applies to these scopes on any resource.' | t }}</small></label>
              <fieldset class="ip-stack" style="border: 0; padding: 0; gap: var(--ip-space-2)">
                <legend style="font-weight: 500">{{ 'Policies' | t }}</legend>
                <div class="checks">
                  @for (p of d.policies; track p.id) {
                    <label class="ip-check"><input type="checkbox" [checked]="picked().has(p.id)" (change)="toggle(p.id)" /> {{ p.name }}</label>
                  } @empty { <span class="ip-muted">{{ 'Create a policy first.' | t }}</span> }
                </div>
              </fieldset>
              <label class="ip-field"><span>{{ 'Decision' | t }}</span>
                <select formControlName="strategy">
                  <option value="unanimous">{{ 'unanimous (all policies grant)' | t }}</option><option value="affirmative">{{ 'affirmative (any policy grants)' | t }}</option><option value="consensus">{{ 'consensus (majority)' | t }}</option>
                </select>
              </label>
              <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="permissionForm.invalid || action.busy() || picked().size === 0">{{ 'Add permission' | t }}</button></div>
            </form>
            <div class="ip-card ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>{{ 'Name' | t }}</th><th>{{ 'Applies to' | t }}</th><th>{{ 'Policies' | t }}</th><th>{{ 'Decision' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
                <tbody>
                  @for (p of d.permissions; track p.id) {
                    <tr>
                      <td>{{ p.name }}</td>
                      <td>{{ target(p) }}</td>
                      <td>{{ policyNames(p) }}</td>
                      <td>{{ p.strategy | t }}</td>
                      <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="deletePermission(p)">{{ 'Delete' | t }}</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="ip-muted">{{ 'No permissions yet: everything is denied.' | t }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @case ('evaluate') {
            <form class="ip-card ip-form" [formGroup]="evaluateForm" (ngSubmit)="runEvaluation()">
              <h2>{{ 'Evaluate' | t }}</h2>
              <div class="ip-row">
                <label class="ip-field" style="flex: 1"><span>{{ 'Username' | t }}</span><input formControlName="username" /><small>{{ 'Leave empty to evaluate a client acting for itself.' | t }}</small></label>
                <label class="ip-field" style="flex: 1"><span>{{ 'Requesting client' | t }}</span><input formControlName="clientId" placeholder="web-app" /></label>
              </div>
              <div class="ip-row">
                <label class="ip-field" style="flex: 1"><span>{{ 'Resource' | t }}</span>
                  <select formControlName="resourceId">
                    <option value="">{{ 'All resources' | t }}</option>
                    @for (r of d.resources; track r.id) { <option [value]="r.id">{{ r.name }}</option> }
                  </select>
                </label>
                <label class="ip-field" style="flex: 1"><span>{{ 'Scopes' | t }}</span><input formControlName="scopes" placeholder="all" /></label>
              </div>
              <label class="ip-field"><span>{{ 'Context' | t }}</span><textarea formControlName="context" placeholder="network=vpn"></textarea><small>{{ 'key=value per line, for attribute policies on context.' | t }}</small></label>
              <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="action.busy()">{{ 'Evaluate' | t }}</button></div>
            </form>
            @if (evaluation(); as result) {
              <div class="ip-card ip-table-wrap">
                <p>{{ 'Overall:' | t }} <span [class]="result.granted ? 'granted' : 'denied'">{{ (result.granted ? 'granted' : 'denied') | t }}</span></p>
                <table class="ip-table">
                  <thead><tr><th>{{ 'Resource' | t }}</th><th>{{ 'Scope' | t }}</th><th>{{ 'Decision' | t }}</th><th>{{ 'Why' | t }}</th></tr></thead>
                  <tbody>
                    @for (r of result.results; track r.resourceId) {
                      @for (s of r.scopes; track s.scope) {
                        <tr>
                          <td><code>{{ r.name }}</code></td>
                          <td>{{ s.scope ?? ('(resource)' | t) }}</td>
                          <td><span [class]="s.granted ? 'granted' : 'denied'">{{ (s.granted ? 'granted' : 'denied') | t }}</span></td>
                          <td class="why">
                            {{ s.reason }}
                            @for (p of s.permissions; track p.id) {
                              <div>{{ p.name }}: {{ (p.granted ? 'granted' : 'denied') | t }} ({{ policyCodes(p.policies) }})</div>
                            }
                          </td>
                        </tr>
                      }
                    } @empty {
                      <tr><td colspan="4" class="ip-muted">{{ 'No resources.' | t }}</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }
        }
      </div>
    } @else {
      <p class="ip-muted">{{ 'Loading…' | t }}</p>
    }
  `,
})
export class AuthorizationPage {
  /** Internal client id (GUID) from the route. */
  readonly clientId = input.required<string>();

  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly action = new Action();
  protected readonly active = signal<Tab>('resources');
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'resources', label: msg('Resources') },
    { id: 'policies', label: msg('Policies') },
    { id: 'permissions', label: msg('Permissions') },
    { id: 'evaluate', label: msg('Evaluate') },
  ];
  protected readonly policyTypes = POLICY_TYPES;
  /** Groups or policies ticked in the policy or permission form. */
  protected readonly picked = signal(new Set<string>());
  protected readonly pickedResources = signal(new Set<string>());
  protected readonly evaluation = signal<EvaluationResponse | null>(null);

  protected readonly resourceForm = this.fb.group({ name: ['', Validators.required], scopes: [''], type: [''], uris: [''], ownerManagedAccess: [false] });
  protected readonly policyForm = this.fb.group({
    name: ['', Validators.required],
    type: ['role' as PolicyType],
    logic: ['positive' as PolicyLogic],
    description: [''],
    roles: [''],
    requireAllRoles: [false],
    users: [''],
    clients: [''],
    notBefore: [''],
    notOnOrAfter: [''],
    hourFrom: [null as number | null],
    hourTo: [null as number | null],
    conditions: [''],
    strategy: ['unanimous' as DecisionStrategy],
  });
  protected readonly permissionForm = this.fb.group({ name: ['', Validators.required], resourceType: [''], scopes: [''], strategy: ['unanimous' as DecisionStrategy] });
  protected readonly evaluateForm = this.fb.group({ username: [''], clientId: [''], resourceId: [''], scopes: [''], context: [''] });

  protected readonly data = rxResource({
    params: () => {
      const ref = this.store.ref();
      return ref ? { ref, id: this.clientId() } : undefined;
    },
    stream: ({ params }) =>
      this.api.getClient(params.ref, params.id).pipe(
        switchMap((client) =>
          forkJoin({
            resources: this.api.listResources(params.ref, client.clientId).pipe(map((p) => p.items)),
            policies: this.api.listPolicies(params.ref, client.clientId),
            permissions: this.api.listPermissions(params.ref, client.clientId),
            groups: this.api.listGroups(params.ref).pipe(map((p) => p.items)),
            roleLabels: allRoles(this.api, params.ref).pipe(map((roles) => roles.map(roleLabel))),
          }).pipe(map((rest) => ({ clientId: client.clientId, ...rest }))),
        ),
      ),
  });

  private readonly lookups = computed(() => {
    const d = this.data.hasValue() ? this.data.value() : null;
    return {
      policies: new Map((d?.policies ?? []).map((p) => [p.id, p.name])),
      groups: new Map((d?.groups ?? []).map((g) => [g.id, g.name])),
      resources: new Map((d?.resources ?? []).map((r) => [r.id, r])),
    };
  });

  protected selectTab(tab: Tab): void {
    this.active.set(tab);
    this.picked.set(new Set());
    this.pickedResources.set(new Set());
    this.action.reset();
  }

  protected toggle(id: string): void {
    this.picked.update((set) => toggled(set, id));
  }

  protected toggleResource(id: string): void {
    this.pickedResources.update((set) => toggled(set, id));
  }

  protected createResource(): void {
    const v = this.resourceForm.getRawValue();
    this.run(
      this.api.createResource(this.store.requireRef(), this.server(), {
        name: v.name.trim(),
        scopes: list(v.scopes),
        type: v.type.trim() || null,
        uris: list(v.uris),
        ownerManagedAccess: v.ownerManagedAccess,
      }),
      () => this.resourceForm.reset(),
      t('Resource added.'),
    );
  }

  protected deleteResource(resource: AuthzResource): void {
    if (confirm(t('Delete resource {name}? Permissions stop referring to it.', { name: resource.name }))) {
      this.run(this.api.deleteResource(this.store.requireRef(), this.server(), resource.id));
    }
  }

  protected createPolicy(): void {
    const v = this.policyForm.getRawValue();
    const ref = this.store.requireRef();
    const definition: Observable<Partial<PolicyDefinition>> = (() => {
      switch (v.type) {
        case 'role':
          return of({ roles: list(v.roles), requireAllRoles: v.requireAllRoles });
        case 'user':
          return this.resolveUsers(ref, list(v.users)).pipe(map((users) => ({ users })));
        case 'group':
          return of({ groups: [...this.picked()] });
        case 'client':
          return of({ clients: list(v.clients) });
        case 'time':
          return of({ notBefore: toIso(v.notBefore), notOnOrAfter: toIso(v.notOnOrAfter), hourFrom: v.hourFrom, hourTo: v.hourTo });
        case 'attribute': {
          const parsed = parseConditions(v.conditions);
          return parsed.error ? throwError(() => new Error(parsed.error!)) : of({ conditions: parsed.conditions });
        }
        case 'aggregate':
          return of({ policies: [...this.picked()], strategy: v.strategy });
      }
    })();
    const body = (d: Partial<PolicyDefinition>): AuthzPolicyInput => ({ name: v.name.trim(), description: v.description.trim() || null, type: v.type, logic: v.logic, definition: d });
    this.run(
      definition.pipe(switchMap((d) => this.api.createPolicy(ref, this.server(), body(d)))),
      () => {
        this.policyForm.reset();
        this.picked.set(new Set());
      },
      t('Policy added.'),
    );
  }

  protected deletePolicy(policy: AuthzPolicy): void {
    if (confirm(t('Delete policy {name}? Permissions that use it will deny until you replace it.', { name: policy.name }))) {
      this.run(this.api.deletePolicy(this.store.requireRef(), this.server(), policy.id));
    }
  }

  protected createPermission(): void {
    const v = this.permissionForm.getRawValue();
    this.run(
      this.api.createPermission(this.store.requireRef(), this.server(), {
        name: v.name.trim(),
        resources: [...this.pickedResources()],
        resourceType: v.resourceType.trim() || null,
        scopes: list(v.scopes),
        policies: [...this.picked()],
        strategy: v.strategy,
      }),
      () => {
        this.permissionForm.reset();
        this.picked.set(new Set());
        this.pickedResources.set(new Set());
      },
      t('Permission added.'),
    );
  }

  protected deletePermission(permission: AuthzPermission): void {
    if (confirm(t('Delete permission {name}?', { name: permission.name }))) {
      this.run(this.api.deletePermission(this.store.requireRef(), this.server(), permission.id));
    }
  }

  protected runEvaluation(): void {
    const v = this.evaluateForm.getRawValue();
    const ref = this.store.requireRef();
    const user: Observable<string | null> = v.username.trim() ? this.resolveUsers(ref, [v.username.trim()]).pipe(map((ids) => ids[0])) : of(null);
    this.evaluation.set(null);
    this.action.run(
      user.pipe(
        switchMap((userId) =>
          this.api.evaluate(ref, this.server(), {
            userId,
            clientId: v.clientId.trim() || (userId ? null : this.server()),
            resources: v.resourceId ? [{ resourceId: v.resourceId, scopes: list(v.scopes) }] : undefined,
            context: parseContext(v.context),
          }),
        ),
      ),
      (result) => this.evaluation.set(result),
    );
  }

  protected summary(policy: AuthzPolicy): string {
    return describePolicy(policy, this.lookups());
  }

  protected target(permission: AuthzPermission): string {
    return describeTarget(permission, this.lookups().resources);
  }

  protected policyNames(permission: AuthzPermission): string {
    return permission.policies.map((p) => this.lookups().policies.get(p) ?? t('(deleted)')).join(', ');
  }

  protected policyCodes(policies: { name: string; code: string }[]): string {
    return policies.map((p) => `${p.name} ${p.code}`).join(', ');
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }

  private server(): string {
    return this.data.value()!.clientId;
  }

  private run<T>(request: Observable<T>, after?: () => void, message?: string): void {
    this.action.run(
      request,
      () => {
        after?.();
        this.data.reload();
      },
      message,
    );
  }

  /** Usernames to user ids (exact match), failing on the first unknown name. */
  private resolveUsers(ref: RealmRef, usernames: string[]): Observable<string[]> {
    if (usernames.length === 0) {
      return of([]);
    }
    return forkJoin(
      usernames.map((name) =>
        this.api.listUsers(ref, { search: name, pageSize: 20 }).pipe(
          map((page) => {
            const user = page.items.find((u) => u.username === name.toLowerCase());
            if (!user) {
              throw new Error(t('No user named {name}.', { name }));
            }
            return user.id;
          }),
        ),
      ),
    );
  }
}

function toggled(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) {
    next.add(id);
  }
  return next;
}
