/** Shapes of the Identity Platform management API (/api/v1). Kept in sync with the API's DTOs by hand. */

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface Me {
  sub: string | null;
  username: string | null;
  platformAdmin: boolean;
  tenants: string[];
}

export type TenantStatus = 'Active' | 'Suspended' | 'Disabled';

export interface Tenant {
  id: string;
  slug: string;
  displayName: string;
  status: TenantStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TenantAdmin {
  userId: string;
  username: string;
  email: string | null;
  enabled: boolean;
}

export interface RealmSettings {
  accessTokenLifetimeSeconds: number;
  idTokenLifetimeSeconds: number;
  refreshTokenLifetimeSeconds: number;
  authorizationCodeLifetimeSeconds: number;
  ssoSessionIdleSeconds: number;
  ssoSessionMaxSeconds: number;
  passwordMinLength: number;
  maxLoginFailures: number;
  lockoutSeconds: number;
  registrationAllowed: boolean;
  verifyEmail: boolean;
  resetPasswordAllowed: boolean;
  requireMfa: boolean;
  mfaRequiredRoles: string[];
  passkeysEnabled: boolean;
  [key: string]: unknown;
}

export interface Realm {
  id: string;
  tenantId: string;
  slug: string;
  displayName: string;
  status: 'Active' | 'Suspended';
  issuer: string;
  settings: RealmSettings;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  username: string;
  email: string | null;
  emailVerified: boolean;
  firstName: string | null;
  lastName: string | null;
  enabled: boolean;
  attributes: Record<string, string>;
  hasPassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUser {
  username: string;
  email?: string | null;
  emailVerified?: boolean;
  firstName?: string | null;
  lastName?: string | null;
  attributes?: Record<string, string>;
  password?: string | null;
}

export interface UpdateUser {
  email?: string | null;
  emailVerified?: boolean;
  firstName?: string | null;
  lastName?: string | null;
}

export type ClientType = 'public' | 'confidential';

export type ClientProtocol = 'openid-connect' | 'saml';

export type SamlNameIdFormat = 'username' | 'email' | 'persistent' | 'transient';

/** A SAML service provider's settings. The client id is its entity ID; the redirect URIs are its ACS URLs. */
export interface SamlClientSettings {
  nameIdFormat: SamlNameIdFormat;
  signResponse: boolean;
  signAssertions: boolean;
  requireSignedRequests: boolean;
  /** The SP's signing certificate, PEM or base64 DER. */
  signingCertificate: string | null;
  singleLogoutUrl: string | null;
}

export interface Client {
  id: string;
  clientId: string;
  displayName: string;
  type: ClientType;
  enabled: boolean;
  redirectUris: string[];
  postLogoutRedirectUris: string[];
  allowedGrantTypes: string[];
  allowedScopes: string[];
  allowedOrigins: string[];
  audiences: string[];
  userAttributeClaims: string[];
  userIdClaim: string | null;
  secretRotatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  protocol: ClientProtocol;
  saml: SamlClientSettings | null;
}

export interface ClientSettings {
  displayName?: string;
  redirectUris?: string[];
  postLogoutRedirectUris?: string[];
  allowedGrantTypes?: string[];
  allowedScopes?: string[];
  allowedOrigins?: string[];
  audiences?: string[];
  userAttributeClaims?: string[];
  userIdClaim?: string | null;
  saml?: SamlClientSettings | null;
}

export interface RegisterClient extends ClientSettings {
  clientId: string;
  type: ClientType;
  protocol?: ClientProtocol;
}

/** The secret is returned only on registration and rotation. */
export interface ClientWithSecret {
  client: Client;
  clientSecret: string | null;
}

export interface Passkey {
  id: string;
  name: string;
  aaGuid: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface Role {
  id: string;
  name: string;
  description: string | null;
  /** Set for a client role: the client (clientId) that owns it. */
  clientId: string | null;
  createdAt: string;
}

export interface RoleMember {
  principalType: 'user' | 'client' | 'group';
  principalId: string;
  assignedAt: string;
}

export interface EffectiveRoles {
  realmRoles: string[];
  /** Client roles keyed by the clientId that owns them. */
  clientRoles: Record<string, string[]>;
}

export interface UserRoleMappings {
  direct: Role[];
  fromGroups: Role[];
  effective: EffectiveRoles;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
}

export interface Session {
  id: string;
  userId: string;
  authenticatedAt: string;
  lastSeenAt: string;
  expiresAt: string;
  authenticationMethods: string[];
  ipAddress: string | null;
  userAgent: string | null;
  active: boolean;
}

export interface SigningKey {
  keyId: string;
  algorithm: string;
  status: 'Active' | 'Passive' | 'Retired';
  createdAt: string;
  deactivatedAt: string | null;
  retiredAt: string | null;
}

export interface AuditEvent {
  id: string;
  occurredAt: string;
  tenantId: string | null;
  realmId: string | null;
  actorType: string;
  actorId: string;
  action: string;
  outcome: string;
  targetType: string | null;
  targetId: string | null;
  correlationId: string | null;
  details: Record<string, string | null>;
}

/** User event types a realm webhook can subscribe to (Keycloak names). */
export const WEBHOOK_EVENT_TYPES = ['SEND_RESET_PASSWORD', 'RESET_PASSWORD', 'UPDATE_PASSWORD'] as const;

export interface Webhook {
  id: string;
  name: string;
  url: string;
  eventTypes: string[];
  signatureHeader: string;
  enabled: boolean;
  createdAt: string;
}

export interface CreateWebhook {
  name?: string | null;
  url: string;
  eventTypes: string[];
  signatureHeader?: string | null;
  /** Base64, 32+ bytes. Left out, the API generates one and returns it once. */
  secret?: string | null;
}

/** The API returns the signing secret only in this response. */
export interface CreatedWebhook {
  webhook: Webhook;
  secret: string;
}

export interface WebhookDelivery {
  id: string;
  eventId: string;
  eventType: string;
  attempts: number;
  createdAt: string;
  nextAttemptAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
  lastError: string | null;
}

// ---------- Authorization services ----------

export interface AuthzResource {
  id: string;
  name: string;
  displayName: string | null;
  type: string | null;
  uris: string[];
  scopes: string[];
  ownerId: string | null;
  ownerManagedAccess: boolean;
  attributes: Record<string, string>;
  createdAt: string;
}

export interface AuthzResourceInput {
  name: string;
  displayName?: string | null;
  type?: string | null;
  uris?: string[];
  scopes?: string[];
  ownerId?: string | null;
  ownerManagedAccess?: boolean;
  attributes?: Record<string, string>;
}

export const POLICY_TYPES = ['role', 'user', 'group', 'client', 'time', 'attribute', 'aggregate'] as const;
export type PolicyType = (typeof POLICY_TYPES)[number];
export type PolicyLogic = 'positive' | 'negative';
export type DecisionStrategy = 'unanimous' | 'affirmative' | 'consensus';

export interface AttributeCondition {
  source: 'subject' | 'resource' | 'context';
  key: string;
  operator: 'equals' | 'not_equals' | 'in' | 'not_in' | 'exists' | 'not_exists';
  values: string[];
}

export interface PolicyDefinition {
  roles: string[];
  requireAllRoles: boolean;
  users: string[];
  groups: string[];
  clients: string[];
  notBefore: string | null;
  notOnOrAfter: string | null;
  hourFrom: number | null;
  hourTo: number | null;
  conditions: AttributeCondition[];
  policies: string[];
  strategy: DecisionStrategy;
}

export interface AuthzPolicy {
  id: string;
  name: string;
  description: string | null;
  type: PolicyType;
  logic: PolicyLogic;
  definition: PolicyDefinition;
  createdAt: string;
}

export interface AuthzPolicyInput {
  name: string;
  description?: string | null;
  type?: PolicyType;
  logic?: PolicyLogic;
  definition: Partial<PolicyDefinition>;
}

export interface AuthzPermission {
  id: string;
  name: string;
  description: string | null;
  resources: string[];
  resourceType: string | null;
  scopes: string[];
  policies: string[];
  strategy: DecisionStrategy;
  createdAt: string;
}

export interface AuthzPermissionInput {
  name: string;
  description?: string | null;
  resources?: string[];
  resourceType?: string | null;
  scopes?: string[];
  policies: string[];
  strategy?: DecisionStrategy;
}

export interface EvaluationRequest {
  userId?: string | null;
  clientId?: string | null;
  resources?: { resourceId?: string; name?: string; scopes?: string[] }[];
  context?: Record<string, string>;
}

export interface PolicyResult {
  id: string;
  name: string;
  granted: boolean;
  code: string;
}

export interface PermissionResult {
  id: string;
  name: string;
  granted: boolean;
  policies: PolicyResult[];
}

export interface ScopeDecision {
  /** Null: the resource itself (it has no scopes). */
  scope: string | null;
  granted: boolean;
  reason: 'owner' | 'shared' | 'granted' | 'no_permission' | 'denied_by_permission' | 'unknown_scope' | string;
  permissions: PermissionResult[];
}

export interface ResourceDecision {
  resourceId: string;
  name: string;
  granted: boolean;
  grantedScopes: string[];
  scopes: ScopeDecision[];
}

export interface EvaluationResponse {
  granted: boolean;
  results: ResourceDecision[];
}

// Identity providers (OpenID Connect and SAML 2.0 brokering)
export type SyncMode = 'import' | 'force';
export type IdentityProviderType = 'oidc' | 'saml';
/** NameID format a SAML identity provider is asked for. */
export type BrokerNameIdFormat = 'unspecified' | 'email' | 'persistent' | 'transient';
export type ClientAuthMethod = 'client_secret_basic' | 'client_secret_post';

export interface OidcProviderSettings {
  issuer: string;
  authorizationUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  userInfoUrl: string | null;
  clientId: string;
  clientAuthMethod: ClientAuthMethod;
  scopes: string;
  usernameClaim: string;
  /** The secret itself is never returned. */
  hasClientSecret: boolean;
}

export interface IdentityProvider {
  id: string;
  alias: string;
  displayName: string;
  type: IdentityProviderType;
  enabled: boolean;
  hideOnLogin: boolean;
  trustEmail: boolean;
  syncMode: SyncMode;
  displayOrder: number;
  /** Callback to register at the external provider (the assertion consumer service URL for SAML). */
  redirectUri: string;
  /** Set for type oidc. */
  oidc: OidcProviderSettings | null;
  /** Set for type saml. */
  saml?: SamlProviderSettings | null;
  createdAt: string;
  updatedAt: string;
}

export interface OidcProviderInput {
  issuer: string;
  authorizationUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  userInfoUrl?: string | null;
  clientId: string;
  /** Required on create; omit on update to keep the stored secret. */
  clientSecret?: string | null;
  clientAuthMethod?: ClientAuthMethod;
  scopes?: string;
  usernameClaim?: string;
}

export interface SamlProviderSettings {
  /** Entity ID of the external identity provider (the Issuer of its responses). */
  entityId: string;
  singleSignOnUrl: string;
  /** Base64 DER X.509 certificates that may sign responses. */
  signingCertificates: string[];
  /** When set, certificates are refreshed from it when a signature stops verifying (key rollover). */
  metadataUrl: string | null;
  metadataRefreshedAt: string | null;
  nameIdFormat: BrokerNameIdFormat;
  wantAssertionsSigned: boolean;
  /** Attribute that identifies the user; null uses the NameID. */
  principalAttribute: string | null;
  usernameAttribute: string | null;
  emailAttribute: string;
  firstNameAttribute: string;
  lastNameAttribute: string;
  /** The realm's entity ID as a service provider. */
  serviceProviderEntityId: string;
  /** SP metadata to give the external provider. */
  serviceProviderMetadataUrl: string;
}

export interface SamlProviderInput {
  entityId: string;
  singleSignOnUrl: string;
  /** PEM or base64 DER; omit on update to keep the stored certificates. */
  signingCertificates?: string[];
  metadataUrl?: string | null;
  nameIdFormat?: BrokerNameIdFormat;
  wantAssertionsSigned?: boolean;
  principalAttribute?: string | null;
  usernameAttribute?: string | null;
  emailAttribute?: string | null;
  firstNameAttribute?: string | null;
  lastNameAttribute?: string | null;
}

export interface IdentityProviderInput {
  /** Create only; the alias never changes. */
  alias?: string;
  displayName: string;
  enabled?: boolean;
  hideOnLogin?: boolean;
  trustEmail?: boolean;
  syncMode?: SyncMode;
  displayOrder?: number;
  /** Create only; defaults to oidc. */
  type?: IdentityProviderType;
  oidc?: OidcProviderInput;
  saml?: SamlProviderInput;
}

export interface DiscoveredOidcSettings {
  issuer: string;
  authorizationUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  userInfoUrl: string | null;
}

export interface DiscoveredSamlSettings {
  entityId: string;
  singleSignOnUrl: string;
  signingCertificates: string[];
  metadataUrl: string | null;
}

export interface FederatedIdentity {
  alias: string;
  displayName: string | null;
  subject: string;
  username: string | null;
  createdAt: string;
}
