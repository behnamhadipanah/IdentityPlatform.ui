import { Routes } from '@angular/router';
import { msg } from '@ip/shared';

const flow = () => import('./flow').then((m) => m.FlowPage);

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: msg('Sign in'), loadComponent: flow, data: { page: 'auth' } },
  { path: 'register', title: msg('Create an account'), loadComponent: flow, data: { page: 'register' } },
  { path: 'forgot-password', title: msg('Forgot your password?'), loadComponent: flow, data: { page: 'forgot-password' } },
  { path: 'reset-password', title: msg('Choose a new password'), loadComponent: flow, data: { page: 'reset-password' } },
  { path: '**', redirectTo: '' },
];
