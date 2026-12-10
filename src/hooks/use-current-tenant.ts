"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { useDatabase } from "./use-database";

export function useCurrentUserId() {
  const [userId, setUserId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  return userId;
}

export function useCurrentTenantId() {
  const db = useDatabase();
  const userId = useCurrentUserId();

  return React.useMemo(() => {
    if (!userId) return "";
    // `db.tenants` is already scoped to the active organization, so this only
    // finds the tenant record linked to the signed-in user in that workspace.
    return db.tenants.find((item) => item.linkedUserId === userId)?.id ?? "";
  }, [db, userId]);
}
