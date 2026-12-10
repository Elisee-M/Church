"use client";

import * as React from "react";
import type { Database } from "@/types";
import {
  ensureDatabaseLoaded,
  getDatabase,
  getServerDatabase,
  isDatabaseLoaded,
  subscribeToDatabase,
} from "@/lib/services/store";

export function useDatabase(): Database {
  const db = React.useSyncExternalStore(
    subscribeToDatabase,
    getDatabase,
    getServerDatabase,
  );
  React.useEffect(() => {
    ensureDatabaseLoaded();
  }, []);
  return db;
}

/**
 * Ready when a workspace snapshot is available (fresh or cached), to drive
 * skeleton states. Uses the external store so hydration matches the server.
 */
export function usePageReady() {
  return React.useSyncExternalStore(subscribeToDatabase, isDatabaseLoaded, () => false);
}

export function useMediaQuery(query: string) {
  const subscribe = React.useCallback(
    (callback: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", callback);
      return () => media.removeEventListener("change", callback);
    },
    [query],
  );
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function useCopyToClipboard() {
  const [copied, setCopied] = React.useState<string | null>(null);

  const copy = React.useCallback(async (value: string, label?: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label ?? value);
      window.setTimeout(() => setCopied(null), 1800);
      return true;
    } catch {
      return false;
    }
  }, []);

  return { copied, copy };
}
