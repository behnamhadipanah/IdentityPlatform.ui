import { routes } from '../app.routes';
import { REALM_NAV, realmSection } from './realm-nav';

describe('realm navigation', () => {
  const realmRoutes = routes[0].children!.find((r) => r.path === 'tenants/:tenantId/realms/:realmId')!.children!;
  const pages = realmRoutes.map((r) => r.path!).filter((path) => path && !path.includes('/'));

  it('links every realm page exactly once', () => {
    const linked = REALM_NAV.flatMap((group) => group.sections.map((section) => section.path));
    expect([...linked].sort()).toEqual([...pages].sort());
  });

  it('finds a section by path and nothing for detail pages', () => {
    expect(realmSection('identity-providers')?.label).toBe('Identity providers');
    expect(realmSection('users/42')).toBeUndefined();
  });
});
