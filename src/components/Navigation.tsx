"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, Cpu, Gamepad2, Home } from "lucide-react";

const NAV_ITEMS = [
  { name: "Home", href: "/", icon: Home },
  { name: "Play", href: "/play", icon: Gamepad2 },
  { name: "Reminders", href: "/reminders", icon: Clock },
  { name: "Devices", href: "/devices", icon: Cpu },
];

export default function Navigation() {
  const pathname = usePathname();
  const active = NAV_ITEMS.findIndex((i) => (i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)));

  return (
    <div style={{ position: "fixed", bottom: "calc(16px + env(safe-area-inset-bottom))", left: 0, right: 0, display: "flex", justifyContent: "center", zIndex: 1000, pointerEvents: "none" }}>
      <nav
        className="glass"
        style={{
          position: "relative",
          pointerEvents: "auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "4px",
          borderRadius: "999px",
          width: "92%",
          maxWidth: "420px",
        }}
      >
        <span aria-hidden className="lens" style={{ width: `calc((100% - 8px) / ${NAV_ITEMS.length})`, transform: `translateX(${Math.max(0, active) * 100}%)`, opacity: active < 0 ? 0 : 1 }} />
        {NAV_ITEMS.map((item, i) => {
          const Icon = item.icon;
          const isActive = i === active;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              style={{
                position: "relative",
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "2px",
                padding: "7px 2px 6px",
                borderRadius: "999px",
                color: isActive ? "#004E87" : "#3F4E5C",
                fontSize: "0.82rem",
                fontWeight: isActive ? 700 : 600,
                textDecoration: "none",
              }}
            >
              <Icon size={22} strokeWidth={isActive ? 2.5 : 2} />
              {item.name}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
