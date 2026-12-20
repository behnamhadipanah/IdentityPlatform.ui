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
      { path: 'tenants', loadComponent: () => import('./pages/tenants').then((m) => m.TenantsPage) },
      { path: 'tenants/:tenantId', loadComponent: () => import('./pages/tenant').then((m) => m.TenantPage) },
      {
        path: 'tenants/:tenantId/realms/:realmId',
        loadComponent: () => import('./pages/realm-layout').then((m) => m.RealmLayout),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'users' },
          { path: 'settings', loadComponent: () => import('./pages/realm-settings').then((m) => m.RealmSettingsPage) },
          { path: 'users', loadComponent: () => import('./pages/users').then((m) => m.UsersPage) },
          { path: 'users/:userId', loadComponent: () => import('./pages/user').then((m) => m.UserPage) },
          { path: 'clients', loadComponent: () => import('./pages/clients').then((m) => m.ClientsPage) },
          { path: 'clients/:clientId', loadComponent: () => import('./pages/client').then((m) => m.ClientPage) },
          { path: 'clients/:clientId/authorization', loadComponent: () => import('./pages/authorization').then((m) => m.AuthorizationPage) },
          { path: 'roles', loadComponent: () => import('./pages/roles').then((m) => m.RolesPage) },
          { path: 'roles/:roleId', loadComponent: () => import('./pages/role').then((m) => m.RolePage) },
          { path: 'groups', loadComponent: () => import('./pages/groups').then((m) => m.GroupsPage) },
          { path: 'keys', loadComponent: () => import('./pages/keys').then((m) => m.KeysPage) },
          { path: 'identity-providers', loadComponent: () => import('./pages/identity-providers').then((m) => m.IdentityProvidersPage) },
          { path: 'provisioning', loadComponent: () => import('./pages/provisioning').then((m) => m.ProvisioningPage) },
          { path: 'webhooks', loadComponent: () => import('./pages/webhooks').then((m) => m.WebhooksPage) },
          { path: 'audit', loadComponent: () => import('./pages/audit').then((m) => m.AuditPage) },
        ],
      },
      { path: 'audit', canActivate: [platformAdminGuard], loadComponent: () => import('./pages/audit').then((m) => m.AuditPage) },
    ],
  },
  { path: 'callback', redirectTo: '' },
  { path: '**', redirectTo: '' },
];
