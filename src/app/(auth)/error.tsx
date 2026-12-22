"use client";

import * as React from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AuthError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="w-full rounded-card bg-surface p-6 md:p-8">
      <h1 className="font-display text-[28px] font-bold leading-tight tracking-[-0.03em]">
        This page could not be loaded
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Please try again. If you were signing in or registering, your request was not completed.
      </p>
      {error.digest && (
        <p className="mt-4 rounded-lg bg-background px-3 py-2 font-mono text-xs text-muted-foreground">
          Reference: {error.digest}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => reset()}>
          <RefreshCw className="size-3.5" /> Try again
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    </div>
  );
}
