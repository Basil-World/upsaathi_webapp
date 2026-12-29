import { AlertTriangle, Bell, Pill, Radio } from "lucide-react";

const LOOK: Record<string, { Icon: typeof Bell; color: string; soft: string }> = {
  fall_detection: { Icon: AlertTriangle, color: "#B91C1C", soft: "#FEE2E2" },
  medicine: { Icon: Pill, color: "#005999", soft: "#E0F2FE" },
  reminder: { Icon: Bell, color: "#047857", soft: "#D1FAE5" },
};
const CRY = { Icon: Radio, color: "#C2410C", soft: "#FFEDD5" };

export const alertLook = (type: string) => LOOK[type] ?? CRY;

/** The picture of a cry, fall or reminder, the same on every notification card. */
export function AlertIcon({ type, live }: { type: string; live?: boolean }) {
  const { Icon, color, soft } = alertLook(type);
  return (
    <span aria-hidden style={{ width: "48px", height: "48px", borderRadius: "16px", display: "grid", placeItems: "center", flexShrink: 0, backgroundColor: live ? color : soft, color: live ? "#fff" : color }}>
      <Icon size={24} style={live ? { animation: "pulse 1s infinite" } : undefined} />
    </span>
  );
}
