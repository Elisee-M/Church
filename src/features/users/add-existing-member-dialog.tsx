"use client";

import * as React from "react";
import { Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { SystemUserRole } from "@/types";
import { addExistingMember } from "@/lib/services";
import { Field } from "@/components/shared/form-field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ROLES: SystemUserRole[] = [
  "Administrator",
  "Accountant",
  "Property Manager",
  "Viewer",
  "Tenant",
];

export function AddExistingMemberDialog({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<SystemUserRole>("Property Manager");
  const [submitting, setSubmitting] = React.useState(false);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await addExistingMember(email.trim(), role);
      toast.success("Member added", {
        description: `${email.trim()} now has access to this workspace as ${role}. Their other organizations were not changed.`,
      });
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add this member.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary dark:bg-white/[0.06] dark:text-foreground">
              <Link2 className="size-4" />
            </span>
            <div>
              <DialogTitle>Add an existing account</DialogTitle>
              <DialogDescription>
                Give someone who already has a Genzura account access to this organization.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <Field
            label="Account email"
            htmlFor="existing-member-email"
            hint="Use the email they already sign in with. A new invitation is not sent."
          >
            <Input
              id="existing-member-email"
              type="email"
              required
              autoFocus
              placeholder="name@genzura.rw"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>

          <Field label="Role in this organization">
            <Select value={role} onValueChange={(value) => setRole(value as SystemUserRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-[10.5px] leading-relaxed text-muted-foreground">
            Their role and data in other organizations stay the same. They can switch workspaces
            from the organization menu after signing in.
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !email.trim()}>
              {submitting && <Loader2 className="size-4 animate-spin" />}
              Add to workspace
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
