import { InjectionToken } from '@angular/core';

/**
 * Settings read at start-up from /config.json so one build can run in every environment
 * (the Docker image rewrites the file from environment variables).
 */
export interface RuntimeConfig {
  /** Realm issuer, e.g. http://localhost:8080/tenants/platform/realms/master */
  issuer: string;
  /** Public OIDC client id registered in that realm. */
  clientId: string;
  /** Base URL of the management API; empty means same origin (reverse proxy). */
  apiBaseUrl: string;
}

export const RUNTIME_CONFIG = new InjectionToken<RuntimeConfig>('RUNTIME_CONFIG');

export async function loadRuntimeConfig(url = 'config.json'): Promise<RuntimeConfig> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Could not load ${url} (${response.status}).`);
  }
  const config = (await response.json()) as Partial<RuntimeConfig>;
  if (!config.issuer || !config.clientId) {
    throw new Error(`${url} must define issuer and clientId.`);
  }
  return { issuer: config.issuer.replace(/\/$/, ''), clientId: config.clientId, apiBaseUrl: (config.apiBaseUrl ?? '').replace(/\/$/, '') };
}
