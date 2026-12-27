import { IconName } from '@ip/design-system';
import { msg } from '@ip/shared';

export interface RealmSection {
  path: string;
  label: string;
  icon: IconName;
}

/** The sections of a realm, grouped by what an administrator is working on. */
export const REALM_NAV: readonly { label: string; sections: readonly RealmSection[] }[] = [
  {
    label: msg('People and access'),
    sections: [
      { path: 'users', label: msg('Users'), icon: 'users' },
      { path: 'groups', label: msg('Groups'), icon: 'groups' },
      { path: 'roles', label: msg('Roles'), icon: 'roles' },
    ],
  },
  {
    label: msg('Applications'),
    sections: [
      { path: 'clients', label: msg('Clients'), icon: 'clients' },
      { path: 'identity-providers', label: msg('Identity providers'), icon: 'providers' },
      { path: 'provisioning', label: msg('Provisioning'), icon: 'provisioning' },
      { path: 'webhooks', label: msg('Webhooks'), icon: 'webhooks' },
    ],
  },
  {
    label: msg('Realm'),
    sections: [
      { path: 'keys', label: msg('Keys'), icon: 'keys' },
      { path: 'audit', label: msg('Audit'), icon: 'audit' },
      { path: 'settings', label: msg('Settings'), icon: 'settings' },
    ],
  },
];

export function realmSection(path: string): RealmSection | undefined {
  return REALM_NAV.flatMap((group) => group.sections).find((section) => section.path === path);
}
