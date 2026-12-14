"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-pill text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "bg-primary-soft text-accent-foreground hover:bg-primary-soft/80",
        outline:
          "border border-border bg-background text-foreground hover:bg-surface hover:text-foreground",
        ghost: "text-foreground hover:bg-surface hover:text-foreground",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        success: "bg-success text-success-foreground hover:bg-success/90",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-6 py-2",
        sm: "h-9 px-4 text-sm",
        lg: "h-12 px-8 text-base",
        icon: "size-11",
        "icon-sm": "size-9",
        "icon-xs": "size-8 [&_svg]:size-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

function Button({
  className,
  variant,
  size,
  asChild = false,
  onClick,
  children,
  disabled,
  type,
  ...props
}: ButtonProps) {
  const { pending: formPending } = useFormStatus();
  const [clickPending, setClickPending] = React.useState(false);
  const submitPending = type === "submit" && formPending;
  const pending = clickPending || submitPending;

  const handleClick = React.useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (pending) {
        event.preventDefault();
        return;
      }
      const result = onClick?.(event);
      if (result && typeof (result as Promise<unknown>).then === "function") {
        setClickPending(true);
        void Promise.resolve(result)
          .catch(() => undefined)
          .finally(() => setClickPending(false));
      }
    },
    [onClick, pending],
  );

  const Comp = asChild ? Slot : "button";
  const content = asChild ? (
    children
  ) : (
    <>
      {clickPending && <Loader2 className="size-4 animate-spin" />}
      {children}
    </>
  );

  return (
    <Comp
      className={cn(
        buttonVariants({ variant, size, className }),
        asChild && pending && "pointer-events-none opacity-60",
      )}
      {...props}
      type={asChild ? undefined : type}
      disabled={asChild ? undefined : disabled || pending}
      aria-disabled={asChild && pending ? true : undefined}
      onClick={handleClick}
    >
      {content}
    </Comp>
  );
}

export { Button, buttonVariants };
