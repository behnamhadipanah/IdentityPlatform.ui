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
import { errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { describePolicy, describeTarget, list, parseConditions, parseContext, toIso } from './authz-forms';
import { RealmStore } from './realm-store';
import { allRoles, roleLabel } from './role';

type Tab = 'resources' | 'policies' | 'permissions' | 'evaluate';

/** Authorization services of one resource server (a confidential client): resources, policies, permissions, what-if. */
@Component({
  selector: 'ip-authorization',
  imports: [ReactiveFormsModule, RouterLink, Alert, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .checks { display: flex; flex-wrap: wrap; gap: var(--ip-space-2) var(--ip-space-4); }
    .granted { color: var(--ip-success); font-weight: 600; }
    .denied { color: var(--ip-danger); font-weight: 600; }
    .why { font-size: 0.85em; }
  `,
  template: `
    <a class="ip-back" routerLink=".."><ip-icon name="back" />Client</a>
    @if (data.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (data.hasValue()) {
      @let d = data.value();
      <div class="ip-stack">
        <header class="ip-row">
          <h1>Authorization · <code>{{ d.clientId }}</code></h1>
        </header>
        <p class="ip-muted" style="margin: 0">
          Access is denied unless a permission grants it, and every permission that applies must grant. Resource servers can also register
          resources and ask for UMA tickets through the protection API with their own client credentials token.
        </p>
        <nav class="ip-tabs" aria-label="Authorization">
          @for (t of tabs; track t.id) {
            <button type="button" class="ip-tab" [class.active]="tab() === t.id" [attr.aria-current]="tab() === t.id ? 'true' : null" (click)="selectTab(t.id)">{{ t.label }}</button>
          }
        </nav>
        <ip-alert [message]="action.error()" />
        <ip-alert kind="success" [message]="action.success()" />

        @switch (tab()) {
          @case ('resources') {
            <form class="ip-card ip-form" [formGroup]="resourceForm" (ngSubmit)="createResource()">
              <h2>New resource</h2>
              <label class="ip-field"><span>Name</span><input formControlName="name" /></label>
              <label class="ip-field"><span>Scopes</span><input formControlName="scopes" placeholder="read, write" /><small>Comma separated. Leave empty to protect the resource as a whole.</small></label>
              <label class="ip-field"><span>Type</span><input formControlName="type" placeholder="urn:my-api:documents" /><small>Optional. Permissions can target every resource of a type.</small></label>
              <label class="ip-field"><span>URIs</span><textarea formControlName="uris"></textarea><small>Optional, one per line.</small></label>
              <label class="ip-check"><input type="checkbox" formControlName="ownerManagedAccess" /> Owners may share it (UMA)</label>
              <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="resourceForm.invalid || action.busy()">Add resource</button></div>
            </form>
            <div class="ip-card ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>Name</th><th>Type</th><th>Scopes</th><th>Owner</th><th><span class="ip-visually-hidden">Actions</span></th></tr></thead>
                <tbody>
                  @for (r of d.resources; track r.id) {
                    <tr>
                      <td><code>{{ r.name }}</code></td>
                      <td>{{ r.type ?? '' }}</td>
                      <td>{{ r.scopes.join(', ') || '—' }}</td>
                      <td>
                        @if (r.ownerId) { <a [routerLink]="['../../../users', r.ownerId]">user</a> } @else { <span class="ip-muted">resource server</span> }
                        @if (r.ownerManagedAccess) { <span class="ip-badge">shareable</span> }
                      </td>
                      <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="deleteResource(r)">Delete</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="ip-muted">No resources yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @case ('policies') {
            <form class="ip-card ip-form" [formGroup]="policyForm" (ngSubmit)="createPolicy()">
              <h2>New policy</h2>
              <div class="ip-row">
                <label class="ip-field" style="flex: 1"><span>Name</span><input formControlName="name" /></label>
                <label class="ip-field"><span>Type</span>
                  <select formControlName="type">
                    @for (t of policyTypes; track t) { <option [value]="t">{{ t }}</option> }
                  </select>
                </label>
                <label class="ip-field"><span>Logic</span>
                  <select formControlName="logic"><option value="positive">positive</option><option value="negative">negative (invert)</option></select>
                </label>
              </div>
              @switch (policyForm.controls.type.value) {
                @case ('role') {
                  <label class="ip-field"><span>Roles</span><input formControlName="roles" list="ip-role-labels" placeholder="editor, billing/admin" />
                    <small>Comma separated. Client roles as clientId/role.</small></label>
                  <datalist id="ip-role-labels">@for (label of d.roleLabels; track label) { <option [value]="label"></option> }</datalist>
                  <label class="ip-check"><input type="checkbox" formControlName="requireAllRoles" /> Require all of them</label>
                }
                @case ('user') {
                  <label class="ip-field"><span>Usernames</span><input formControlName="users" placeholder="alice, bob" /><small>Comma separated; checked when you save.</small></label>
                }
                @case ('group') {
                  <fieldset class="checks" style="border: 0; padding: 0">
                    @for (g of d.groups; track g.id) {
                      <label class="ip-check"><input type="checkbox" [checked]="picked().has(g.id)" (change)="toggle(g.id)" /> {{ g.name }}</label>
                    } @empty { <span class="ip-muted">This realm has no groups.</span> }
                  </fieldset>
                }
                @case ('client') {
                  <label class="ip-field"><span>Clients</span><input formControlName="clients" placeholder="web-app" /><small>Client ids of the requesting applications, comma separated.</small></label>
                }
                @case ('time') {
                  <div class="ip-row">
                    <label class="ip-field"><span>Not before</span><input type="datetime-local" formControlName="notBefore" /></label>
                    <label class="ip-field"><span>Not on or after</span><input type="datetime-local" formControlName="notOnOrAfter" /></label>
                    <label class="ip-field"><span>From hour (UTC)</span><input type="number" min="0" max="23" formControlName="hourFrom" /></label>
                    <label class="ip-field"><span>To hour (UTC)</span><input type="number" min="0" max="23" formControlName="hourTo" /></label>
                  </div>
                }
                @case ('attribute') {
                  <label class="ip-field"><span>Conditions</span>
                    <textarea formControlName="conditions" placeholder="subject.department equals finance&#10;resource.classification in public, internal&#10;context.network exists"></textarea>
                    <small>One per line: source.key operator values. Sources: subject (user attributes, username, email), resource (attributes, name, type, owner), context. Operators: equals, not_equals, in, not_in, exists, not_exists.</small>
                  </label>
                }
                @case ('aggregate') {
                  <fieldset class="checks" style="border: 0; padding: 0">
                    @for (p of d.policies; track p.id) {
                      <label class="ip-check"><input type="checkbox" [checked]="picked().has(p.id)" (change)="toggle(p.id)" /> {{ p.name }}</label>
                    } @empty { <span class="ip-muted">Create other policies first.</span> }
                  </fieldset>
                  <label class="ip-field"><span>Decision</span>
                    <select formControlName="strategy">
                      <option value="unanimous">unanimous (all grant)</option><option value="affirmative">affirmative (any grants)</option><option value="consensus">consensus (majority)</option>
                    </select>
                  </label>
                }
              }
              <label class="ip-field"><span>Description</span><input formControlName="description" /></label>
              <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="policyForm.invalid || action.busy()">Add policy</button></div>
            </form>
            <div class="ip-card ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>Name</th><th>Type</th><th>Checks</th><th><span class="ip-visually-hidden">Actions</span></th></tr></thead>
                <tbody>
                  @for (p of d.policies; track p.id) {
                    <tr>
                      <td>{{ p.name }}</td>
                      <td><span class="ip-badge">{{ p.type }}</span></td>
                      <td>{{ summary(p) }}</td>
                      <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="deletePolicy(p)">Delete</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="ip-muted">No policies yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @case ('permissions') {
            <form class="ip-card ip-form" [formGroup]="permissionForm" (ngSubmit)="createPermission()">
              <h2>New permission</h2>
              <label class="ip-field"><span>Name</span><input formControlName="name" /></label>
              <fieldset class="ip-stack" style="border: 0; padding: 0; gap: var(--ip-space-2)">
                <legend style="font-weight: 500">Resources</legend>
                <div class="checks">
                  @for (r of d.resources; track r.id) {
                    <label class="ip-check"><input type="checkbox" [checked]="pickedResources().has(r.id)" (change)="toggleResource(r.id)" /> {{ r.name }}</label>
                  } @empty { <span class="ip-muted">No resources yet.</span> }
                </div>
              </fieldset>
              <label class="ip-field"><span>…or resource type</span><input formControlName="resourceType" /></label>
              <label class="ip-field"><span>Scopes</span><input formControlName="scopes" placeholder="read" /><small>Empty: the whole resource, all scopes. With no resources or type, applies to these scopes on any resource.</small></label>
              <fieldset class="ip-stack" style="border: 0; padding: 0; gap: var(--ip-space-2)">
                <legend style="font-weight: 500">Policies</legend>
                <div class="checks">
                  @for (p of d.policies; track p.id) {
                    <label class="ip-check"><input type="checkbox" [checked]="picked().has(p.id)" (change)="toggle(p.id)" /> {{ p.name }}</label>
                  } @empty { <span class="ip-muted">Create a policy first.</span> }
                </div>
              </fieldset>
              <label class="ip-field"><span>Decision</span>
                <select formControlName="strategy">
                  <option value="unanimous">unanimous (all policies grant)</option><option value="affirmative">affirmative (any policy grants)</option><option value="consensus">consensus (majority)</option>
                </select>
              </label>
              <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="permissionForm.invalid || action.busy() || picked().size === 0">Add permission</button></div>
            </form>
            <div class="ip-card ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>Name</th><th>Applies to</th><th>Policies</th><th>Decision</th><th><span class="ip-visually-hidden">Actions</span></th></tr></thead>
                <tbody>
                  @for (p of d.permissions; track p.id) {
                    <tr>
                      <td>{{ p.name }}</td>
                      <td>{{ target(p) }}</td>
                      <td>{{ policyNames(p) }}</td>
                      <td>{{ p.strategy }}</td>
                      <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="deletePermission(p)">Delete</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="ip-muted">No permissions yet: everything is denied.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @case ('evaluate') {
            <form class="ip-card ip-form" [formGroup]="evaluateForm" (ngSubmit)="runEvaluation()">
              <h2>Evaluate</h2>
              <div class="ip-row">
                <label class="ip-field" style="flex: 1"><span>Username</span><input formControlName="username" /><small>Leave empty to evaluate a client acting for itself.</small></label>
                <label class="ip-field" style="flex: 1"><span>Requesting client</span><input formControlName="clientId" placeholder="web-app" /></label>
              </div>
              <div class="ip-row">
                <label class="ip-field" style="flex: 1"><span>Resource</span>
                  <select formControlName="resourceId">
                    <option value="">All resources</option>
                    @for (r of d.resources; track r.id) { <option [value]="r.id">{{ r.name }}</option> }
                  </select>
                </label>
                <label class="ip-field" style="flex: 1"><span>Scopes</span><input formControlName="scopes" placeholder="all" /></label>
              </div>
              <label class="ip-field"><span>Context</span><textarea formControlName="context" placeholder="network=vpn"></textarea><small>key=value per line, for attribute policies on context.</small></label>
              <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="action.busy()">Evaluate</button></div>
            </form>
            @if (evaluation(); as result) {
              <div class="ip-card ip-table-wrap">
                <p>Overall: <span [class]="result.granted ? 'granted' : 'denied'">{{ result.granted ? 'granted' : 'denied' }}</span></p>
                <table class="ip-table">
                  <thead><tr><th>Resource</th><th>Scope</th><th>Decision</th><th>Why</th></tr></thead>
                  <tbody>
                    @for (r of result.results; track r.resourceId) {
                      @for (s of r.scopes; track s.scope) {
                        <tr>
                          <td><code>{{ r.name }}</code></td>
                          <td>{{ s.scope ?? '(resource)' }}</td>
                          <td><span [class]="s.granted ? 'granted' : 'denied'">{{ s.granted ? 'granted' : 'denied' }}</span></td>
                          <td class="why">
                            {{ s.reason }}
                            @for (p of s.permissions; track p.id) {
                              <div>{{ p.name }}: {{ p.granted ? 'granted' : 'denied' }} ({{ policyCodes(p.policies) }})</div>
                            }
                          </td>
                        </tr>
                      }
                    } @empty {
                      <tr><td colspan="4" class="ip-muted">No resources.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }
        }
      </div>
    } @else {
      <p class="ip-muted">Loading…</p>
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
  protected readonly tab = signal<Tab>('resources');
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'resources', label: 'Resources' },
    { id: 'policies', label: 'Policies' },
    { id: 'permissions', label: 'Permissions' },
    { id: 'evaluate', label: 'Evaluate' },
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
    this.tab.set(tab);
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
      'Resource added.',
    );
  }

  protected deleteResource(resource: AuthzResource): void {
    if (confirm(`Delete resource ${resource.name}? Permissions stop referring to it.`)) {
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
      'Policy added.',
    );
  }

  protected deletePolicy(policy: AuthzPolicy): void {
    if (confirm(`Delete policy ${policy.name}? Permissions that use it will deny until you replace it.`)) {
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
      'Permission added.',
    );
  }

  protected deletePermission(permission: AuthzPermission): void {
    if (confirm(`Delete permission ${permission.name}?`)) {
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
    return permission.policies.map((p) => this.lookups().policies.get(p) ?? '(deleted)').join(', ');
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
              throw new Error(`No user named ${name}.`);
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
