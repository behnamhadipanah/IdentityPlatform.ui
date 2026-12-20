import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RUNTIME_CONFIG } from '@ip/shared';
import { ManagementApi } from './management-api';

describe('ManagementApi', () => {
  let api: ManagementApi;
  let http: HttpTestingController;
  const ref = { tenantId: 't1', realmId: 'r1' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RUNTIME_CONFIG, useValue: { issuer: 'https://id.example/tenants/platform/realms/master', clientId: 'admin-console', apiBaseUrl: 'https://id.example' } },
      ],
    });
    api = TestBed.inject(ManagementApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists tenants with paging and search, leaving empty values out', () => {
    api.listTenants({ page: 2, pageSize: 10, search: '' }).subscribe();
    const req = http.expectOne((r) => r.url === 'https://id.example/api/v1/platform/tenants');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('10');
    expect(req.request.params.has('search')).toBe(false);
    req.flush({ items: [], page: 2, pageSize: 10, totalCount: 0 });
  });

  it('builds realm-scoped URLs and encodes path segments', () => {
    api.getUser(ref, 'a/b').subscribe();
    http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/users/a%2Fb').flush({});
  });

  it('uses PUT and DELETE for role assignment', () => {
    api.assignRole(ref, 'role', 'user', true).subscribe();
    expect(http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/roles/role/users/user').request.method).toBe('PUT');
    api.assignRole(ref, 'role', 'user', false).subscribe();
    expect(http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/roles/role/users/user').request.method).toBe('DELETE');
  });

  it('lists client roles and links composites and groups', () => {
    api.listRoles(ref, { clientId: 'billing' }).subscribe();
    const list = http.expectOne((r) => r.url === 'https://id.example/api/v1/tenants/t1/realms/r1/roles');
    expect(list.request.params.get('clientId')).toBe('billing');
    list.flush({ items: [], page: 1, pageSize: 100, totalCount: 0 });

    api.setRoleComposite(ref, 'parent', 'child', true).subscribe();
    expect(http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/roles/parent/composites/child').request.method).toBe('PUT');
    api.assignRoleToGroup(ref, 'role', 'group', false).subscribe();
    expect(http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/roles/role/groups/group').request.method).toBe('DELETE');
  });

  it('addresses authorization services by resource server client id', () => {
    api.evaluate(ref, 'docs api', { userId: 'u1' }).subscribe();
    const req = http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/clients/docs%20api/authz/evaluate');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ userId: 'u1' });
    req.flush({ granted: false, results: [] });
  });

  it('manages tenant administrators', () => {
    api.addTenantAdmin('t1', 'u1').subscribe();
    expect(http.expectOne('https://id.example/api/v1/platform/tenants/t1/admins/u1').request.method).toBe('PUT');
  });

  it('filters audit events by action', () => {
    api.realmAudit(ref, { action: 'user.login' }).subscribe();
    const req = http.expectOne((r) => r.url === 'https://id.example/api/v1/tenants/t1/realms/r1/audit-events');
    expect(req.request.params.get('action')).toBe('user.login');
    req.flush({ items: [], page: 1, pageSize: 50, totalCount: 0 });
  });

  it('toggles and inspects webhooks under the realm', () => {
    api.setWebhookEnabled(ref, 'w1', false).subscribe();
    const disable = http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/webhooks/w1/disable');
    expect(disable.request.method).toBe('POST');
    disable.flush(null);

    api.webhookDeliveries(ref, 'w1').subscribe();
    http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/webhooks/w1/deliveries').flush([]);
  });

  it('manages identity providers by alias and discovers their endpoints', () => {
    api.updateIdentityProvider(ref, 'corp', { displayName: 'Corp', oidc: { issuer: 'i', authorizationUrl: 'a', tokenUrl: 't', jwksUrl: 'k', clientId: 'c' } }).subscribe();
    expect(http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/identity-providers/corp').request.method).toBe('PUT');

    api.discoverIdentityProvider(ref, 'https://idp.example').subscribe();
    const discover = http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/identity-providers/discover');
    expect(discover.request.body).toEqual({ issuer: 'https://idp.example' });

    api.removeFederatedIdentity(ref, 'u1', 'corp').subscribe();
    expect(http.expectOne('https://id.example/api/v1/tenants/t1/realms/r1/users/u1/federated-identities/corp').request.method).toBe('DELETE');
  });
});
