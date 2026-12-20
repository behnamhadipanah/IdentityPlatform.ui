import { Routes } from '@angular/router';
import { authGuard } from '@ip/auth-client';

export const routes: Routes = [
  { path: '', canActivate: [authGuard], loadComponent: () => import('./account').then((m) => m.AccountPage) },
  { path: '**', redirectTo: '' },
];
