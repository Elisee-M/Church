"use client";

import { Printer } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

export function PrintButton({ children = "Print", onClick, ...props }: ButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) window.print();
      }}
    >
      <Printer className="size-4" />
      {children}
    </Button>
  );
}
