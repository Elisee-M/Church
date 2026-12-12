"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { writeActiveOrgCookie } from "@/lib/organizations/cookie";
import { Button, type ButtonProps } from "@/components/ui/button";

export function OpenOrganizationButton({
  organizationId,
  href,
  children,
  ...props
}: ButtonProps & {
  organizationId: string;
  href: string;
}) {
  const [opening, setOpening] = React.useState(false);

  return (
    <Button
      {...props}
      disabled={opening || props.disabled}
      onClick={() => {
        setOpening(true);
        writeActiveOrgCookie(organizationId);
        window.location.assign(href);
      }}
    >
      {opening && <Loader2 className="size-4 animate-spin" />}
      {children}
    </Button>
  );
}
