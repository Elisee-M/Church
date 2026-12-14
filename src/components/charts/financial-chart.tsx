"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MonthlyFinancialPoint } from "@/types";
import { ChartTooltip } from "./chart-tooltip";

const NAMES = { expected: "Expected", collected: "Collected", expenses: "Expenses" };

/** Compact axis labels that scale to the actual data instead of always using millions. */
function formatAxisValue(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1)}M`;
  }
  if (abs >= 1_000) {
    return `${(value / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}k`;
  }
  return `${value}`;
}

export function FinancialChart({ data, height = 280 }: { data: MonthlyFinancialPoint[]; height?: number }) {
  return (
    <div className="w-full">
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-5">
        {[
          { label: "Expected", color: "var(--primary-soft)" },
          { label: "Collected", color: "var(--primary)" },
          { label: "Expenses", color: "var(--primary-mid)" },
        ].map((item) => (
          <span key={item.label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className="size-2 rounded-[3px]"
              style={{
                backgroundColor: item.color,
                outline: item.label === "Expected" ? "1px solid var(--input)" : undefined,
              }}
            />
            {item.label}
          </span>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={data} margin={{ top: 4, right: 12, left: -14, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 10.5 }}
            dy={8}
          />
          <YAxis
            tickFormatter={formatAxisValue}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 10.5 }}
            width={46}
          />
          <Tooltip
            content={<ChartTooltip nameMap={NAMES} />}
            cursor={{ fill: "var(--muted)", opacity: 0.45 }}
          />
          <Bar dataKey="expected" fill="var(--primary-soft)" radius={[4, 4, 0, 0]} barSize={13} />
          <Bar dataKey="collected" fill="var(--primary)" radius={[4, 4, 0, 0]} barSize={13} />
          <Line
            type="monotone"
            dataKey="expenses"
            stroke="var(--primary-mid)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3, strokeWidth: 0 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
