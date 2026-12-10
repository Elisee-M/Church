import type { Database } from "@/types";
import { readActiveOrgCookie } from "@/lib/organizations/cookie";

const CACHE_PREFIX = "genzura-db:";

/**
 * Keep the last workspace snapshot in session storage so a page reload can
 * paint immediately while fresh data is fetched in the background. The cache
 * is per organization and is cleared on sign-out.
 */
export function readCachedDatabase(): Database | null {
  if (typeof window === "undefined") return null;
  try {
    const organizationId = readActiveOrgCookie();
    if (!organizationId) return null;
    const raw = window.sessionStorage.getItem(`${CACHE_PREFIX}${organizationId}`);
    return raw ? (JSON.parse(raw) as Database) : null;
  } catch {
    return null;
  }
}

export function writeCachedDatabase(database: Database) {
  if (typeof window === "undefined") return;
  try {
    const organizationId = readActiveOrgCookie();
    if (!organizationId) return;
    window.sessionStorage.setItem(`${CACHE_PREFIX}${organizationId}`, JSON.stringify(database));
  } catch {
    // Storage can be full or disabled; the app still works without the cache.
  }
}

export function clearCachedDatabases() {
  if (typeof window === "undefined") return;
  try {
    for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = window.sessionStorage.key(index);
      if (key?.startsWith(CACHE_PREFIX)) window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore unavailable storage.
  }
}
