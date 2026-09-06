"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Bell, User, Clock, CheckSquare } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export default function Navigation() {
  const pathname = usePathname();
  const { t } = useLanguage();

  // Hide general nav on speech-therapy page (it has its own game nav)
  if (pathname === "/speech-therapy") return null;

  const navItems = [
    { name: t('nav.home') || "Home", href: "/", icon: Home, color: "#8B5CF6", bg: "#EDE9FE" }, 
    { name: t('nav.reminders') || "Reminders", href: "/reminders", icon: Clock, color: "#EC4899", bg: "#FCE7F3" },
    { name: t('nav.alerts') || "Alerts", href: "/alerts", icon: Bell, color: "#EAB308", bg: "#FEF9C3" }, 
    { name: "Profile", href: "/profile", icon: User, color: "#14B8A6", bg: "#CCFBF1" }, 
  ];

  return (
    <>
      <div style={{ position: "fixed", bottom: "30px", left: 0, right: 0, display: "flex", justifyContent: "center", zIndex: 1000 }}>
        <nav style={{
          backgroundColor: "white",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 16px",
          borderRadius: "32px",
          width: "90%",
          maxWidth: "400px",
          boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)"
        }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  padding: isActive ? "10px 16px" : "10px",
                  borderRadius: "24px",
                  backgroundColor: isActive ? item.bg : "transparent",
                  color: isActive ? item.color : "#64748B",
                  textDecoration: "none",
                  transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                  overflow: "hidden"
                }}
              >
                <Icon size={22} strokeWidth={isActive ? 2.5 : 2} />
                {isActive && (
                  <span style={{ 
                    fontWeight: 700, 
                    fontSize: "0.85rem",
                    animation: "fadeIn 0.3s ease-in-out"
                  }}>
                    {item.name}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
