import { Routes } from '@angular/router';
import { authGuard } from '@ip/auth-client';

export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'profile' },
      { path: 'profile', title: 'Personal info', loadComponent: () => import('./profile').then((m) => m.ProfilePage) },
      { path: 'security', title: 'Signing in', loadComponent: () => import('./security').then((m) => m.SecurityPage) },
      { path: 'sessions', title: 'Devices', loadComponent: () => import('./sessions').then((m) => m.SessionsPage) },
    ],
  },
  { path: 'callback', redirectTo: '' },
  { path: '**', redirectTo: '' },
];
