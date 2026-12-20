import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal, computed } from '@angular/core';
import { of } from 'rxjs';
import { ManagementApi, Me, Tenant } from '@ip/api-client';
import { AdminContext } from '../core/admin-context';
import { TenantsPage } from './tenants';

const tenant = (id: string, displayName: string): Tenant => ({
  id, slug: id, displayName, status: 'Active', createdAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z',
});

function setup(me: Me, api: Partial<ManagementApi>) {
  const value = signal(me);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ManagementApi, useValue: api },
      {
        provide: AdminContext,
        useValue: {
          me: { hasValue: () => true, value },
          isPlatformAdmin: computed(() => value().platformAdmin),
          tenantIds: computed(() => value().tenants),
        },
      },
    ],
  });
  return TestBed.createComponent(TenantsPage);
}

describe('TenantsPage', () => {
  it('lists every tenant for platform admins', async () => {
    const listTenants = vi.fn(() => of({ items: [tenant('a', 'Acme')], page: 1, pageSize: 20, totalCount: 1 }));
    const fixture = setup({ sub: 's', username: 'admin', platformAdmin: true, tenants: [] }, { listTenants });
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(listTenants).toHaveBeenCalled();
    expect(text).toContain('Acme');
    expect(text).toContain('New tenant');
  });

  it('reads only their own tenants for tenant admins', async () => {
    const getTenant = vi.fn((id: string) => of(tenant(id, 'Tenant ' + id)));
    const listTenants = vi.fn();
    const fixture = setup({ sub: 's', username: 'ops', platformAdmin: false, tenants: ['x', 'y'] }, { getTenant, listTenants });
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(listTenants).not.toHaveBeenCalled();
    expect(getTenant).toHaveBeenCalledTimes(2);
    expect(text).toContain('Tenant x');
    expect(text).not.toContain('New tenant');
  });
});
