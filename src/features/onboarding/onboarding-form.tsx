"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { createOrganizationAction } from "@/lib/actions/organizations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function OnboardingForm() {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    if (!name) {
      toast.error("Organization name is required");
      return;
    }

    setPending(true);
    try {
      const result = await createOrganizationAction({
        name,
        legalName: String(form.get("legalName") ?? "").trim() || undefined,
        email: String(form.get("email") ?? "").trim() || undefined,
        phone: String(form.get("phone") ?? "").trim() || undefined,
        address: String(form.get("address") ?? "").trim() || undefined,
      });
      if (!result.ok) {
        toast.error("Could not create workspace", { description: result.message });
        return;
      }
      toast.success("Workspace created");
      router.replace("/admin/dashboard");
      router.refresh();
    } catch (error) {
      toast.error("Could not create workspace", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="name">Organization name</Label>
        <Input id="name" name="name" placeholder="Acme Properties" required autoFocus />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="legalName">Legal name (optional)</Label>
        <Input id="legalName" name="legalName" placeholder="Acme Properties Ltd" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="email">Billing email (optional)</Label>
          <Input id="email" name="email" type="email" placeholder="billing@example.com" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone (optional)</Label>
          <Input id="phone" name="phone" placeholder="+255 ..." />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="address">Address (optional)</Label>
        <Input id="address" name="address" placeholder="Street, city" />
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? (
          <>
            <Loader2 className="size-4 animate-spin" /> Creating workspace
          </>
        ) : (
          "Create workspace"
        )}
      </Button>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        You will be the administrator of this organization and can invite staff and tenants afterwards.
      </p>
    </form>
  );
}
