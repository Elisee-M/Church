"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Mail, Phone, Search, X } from "lucide-react";
import { toast } from "sonner";
import { reviewRegistrationAction } from "@/lib/actions/registration";
import { formatDateTime } from "@/lib/utils";
import { Field } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type RegistrationRequestRow = {
  id: string;
  full_name: string;
  phone: string;
  email?: string | null;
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
  const [approval, setApproval] = React.useState<RegistrationRequestRow | null>(null);
  const [approvalEmail, setApprovalEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const needle = searchQuery.trim().toLowerCase();
  const matchesRequest = (request: RegistrationRequestRow) => {
    if (!needle) return true;
    return [request.full_name, request.email ?? "", request.phone, request.status]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  };
  const pending = requests.filter(
    (request) => request.status === "pending" && matchesRequest(request),
  );
  const reviewed = requests.filter(
    (request) => request.status !== "pending" && matchesRequest(request),
  );

  const review = async (
    request: RegistrationRequestRow,
    decision: "approved" | "rejected",
    defaultPassword?: string,
    email?: string,
  ) => {
    try {
      const result = await reviewRegistrationAction(request.id, decision, defaultPassword, email);
      if (!result.ok) {
        toast.error("Could not review this request", { description: result.message });
        return false;
      }
      toast.success(decision === "approved" ? "Account created" : "Registration rejected", {
        description:
          decision === "approved"
            ? `${request.full_name} can sign in with the default password and change it later. Assign a workspace role from Users if needed.`
            : `${request.full_name}'s request was marked as rejected.`,
      });
      router.refresh();
      return true;
    } catch (error) {
      toast.error("Could not review this request", {
        description: error instanceof Error ? error.message : undefined,
      });
      return false;
    }
  };

  const closeApproval = () => {
    setApproval(null);
    setApprovalEmail("");
    setPassword("");
  };

  const confirmApproval = async () => {
    if (!approval) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(approvalEmail.trim())) {
      toast.error("Email required", {
        description: "Enter a valid email address for the new account.",
      });
      return;
    }
    if (password.length < 8) {
      toast.error("Password too short", {
        description: "Set a default password with at least 8 characters.",
      });
      return;
    }
    setSubmitting(true);
    try {
      const done = await review(approval, "approved", password, approvalEmail.trim());
      if (done) closeApproval();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-[-0.02em]">
              Waiting for review
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Check the name, email and phone number before confirming.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto sm:max-w-[260px]">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search name, email or phone…"
                className="h-9 rounded-input bg-background pl-12 text-sm"
              />
            </div>
            <Badge variant="warning">{pending.length} pending</Badge>
          </div>
        </div>

        {pending.length === 0 ? (
          <div className="rounded-card bg-surface px-6 py-12 text-center">
            <p className="font-display text-lg font-semibold">
              {needle ? "No matches" : "No requests waiting"}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {needle
                ? "Try a different name, email or phone."
                : "New registrations will appear here."}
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
                      <Mail className="size-4" /> {request.email || "No email provided"}
                    </p>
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
                    onClick={() => {
                      setApproval(request);
                      setApprovalEmail(request.email ?? "");
                    }}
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
                {!request.email && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    No email was saved with this request; enter one when confirming.
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-[-0.02em]">Reviewed</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              A record of requests that were confirmed or rejected.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto sm:max-w-[260px]">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search name, email or phone…"
                className="h-9 rounded-input bg-background pl-12 text-sm"
              />
            </div>
            <Badge variant="neutral">{reviewed.length} reviewed</Badge>
          </div>
        </div>

        {reviewed.length === 0 ? (
          <div className="rounded-card bg-surface px-6 py-10 text-center text-sm text-muted-foreground">
            {needle ? "No reviewed requests match this search." : "Nothing has been reviewed yet."}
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
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[request.email, request.phone].filter(Boolean).join(" · ")}
                  </p>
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

      <Dialog
        open={Boolean(approval)}
        onOpenChange={(open) => {
          if (!open) closeApproval();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set a default password</DialogTitle>
            <DialogDescription>
              A login account will be created for {approval?.full_name} using{" "}
              {approval?.email}. Share this password with them; they can change it after
              signing in. Assign a workspace role from Users if they need one.
            </DialogDescription>
          </DialogHeader>
          <Field
            label="Account email"
            htmlFor="approval-email"
            hint="Used for the new login. Prefilled when the request has one."
          >
            <Input
              id="approval-email"
              type="email"
              autoComplete="email"
              placeholder="user@example.com"
              value={approvalEmail}
              onChange={(event) => setApprovalEmail(event.target.value)}
            />
          </Field>
          <Field
            label="Default password"
            htmlFor="approval-password"
            hint="At least 8 characters."
          >
            <Input
              id="approval-password"
              type="password"
              autoComplete="new-password"
              placeholder="Enter a default password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={closeApproval}>
              Cancel
            </Button>
            <Button onClick={() => void confirmApproval()} disabled={submitting}>
              {submitting && <Loader2 className="size-4 animate-spin" />}
              Confirm and create account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
