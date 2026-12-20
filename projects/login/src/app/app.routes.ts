import { Routes } from '@angular/router';

const flow = () => import('./flow').then((m) => m.FlowPage);

export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: flow, data: { page: 'auth' } },
  { path: 'register', loadComponent: flow, data: { page: 'register' } },
  { path: 'forgot-password', loadComponent: flow, data: { page: 'forgot-password' } },
  { path: 'reset-password', loadComponent: flow, data: { page: 'reset-password' } },
  { path: '**', redirectTo: '' },
];
