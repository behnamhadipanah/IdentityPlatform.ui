import { IconName } from '@ip/design-system';

export interface RealmSection {
  path: string;
  label: string;
  icon: IconName;
}

/** The sections of a realm, grouped by what an administrator is working on. */
export const REALM_NAV: readonly { label: string; sections: readonly RealmSection[] }[] = [
  {
    label: 'People and access',
    sections: [
      { path: 'users', label: 'Users', icon: 'users' },
      { path: 'groups', label: 'Groups', icon: 'groups' },
      { path: 'roles', label: 'Roles', icon: 'roles' },
    ],
  },
  {
    label: 'Applications',
    sections: [
      { path: 'clients', label: 'Clients', icon: 'clients' },
      { path: 'identity-providers', label: 'Identity providers', icon: 'providers' },
      { path: 'provisioning', label: 'Provisioning', icon: 'provisioning' },
      { path: 'webhooks', label: 'Webhooks', icon: 'webhooks' },
    ],
  },
  {
    label: 'Realm',
    sections: [
      { path: 'keys', label: 'Keys', icon: 'keys' },
      { path: 'audit', label: 'Audit', icon: 'audit' },
      { path: 'settings', label: 'Settings', icon: 'settings' },
    ],
  },
];

export function realmSection(path: string): RealmSection | undefined {
  return REALM_NAV.flatMap((group) => group.sections).find((section) => section.path === path);
}
