"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, Cpu, Gamepad2, Home } from "lucide-react";

const NAV_ITEMS = [
  { name: "Home", href: "/", icon: Home, color: "#4F46E5", bg: "#EEF2FF" },
  { name: "Play", href: "/play", icon: Gamepad2, color: "#C2410C", bg: "#FFEDD5" },
  { name: "Reminders", href: "/reminders", icon: Clock, color: "#059669", bg: "#ECFDF5" },
  { name: "Devices", href: "/devices", icon: Cpu, color: "#0284C7", bg: "#F0F9FF" },
];

export default function Navigation() {
  const pathname = usePathname();

  return (
    <div style={{ position: "fixed", bottom: "24px", left: 0, right: 0, display: "flex", justifyContent: "center", zIndex: 1000, pointerEvents: "none" }}>
      <nav
        style={{
          pointerEvents: "auto",
          backgroundColor: "white",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          borderRadius: "32px",
          width: "92%",
          maxWidth: "420px",
          boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)",
        }}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                padding: isActive ? "10px 14px" : "10px",
                borderRadius: "24px",
                backgroundColor: isActive ? item.bg : "transparent",
                color: isActive ? item.color : "#64748B",
                textDecoration: "none",
                transition: "all 0.25s ease",
              }}
            >
              <Icon size={22} strokeWidth={isActive ? 2.5 : 2} />
              {isActive && <span style={{ fontWeight: 700, fontSize: "0.85rem" }}>{item.name}</span>}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
