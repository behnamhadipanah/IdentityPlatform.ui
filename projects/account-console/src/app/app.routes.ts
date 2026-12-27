import { Routes } from '@angular/router';
import { authGuard } from '@ip/auth-client';
import { msg } from '@ip/shared';

export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'profile' },
      { path: 'profile', title: msg('Personal info'), loadComponent: () => import('./profile').then((m) => m.ProfilePage) },
      { path: 'security', title: msg('Signing in'), loadComponent: () => import('./security').then((m) => m.SecurityPage) },
      { path: 'sessions', title: msg('Devices'), loadComponent: () => import('./sessions').then((m) => m.SessionsPage) },
    ],
  },
  { path: 'callback', redirectTo: '' },
  { path: '**', redirectTo: '' },
];
