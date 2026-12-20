import { AuthzPermission, AuthzPolicy, AuthzResource } from '@ip/api-client';
import { describePolicy, describeTarget, formatConditions, list, parseConditions, parseContext } from './authz-forms';

describe('authorization form helpers', () => {
  it('parses and formats attribute conditions', () => {
    const { conditions, error } = parseConditions('subject.department equals finance, audit\ncontext.network exists');
    expect(error).toBeNull();
    expect(conditions).toEqual([
      { source: 'subject', key: 'department', operator: 'equals', values: ['finance', 'audit'] },
      { source: 'context', key: 'network', operator: 'exists', values: [] },
    ]);
    expect(formatConditions(conditions)).toBe('subject.department equals finance, audit\ncontext.network exists');
  });

  it('rejects malformed conditions with the line number', () => {
    expect(parseConditions('env.x equals 1').error).toContain('Line 1');
    expect(parseConditions('subject.a exists\nsubject.b equals').error).toContain('Line 2');
    expect(parseConditions('').error).toContain('at least one');
  });

  it('reads lists and context', () => {
    expect(list('a, b\nb,, c')).toEqual(['a', 'b', 'c']);
    expect(parseContext('network = vpn\nbad line\nip=10.0.0.1')).toEqual({ network: 'vpn', ip: '10.0.0.1' });
  });

  it('describes policies and permissions', () => {
    const policy = {
      type: 'aggregate',
      logic: 'negative',
      definition: { policies: ['p1', 'gone'], strategy: 'affirmative' },
    } as unknown as AuthzPolicy;
    expect(describePolicy(policy, { policies: new Map([['p1', 'editors']]), groups: new Map() })).toBe('NOT affirmative: editors, (deleted)');

    const resources = new Map([['r1', { name: 'report' } as AuthzResource]]);
    expect(describeTarget({ resources: ['r1'], resourceType: null, scopes: ['read'] } as unknown as AuthzPermission, resources)).toBe('report · read');
    expect(describeTarget({ resources: [], resourceType: 'urn:docs', scopes: [] } as unknown as AuthzPermission, resources)).toBe('type urn:docs · all scopes');
  });
});
