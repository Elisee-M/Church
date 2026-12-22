"use client";

import * as React from "react";
import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    // Keep the full error in the browser console; the digest is what the
    // server log uses to find the matching server-side stack trace.
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-card bg-surface p-6 md:p-8">
        <span className="flex size-10 items-center justify-center rounded-full bg-warning-soft text-warning-ink">
          <TriangleAlert className="size-5" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-semibold tracking-[-0.02em]">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          This page could not be loaded. Try again; if the problem continues, give the reference
          below to your administrator.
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
            <Link href="/">Go home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
