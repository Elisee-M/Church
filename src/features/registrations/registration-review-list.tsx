"use client";

import { useRouter } from "next/navigation";
import { Check, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { reviewRegistrationAction } from "@/lib/actions/registration";
import { formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export type RegistrationRequestRow = {
  id: string;
  full_name: string;
  phone: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  reviewed_at: string | null;
};

export function RegistrationReviewList({
  requests,
}: {
  requests: RegistrationRequestRow[];
}) {
  const router = useRouter();
  const pending = requests.filter((request) => request.status === "pending");
  const reviewed = requests.filter((request) => request.status !== "pending");

  const review = async (request: RegistrationRequestRow, decision: "approved" | "rejected") => {
    try {
      const result = await reviewRegistrationAction(request.id, decision);
      if (!result.ok) {
        toast.error("Could not review this request", { description: result.message });
        return;
      }
      toast.success(decision === "approved" ? "Registration confirmed" : "Registration rejected", {
        description:
          decision === "approved"
            ? `${request.full_name} can now be contacted or added to a workspace.`
            : `${request.full_name}'s request was marked as rejected.`,
      });
      router.refresh();
    } catch (error) {
      toast.error(
        "Could not review this request",
        { description: error instanceof Error ? error.message : undefined },
      );
    }
  };

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-[-0.02em]">
              Waiting for review
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Check the name and phone number before confirming.
            </p>
          </div>
          <Badge variant="warning">{pending.length} pending</Badge>
        </div>

        {pending.length === 0 ? (
          <div className="rounded-card bg-surface px-6 py-12 text-center">
            <p className="font-display text-lg font-semibold">No requests waiting</p>
            <p className="mt-2 text-sm text-muted-foreground">
              New registrations will appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {pending.map((request) => (
              <article key={request.id} className="rounded-card bg-surface p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-lg font-semibold">
                      {request.full_name}
                    </h3>
                    <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                      <Phone className="size-4" /> {request.phone}
                    </p>
                  </div>
                  <Badge variant="warning">Pending</Badge>
                </div>
                <p className="mt-4 text-xs text-muted-foreground">
                  Requested {formatDateTime(request.created_at)}
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void review(request, "approved")}
                  >
                    <Check className="size-4" /> Confirm
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-danger-ink"
                    onClick={() => void review(request, "rejected")}
                  >
                    <X className="size-4" /> Reject
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-[-0.02em]">Reviewed</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              A record of requests that were confirmed or rejected.
            </p>
          </div>
          <Badge variant="neutral">{reviewed.length} reviewed</Badge>
        </div>

        {reviewed.length === 0 ? (
          <div className="rounded-card bg-surface px-6 py-10 text-center text-sm text-muted-foreground">
            Nothing has been reviewed yet.
          </div>
        ) : (
          <div className="divide-y divide-border/60 rounded-card bg-surface px-6">
            {reviewed.map((request) => (
              <div
                key={request.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div>
                  <p className="text-sm font-medium">{request.full_name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{request.phone}</p>
                </div>
                <div className="flex items-center gap-3">
                  {request.reviewed_at && (
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(request.reviewed_at)}
                    </span>
                  )}
                  <Badge variant={request.status === "approved" ? "success" : "danger"}>
                    {request.status === "approved" ? "Confirmed" : "Rejected"}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
