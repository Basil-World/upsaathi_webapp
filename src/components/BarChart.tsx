"use client"; // uses the shared styles from ui.tsx, which only exist in the browser

import { colors } from "@/components/ui";

export const CRY_COLOR = "#EA580C";
export const FALL_COLOR = "#DC2626";

/** Simple column chart. `large` also writes the number on each column. */
export function BarChart({ bars, color, max, large, summary }: {
  bars: { key: string | number; label: string; value: number }[];
  color: string;
  max: number;
  large?: boolean;
  summary: string; // read out by screen readers in place of the drawing
}) {
  const height = large ? 110 : 56;
  return (
    <div role="img" aria-label={summary} style={{ display: "flex", marginTop: "10px" }}>
      {bars.map((b) => (
        <div key={b.key} style={{ flex: 1, minWidth: 0, textAlign: "center", fontSize: large ? "0.75rem" : "0.7rem", color: colors.muted }}>
          <div style={{ height: `${height + (large ? 20 : 0)}px`, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center" }}>
            {large && b.value > 0 && <span style={{ fontWeight: 700, color: "var(--text-main)" }}>{b.value}</span>}
            <div
              style={{
                width: large ? "20px" : "11px",
                height: b.value > 0 ? `${Math.max(4, (b.value / Math.max(1, max)) * height)}px` : "2px",
                backgroundColor: b.value > 0 ? color : colors.border,
                borderRadius: b.value > 0 ? "4px 4px 0 0" : 0,
              }}
            />
          </div>
          <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: "3px" }}>{b.label}</div>
        </div>
      ))}
    </div>
  );
}
