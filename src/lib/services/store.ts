"use client";

import type { Database } from "@/types";
import { emptyDatabase, fetchDatabaseFromSupabase } from "@/lib/data/supabase-db";
import {
  clearCachedDatabases,
  readCachedDatabase,
  writeCachedDatabase,
} from "./database-cache";

const cached = readCachedDatabase();
const serverDatabase = emptyDatabase();

let database: Database = cached ?? emptyDatabase();
let cacheHydrated = Boolean(cached);
let loaded = false;
let started = false;
let generation = 0;
let refreshQueued = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function getDatabase(): Database {
  return database;
}

export function getServerDatabase(): Database {
  // A stable server snapshot avoids re-render loops during hydration.
  return serverDatabase;
}

export function subscribeToDatabase(listener: () => void) {
  listeners.add(listener);
  ensureDatabaseLoaded();
  return () => {
    listeners.delete(listener);
  };
}

/** Start the first load (or background revalidation) exactly once. */
export function ensureDatabaseLoaded() {
  if (typeof window === "undefined" || started) return;
  started = true;
  refreshDatabase();
}

/**
 * Fetch the workspace in the background. Callers do not wait for the network
 * round trip: subscribers re-render when the new snapshot arrives. This keeps
 * buttons responsive after a write instead of blocking on a full reload.
 */
export function refreshDatabase() {
  if (typeof window === "undefined") return;
  if (loading) {
    refreshQueued = true;
    return;
  }

  const runGeneration = generation;
  loading = (async () => {
    try {
      const next = await fetchDatabaseFromSupabase();
      if (runGeneration !== generation) return;
      database = next;
      loaded = true;
      cacheHydrated = false;
      writeCachedDatabase(next);
    } catch (error) {
      console.error("[store] Failed to load database from Supabase", error);
      // Keep the cached or previous snapshot on error; the UI can still render.
    } finally {
      if (runGeneration === generation) {
        loading = null;
        notify();
        if (refreshQueued) {
          refreshQueued = false;
          refreshDatabase();
        }
      }
    }
  })();
}

/** Clear both the persisted and in-memory workspace snapshots. */
export function resetDatabaseCache() {
  generation += 1;
  loading = null;
  refreshQueued = false;
  clearCachedDatabases();
  database = emptyDatabase();
  cacheHydrated = false;
  loaded = false;
  started = false;
  notify();
}

/** Compatibility shim: no-op. Data is re-fetched from Supabase. */
export function mutateDatabase(mutator: (draft: Database) => void) {
  void mutator;
  // Legacy in-memory mutations are no longer the source of truth.
  // Call refreshDatabase() after performing real Supabase mutations.
  refreshDatabase();
}

/** Compatibility: triggers a refetch from Supabase. */
export function resetDatabase() {
  refreshDatabase();
}

export function newId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0")}`;
}

export function isDatabaseLoaded() {
  return loaded || cacheHydrated;
}
