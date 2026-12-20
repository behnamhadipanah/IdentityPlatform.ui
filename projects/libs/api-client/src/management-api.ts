import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { RUNTIME_CONFIG } from '@ip/shared';
import {
  AuditEvent, Client, Passkey, ClientSettings, ClientWithSecret, CreateUser, Group, Me, Paged, Realm, RealmSettings,
  RegisterClient, Role, Session, SigningKey, Tenant, TenantAdmin, UpdateUser, User, Webhook, CreateWebhook,
  CreatedWebhook, WebhookDelivery,
} from './models';

export interface PageQuery {
  page?: number;
  pageSize?: number;
  search?: string;
}

/** Identifies a realm inside a tenant. Every realm-scoped call carries both ids; the API checks they match. */
export interface RealmRef {
  tenantId: string;
  realmId: string;
}

/** Typed client for the Identity Platform management API (/api/v1). */
@Injectable({ providedIn: 'root' })
export class ManagementApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(RUNTIME_CONFIG).apiBaseUrl + '/api/v1';

  me(): Observable<Me> {
    return this.http.get<Me>(`${this.base}/me`);
  }

  // Tenants
  listTenants(query: PageQuery = {}): Observable<Paged<Tenant>> {
    return this.http.get<Paged<Tenant>>(`${this.base}/platform/tenants`, { params: toParams(query) });
  }
  getTenant(tenantId: string): Observable<Tenant> {
    return this.http.get<Tenant>(`${this.base}/platform/tenants/${enc(tenantId)}`);
  }
  createTenant(body: { slug: string; displayName: string }): Observable<Tenant> {
    return this.http.post<Tenant>(`${this.base}/platform/tenants`, body);
  }
  updateTenant(tenantId: string, body: { displayName: string }): Observable<Tenant> {
    return this.http.patch<Tenant>(`${this.base}/platform/tenants/${enc(tenantId)}`, body);
  }
  setTenantStatus(tenantId: string, action: 'suspend' | 'activate' | 'disable'): Observable<Tenant> {
    return this.http.post<Tenant>(`${this.base}/platform/tenants/${enc(tenantId)}/${action}`, {});
  }

  // Tenant admins
  listTenantAdmins(tenantId: string): Observable<TenantAdmin[]> {
    return this.http.get<TenantAdmin[]>(`${this.base}/platform/tenants/${enc(tenantId)}/admins`);
  }
  addTenantAdmin(tenantId: string, userId: string): Observable<void> {
    return this.http.put<void>(`${this.base}/platform/tenants/${enc(tenantId)}/admins/${enc(userId)}`, null);
  }
  removeTenantAdmin(tenantId: string, userId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/platform/tenants/${enc(tenantId)}/admins/${enc(userId)}`);
  }

  // Realms
  listRealms(tenantId: string, query: PageQuery = {}): Observable<Paged<Realm>> {
    return this.http.get<Paged<Realm>>(`${this.base}/tenants/${enc(tenantId)}/realms`, { params: toParams(query) });
  }
  getRealm(ref: RealmRef): Observable<Realm> {
    return this.http.get<Realm>(this.realm(ref));
  }
  createRealm(tenantId: string, body: { slug: string; displayName: string }): Observable<Realm> {
    return this.http.post<Realm>(`${this.base}/tenants/${enc(tenantId)}/realms`, body);
  }
  updateRealm(ref: RealmRef, body: { displayName?: string; settings?: RealmSettings }): Observable<Realm> {
    return this.http.patch<Realm>(this.realm(ref), body);
  }
  setRealmStatus(ref: RealmRef, action: 'suspend' | 'activate'): Observable<Realm> {
    return this.http.post<Realm>(`${this.realm(ref)}/${action}`, {});
  }

  // Users
  listUsers(ref: RealmRef, query: PageQuery = {}): Observable<Paged<User>> {
    return this.http.get<Paged<User>>(`${this.realm(ref)}/users`, { params: toParams(query) });
  }
  getUser(ref: RealmRef, userId: string): Observable<User> {
    return this.http.get<User>(`${this.realm(ref)}/users/${enc(userId)}`);
  }
  createUser(ref: RealmRef, body: CreateUser): Observable<User> {
    return this.http.post<User>(`${this.realm(ref)}/users`, body);
  }
  updateUser(ref: RealmRef, userId: string, body: UpdateUser): Observable<User> {
    return this.http.patch<User>(`${this.realm(ref)}/users/${enc(userId)}`, body);
  }
  setUserEnabled(ref: RealmRef, userId: string, enabled: boolean): Observable<User> {
    return this.http.post<User>(`${this.realm(ref)}/users/${enc(userId)}/${enabled ? 'enable' : 'disable'}`, {});
  }
  setPassword(ref: RealmRef, userId: string, password: string): Observable<void> {
    return this.http.put<void>(`${this.realm(ref)}/users/${enc(userId)}/password`, { password });
  }
  unlockUser(ref: RealmRef, userId: string): Observable<void> {
    return this.http.post<void>(`${this.realm(ref)}/users/${enc(userId)}/unlock`, {});
  }
  removeOtp(ref: RealmRef, userId: string): Observable<void> {
    return this.http.delete<void>(`${this.realm(ref)}/users/${enc(userId)}/credentials/otp`);
  }
  listPasskeys(ref: RealmRef, userId: string): Observable<Passkey[]> {
    return this.http.get<Passkey[]>(`${this.realm(ref)}/users/${enc(userId)}/credentials/passkeys`);
  }
  removePasskey(ref: RealmRef, userId: string, passkeyId: string): Observable<void> {
    return this.http.delete<void>(`${this.realm(ref)}/users/${enc(userId)}/credentials/passkeys/${enc(passkeyId)}`);
  }
  userRoles(ref: RealmRef, userId: string): Observable<string[]> {
    return this.http.get<string[]>(`${this.realm(ref)}/users/${enc(userId)}/roles`);
  }
  userSessions(ref: RealmRef, userId: string): Observable<Session[]> {
    return this.http.get<Session[]>(`${this.realm(ref)}/users/${enc(userId)}/sessions`);
  }
  revokeUserSessions(ref: RealmRef, userId: string): Observable<{ revoked: number }> {
    return this.http.delete<{ revoked: number }>(`${this.realm(ref)}/users/${enc(userId)}/sessions`);
  }
  revokeSession(ref: RealmRef, sessionId: string): Observable<void> {
    return this.http.delete<void>(`${this.realm(ref)}/sessions/${enc(sessionId)}`);
  }

  // Clients
  listClients(ref: RealmRef, query: PageQuery = {}): Observable<Paged<Client>> {
    return this.http.get<Paged<Client>>(`${this.realm(ref)}/clients`, { params: toParams(query) });
  }
  getClient(ref: RealmRef, id: string): Observable<Client> {
    return this.http.get<Client>(`${this.realm(ref)}/clients/${enc(id)}`);
  }
  registerClient(ref: RealmRef, body: RegisterClient): Observable<ClientWithSecret> {
    return this.http.post<ClientWithSecret>(`${this.realm(ref)}/clients`, body);
  }
  updateClient(ref: RealmRef, id: string, body: ClientSettings): Observable<Client> {
    return this.http.patch<Client>(`${this.realm(ref)}/clients/${enc(id)}`, body);
  }
  rotateClientSecret(ref: RealmRef, id: string): Observable<ClientWithSecret> {
    return this.http.post<ClientWithSecret>(`${this.realm(ref)}/clients/${enc(id)}/rotate-secret`, {});
  }
  setClientEnabled(ref: RealmRef, id: string, enabled: boolean): Observable<Client> {
    return this.http.post<Client>(`${this.realm(ref)}/clients/${enc(id)}/${enabled ? 'enable' : 'disable'}`, {});
  }

  // Roles
  listRoles(ref: RealmRef, query: PageQuery = {}): Observable<Paged<Role>> {
    return this.http.get<Paged<Role>>(`${this.realm(ref)}/roles`, { params: toParams({ pageSize: 100, ...query }) });
  }
  createRole(ref: RealmRef, body: { name: string; description?: string | null }): Observable<Role> {
    return this.http.post<Role>(`${this.realm(ref)}/roles`, body);
  }
  deleteRole(ref: RealmRef, roleId: string): Observable<void> {
    return this.http.delete<void>(`${this.realm(ref)}/roles/${enc(roleId)}`);
  }
  assignRole(ref: RealmRef, roleId: string, userId: string, assigned: boolean): Observable<void> {
    const url = `${this.realm(ref)}/roles/${enc(roleId)}/users/${enc(userId)}`;
    return assigned ? this.http.put<void>(url, null) : this.http.delete<void>(url);
  }

  // Groups
  listGroups(ref: RealmRef, query: PageQuery = {}): Observable<Paged<Group>> {
    return this.http.get<Paged<Group>>(`${this.realm(ref)}/groups`, { params: toParams({ pageSize: 100, ...query }) });
  }
  createGroup(ref: RealmRef, body: { name: string; description?: string | null }): Observable<Group> {
    return this.http.post<Group>(`${this.realm(ref)}/groups`, body);
  }
  deleteGroup(ref: RealmRef, groupId: string): Observable<void> {
    return this.http.delete<void>(`${this.realm(ref)}/groups/${enc(groupId)}`);
  }

  groupMembers(ref: RealmRef, groupId: string): Observable<User[]> {
    return this.http.get<User[]>(`${this.realm(ref)}/groups/${enc(groupId)}/members`);
  }
  setGroupMember(ref: RealmRef, groupId: string, userId: string, member: boolean): Observable<void> {
    const url = `${this.realm(ref)}/groups/${enc(groupId)}/members/${enc(userId)}`;
    return member ? this.http.put<void>(url, null) : this.http.delete<void>(url);
  }

  // Keys
  listKeys(ref: RealmRef): Observable<SigningKey[]> {
    return this.http.get<SigningKey[]>(`${this.realm(ref)}/keys`);
  }
  rotateKey(ref: RealmRef): Observable<SigningKey> {
    return this.http.post<SigningKey>(`${this.realm(ref)}/keys/rotate`, {});
  }
  retireKey(ref: RealmRef, keyId: string): Observable<void> {
    return this.http.post<void>(`${this.realm(ref)}/keys/${enc(keyId)}/retire`, {});
  }

  // Webhooks
  listWebhooks(ref: RealmRef): Observable<Webhook[]> {
    return this.http.get<Webhook[]>(`${this.realm(ref)}/webhooks`);
  }
  createWebhook(ref: RealmRef, body: CreateWebhook): Observable<CreatedWebhook> {
    return this.http.post<CreatedWebhook>(`${this.realm(ref)}/webhooks`, body);
  }
  setWebhookEnabled(ref: RealmRef, webhookId: string, enabled: boolean): Observable<void> {
    return this.http.post<void>(`${this.realm(ref)}/webhooks/${enc(webhookId)}/${enabled ? 'enable' : 'disable'}`, {});
  }
  deleteWebhook(ref: RealmRef, webhookId: string): Observable<void> {
    return this.http.delete<void>(`${this.realm(ref)}/webhooks/${enc(webhookId)}`);
  }
  webhookDeliveries(ref: RealmRef, webhookId: string): Observable<WebhookDelivery[]> {
    return this.http.get<WebhookDelivery[]>(`${this.realm(ref)}/webhooks/${enc(webhookId)}/deliveries`);
  }

  // Audit
  realmAudit(ref: RealmRef, query: PageQuery & { action?: string } = {}): Observable<Paged<AuditEvent>> {
    return this.http.get<Paged<AuditEvent>>(`${this.realm(ref)}/audit-events`, { params: toParams(query) });
  }
  platformAudit(query: PageQuery & { action?: string } = {}): Observable<Paged<AuditEvent>> {
    return this.http.get<Paged<AuditEvent>>(`${this.base}/platform/audit-events`, { params: toParams(query) });
  }

  private realm(ref: RealmRef): string {
    return `${this.base}/tenants/${enc(ref.tenantId)}/realms/${enc(ref.realmId)}`;
  }
}

function enc(value: string): string {
  return encodeURIComponent(value);
}

function toParams(query: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query) as [string, unknown][]) {
    if (value !== undefined && value !== null && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}
