/**
 * Settings (storage.local) and the host permissions they need.
 *
 * The backend URL is set on the options page. Firefox lets users withhold host
 * permissions, and a backend outside the manifest's list needs one granted at
 * runtime: `missingOrigins` says which are missing, and `requestOrigins` asks for
 * them (it must be called from a click).
 */
import { browser } from 'wxt/browser';
import { storage } from 'wxt/utils/storage';

import { DEFAULT_BACKEND_URL, EDGE_MATCH } from './constants';

export const backendUrlSetting = storage.defineItem<string>('local:backendUrl', {
  fallback: DEFAULT_BACKEND_URL,
});

/** The backend URL as stored: http(s), no trailing slash. Throws if `input` is not one. */
export function normaliseBackendUrl(input: string): string {
  const parsed = new URL(input.trim());
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('The URL must start with https:// or http://');
  }
  return (parsed.origin + parsed.pathname).replace(/\/+$/, '');
}

/** Match pattern of the origin of `url`, e.g. https://host/* */
export function originPattern(url: string): string {
  return `${new URL(url).origin}/*`;
}

/** Origins the extension needs to read Edge and to call the backend at `backendUrl`. */
export function requiredOrigins(backendUrl: string): string[] {
  return [EDGE_MATCH, originPattern(backendUrl)];
}

/** Those of `origins` the extension may not access yet. */
export async function missingOrigins(origins: string[]): Promise<string[]> {
  const missing: string[] = [];
  for (const origin of origins) {
    if (!(await browser.permissions.contains({ origins: [origin] }))) missing.push(origin);
  }
  return missing;
}

/** Ask the user for `origins`; resolves to whether they were granted. Call it from a click. */
export function requestOrigins(origins: string[]): Promise<boolean> {
  return browser.permissions.request({ origins });
}
