import { Routes } from '@angular/router';
import { authGuard } from '@ip/auth-client';
import { platformAdminGuard } from './core/admin-context';

export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./core/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/home').then((m) => m.HomePage) },
      { path: 'tenants', title: 'Tenants · Identity Platform', loadComponent: () => import('./pages/tenants').then((m) => m.TenantsPage) },
      { path: 'tenants/:tenantId', title: 'Tenant · Identity Platform', loadComponent: () => import('./pages/tenant').then((m) => m.TenantPage) },
      {
        path: 'tenants/:tenantId/realms/:realmId',
        loadComponent: () => import('./pages/realm-layout').then((m) => m.RealmLayout),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'users' },
          { path: 'settings', title: 'Settings · Identity Platform', loadComponent: () => import('./pages/realm-settings').then((m) => m.RealmSettingsPage) },
          { path: 'users', title: 'Users · Identity Platform', loadComponent: () => import('./pages/users').then((m) => m.UsersPage) },
          { path: 'users/:userId', title: 'User · Identity Platform', loadComponent: () => import('./pages/user').then((m) => m.UserPage) },
          { path: 'clients', title: 'Clients · Identity Platform', loadComponent: () => import('./pages/clients').then((m) => m.ClientsPage) },
          { path: 'clients/:clientId', title: 'Client · Identity Platform', loadComponent: () => import('./pages/client').then((m) => m.ClientPage) },
          { path: 'clients/:clientId/authorization', title: 'Authorization · Identity Platform', loadComponent: () => import('./pages/authorization').then((m) => m.AuthorizationPage) },
          { path: 'roles', title: 'Roles · Identity Platform', loadComponent: () => import('./pages/roles').then((m) => m.RolesPage) },
          { path: 'roles/:roleId', title: 'Role · Identity Platform', loadComponent: () => import('./pages/role').then((m) => m.RolePage) },
          { path: 'groups', title: 'Groups · Identity Platform', loadComponent: () => import('./pages/groups').then((m) => m.GroupsPage) },
          { path: 'keys', title: 'Keys · Identity Platform', loadComponent: () => import('./pages/keys').then((m) => m.KeysPage) },
          { path: 'identity-providers', title: 'Identity providers · Identity Platform', loadComponent: () => import('./pages/identity-providers').then((m) => m.IdentityProvidersPage) },
          { path: 'provisioning', title: 'Provisioning · Identity Platform', loadComponent: () => import('./pages/provisioning').then((m) => m.ProvisioningPage) },
          { path: 'webhooks', title: 'Webhooks · Identity Platform', loadComponent: () => import('./pages/webhooks').then((m) => m.WebhooksPage) },
          { path: 'audit', title: 'Audit · Identity Platform', loadComponent: () => import('./pages/audit').then((m) => m.AuditPage) },
        ],
      },
      { path: 'audit', title: 'Platform audit · Identity Platform', canActivate: [platformAdminGuard], loadComponent: () => import('./pages/audit').then((m) => m.AuditPage) },
    ],
  },
  { path: 'callback', redirectTo: '' },
  { path: '**', redirectTo: '' },
];
