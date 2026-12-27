import { Routes } from '@angular/router';
import { authGuard } from '@ip/auth-client';
import { platformAdminGuard } from './core/admin-context';
import { msg } from '@ip/shared';

export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./core/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/home').then((m) => m.HomePage) },
      { path: 'tenants', title: msg('Tenants'), loadComponent: () => import('./pages/tenants').then((m) => m.TenantsPage) },
      { path: 'tenants/:tenantId', title: msg('Tenant'), loadComponent: () => import('./pages/tenant').then((m) => m.TenantPage) },
      {
        path: 'tenants/:tenantId/realms/:realmId',
        loadComponent: () => import('./pages/realm-layout').then((m) => m.RealmLayout),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'users' },
          { path: 'settings', title: msg('Settings'), loadComponent: () => import('./pages/realm-settings').then((m) => m.RealmSettingsPage) },
          { path: 'users', title: msg('Users'), loadComponent: () => import('./pages/users').then((m) => m.UsersPage) },
          { path: 'users/:userId', title: msg('User'), loadComponent: () => import('./pages/user').then((m) => m.UserPage) },
          { path: 'clients', title: msg('Clients'), loadComponent: () => import('./pages/clients').then((m) => m.ClientsPage) },
          { path: 'clients/:clientId', title: msg('Client'), loadComponent: () => import('./pages/client').then((m) => m.ClientPage) },
          { path: 'clients/:clientId/authorization', title: msg('Authorization'), loadComponent: () => import('./pages/authorization').then((m) => m.AuthorizationPage) },
          { path: 'roles', title: msg('Roles'), loadComponent: () => import('./pages/roles').then((m) => m.RolesPage) },
          { path: 'roles/:roleId', title: msg('Role'), loadComponent: () => import('./pages/role').then((m) => m.RolePage) },
          { path: 'groups', title: msg('Groups'), loadComponent: () => import('./pages/groups').then((m) => m.GroupsPage) },
          { path: 'keys', title: msg('Keys'), loadComponent: () => import('./pages/keys').then((m) => m.KeysPage) },
          { path: 'identity-providers', title: msg('Identity providers'), loadComponent: () => import('./pages/identity-providers').then((m) => m.IdentityProvidersPage) },
          { path: 'provisioning', title: msg('Provisioning'), loadComponent: () => import('./pages/provisioning').then((m) => m.ProvisioningPage) },
          { path: 'webhooks', title: msg('Webhooks'), loadComponent: () => import('./pages/webhooks').then((m) => m.WebhooksPage) },
          { path: 'audit', title: msg('Audit'), loadComponent: () => import('./pages/audit').then((m) => m.AuditPage) },
        ],
      },
      { path: 'audit', title: msg('Platform audit'), canActivate: [platformAdminGuard], loadComponent: () => import('./pages/audit').then((m) => m.AuditPage) },
    ],
  },
  { path: 'callback', redirectTo: '' },
  { path: '**', redirectTo: '' },
];
