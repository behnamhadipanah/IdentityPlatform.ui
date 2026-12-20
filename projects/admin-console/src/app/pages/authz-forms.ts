import { AttributeCondition, AuthzPermission, AuthzPolicy, AuthzResource } from '@ip/api-client';

const SOURCES = ['subject', 'resource', 'context'] as const;
const OPERATORS = ['equals', 'not_equals', 'in', 'not_in', 'exists', 'not_exists'] as const;

/** Comma or newline separated values, trimmed, without blanks or duplicates. */
export function list(text: string): string[] {
  return [...new Set(text.split(/\r?\n|,/).map((v) => v.trim()).filter(Boolean))];
}

/**
 * Parses attribute conditions, one per line: `source.key operator value1, value2`, e.g.
 * `subject.department equals finance` or `context.network exists`.
 */
export function parseConditions(text: string): { conditions: AttributeCondition[]; error: string | null } {
  const conditions: AttributeCondition[] = [];
  const rows = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const [index, row] of rows.entries()) {
    const match = /^(\w+)\.(\S+)\s+(\w+)(?:\s+(.+))?$/.exec(row);
    const source = match?.[1] as AttributeCondition['source'] | undefined;
    const operator = match?.[3] as AttributeCondition['operator'] | undefined;
    if (!match || !source || !SOURCES.includes(source) || !operator || !OPERATORS.includes(operator)) {
      return { conditions: [], error: `Line ${index + 1}: write source.key operator values, e.g. subject.department equals finance.` };
    }
    const values = match[4] ? list(match[4]) : [];
    if (!operator.endsWith('exists') && values.length === 0) {
      return { conditions: [], error: `Line ${index + 1}: ${operator} needs at least one value.` };
    }
    conditions.push({ source, key: match[2], operator, values });
  }
  return { conditions, error: rows.length ? null : 'Add at least one condition.' };
}

export function formatConditions(conditions: AttributeCondition[]): string {
  return conditions.map((c) => `${c.source}.${c.key} ${c.operator}${c.values.length ? ' ' + c.values.join(', ') : ''}`).join('\n');
}

/** `key=value` per line, for the evaluation context. */
export function parseContext(text: string): Record<string, string> {
  const context: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf('=');
    if (eq > 0) {
      context[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }
  return context;
}

/** One-line summary of what a policy checks. */
export function describePolicy(policy: AuthzPolicy, names: { policies: Map<string, string>; groups: Map<string, string> }): string {
  const d = policy.definition;
  const prefix = policy.logic === 'negative' ? 'NOT ' : '';
  switch (policy.type) {
    case 'role':
      return `${prefix}${d.requireAllRoles ? 'all of' : 'any of'} ${d.roles.join(', ')}`;
    case 'user':
      return `${prefix}${d.users.length} user(s)`;
    case 'group':
      return `${prefix}${d.groups.map((g) => names.groups.get(g) ?? g).join(', ')}`;
    case 'client':
      return `${prefix}client ${d.clients.join(', ')}`;
    case 'time': {
      const parts = [];
      if (d.notBefore) parts.push(`from ${new Date(d.notBefore).toLocaleString()}`);
      if (d.notOnOrAfter) parts.push(`until ${new Date(d.notOnOrAfter).toLocaleString()}`);
      if (d.hourFrom !== null && d.hourTo !== null) parts.push(`${d.hourFrom}:00-${d.hourTo}:00 UTC`);
      return prefix + parts.join(', ');
    }
    case 'attribute':
      return prefix + formatConditions(d.conditions).replace(/\n/g, '; ');
    case 'aggregate':
      return `${prefix}${d.strategy}: ${d.policies.map((p) => names.policies.get(p) ?? '(deleted)').join(', ')}`;
  }
}

/** What a permission applies to, in words. */
export function describeTarget(permission: AuthzPermission, resources: Map<string, AuthzResource>): string {
  const target = permission.resourceType
    ? `type ${permission.resourceType}`
    : permission.resources.length
      ? permission.resources.map((r) => resources.get(r)?.name ?? '(deleted)').join(', ')
      : 'any resource';
  return permission.scopes.length ? `${target} · ${permission.scopes.join(', ')}` : `${target} · all scopes`;
}

/** Converts a datetime-local value to ISO (UTC); empty stays null. */
export function toIso(local: string): string | null {
  return local ? new Date(local).toISOString() : null;
}
