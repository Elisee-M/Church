"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export function ListSearchInput({
  value,
  onChange,
  placeholder,
  className = "relative w-full sm:w-auto sm:max-w-[200px]",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-9 rounded-input bg-background pl-12 text-sm"
      />
    </div>
  );
}
