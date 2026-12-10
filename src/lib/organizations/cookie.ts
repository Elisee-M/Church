import { ACTIVE_ORG_COOKIE, ACTIVE_ORG_COOKIE_MAX_AGE } from "./constants";

/** Read the active organization from the browser cookie. Safe during SSR. */
export function readActiveOrgCookie(): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${ACTIVE_ORG_COOKIE}=`;
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (!match) return null;
  const value = decodeURIComponent(match.slice(prefix.length));
  return value || null;
}

/** Persist the active organization in the browser cookie. */
export function writeActiveOrgCookie(organizationId: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${ACTIVE_ORG_COOKIE}=${encodeURIComponent(organizationId)}; path=/; max-age=${ACTIVE_ORG_COOKIE_MAX_AGE}; samesite=lax`;
}

/** Remove the active organization cookie (used on sign out). */
export function clearActiveOrgCookie() {
  if (typeof document === "undefined") return;
  document.cookie = `${ACTIVE_ORG_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
