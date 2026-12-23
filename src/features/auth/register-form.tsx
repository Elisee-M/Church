"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2, Mail, Phone, UserRound } from "lucide-react";
import { submitRegistrationAction } from "@/lib/actions/registration";
import { Field } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function RegisterForm() {
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await submitRegistrationAction({ fullName, email, phone });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSubmitted(true);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not send your registration. Please try again.",
      );
    } finally {
      setPending(false);
    }
  };

  if (submitted) {
    return (
      <div className="rounded-card bg-surface p-6 md:p-8">
        <h1 className="font-display text-[32px] font-bold leading-tight tracking-[-0.03em]">
          Request received
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          A superadmin will review your registration and confirm it. You will be contacted on{" "}
          <span className="font-medium text-foreground">{phone}</span>.
        </p>
        <Button asChild variant="outline" className="mt-6 w-full">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-card bg-surface p-6 md:p-8">
      <h1 className="font-display text-[32px] font-bold leading-tight tracking-[-0.03em]">
        Register
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Send your name and phone number. A superadmin will check the request and confirm it before
        access is given.
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
        <Field label="Full name" htmlFor="register-name">
          <div className="relative">
            <UserRound className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="register-name"
              autoComplete="name"
              placeholder="e.g. Diane Mukamana"
              className="pl-12"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
            />
          </div>
        </Field>

        <Field
          label="Email address"
          htmlFor="register-email"
          hint="The superadmin will create your login with this email."
        >
          <div className="relative">
            <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="pl-12"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
        </Field>

        <Field
          label="Phone number"
          htmlFor="register-phone"
          hint="Use the number the superadmin can reach you on."
        >
          <div className="relative">
            <Phone className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="register-phone"
              type="tel"
              autoComplete="tel"
              placeholder="078 000 0000"
              className="pl-12"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </div>
        </Field>

        {error && (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm leading-6 text-danger-ink">
            {error}
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          Send registration
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
