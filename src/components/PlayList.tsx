"use client"; // uses the shared styles from ui.tsx, which only exist in the browser

import { MessageCircle, Moon, PersonStanding } from "lucide-react";
import { cardStyle } from "@/components/ui";

const ITEMS = [
  { title: "Move with Penguin", text: "Short movement games to do together", icon: PersonStanding, color: "#1D5FB8", bg: "#E4F0FF" },
  { title: "Speech practice", text: "Say sounds and words with Penguin", icon: MessageCircle, color: "#B93A1E", bg: "#FFE6DC" },
  { title: "Bedtime stories", text: "Calm stories, read by the teddy", icon: Moon, color: "#4B3F8F", bg: "#E6E3FA" },
];

/** The games, speech practice and stories. All still to come, so none of them opens yet. */
export function PlayList() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {ITEMS.map(({ title, text, icon: Icon, color, bg }) => (
        <div key={title} style={{ ...cardStyle, padding: "12px 14px", display: "flex", alignItems: "center", gap: "13px" }}>
          <div style={{ width: "52px", height: "52px", borderRadius: "16px", backgroundColor: bg, color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Icon size={26} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700 }}>{title}</div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{text}</div>
          </div>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, padding: "5px 11px", borderRadius: "999px", backgroundColor: bg, color }}>Soon</span>
        </div>
      ))}
    </div>
  );
}
