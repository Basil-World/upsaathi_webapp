"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

// Logo splash on the first load of the app. It is part of the server-rendered HTML,
// so it shows before any JavaScript runs, and fades out once the cloud (Convex)
// answers: at least MIN_MS so it doesn't flash, at most MAX_MS so a slow network
// never blocks the app.
const MIN_MS = 1_000;
const MAX_MS = 4_000;
const FADE_MS = 400;

export const BRAND = { green: "#06A23B", greenDark: "#067738", blue: "#0299E3", navy: "#213592" };

export default function SplashScreen() {
  const ping = useQuery(api.health.ping);
  const [minElapsed, setMinElapsed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const a = setTimeout(() => setMinElapsed(true), MIN_MS);
    const b = setTimeout(() => setTimedOut(true), MAX_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  const leaving = (minElapsed && ping !== undefined) || timedOut;

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setGone(true), FADE_MS);
    return () => clearTimeout(t);
  }, [leaving]);

  if (gone) return null;

  return (
    <div
      role="status"
      aria-label="Loading Upsaathi"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 5000,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "18px",
        background: `radial-gradient(circle at 50% 40%, #FFFFFF 0%, #F0FBF4 55%, #E6F4FC 100%)`,
        opacity: leaving ? 0 : 1,
        transition: `opacity ${FADE_MS}ms ease`,
        pointerEvents: leaving ? "none" : "auto",
      }}
    >
      <div style={{ animation: "upsaathi-pop 700ms cubic-bezier(.2,.9,.3,1.2) both", filter: "drop-shadow(0 12px 28px rgba(33,53,146,0.18))" }}>
        <Image src="/logo.png" alt="Upsaathi" width={144} height={144} priority />
      </div>
      <div style={{ textAlign: "center", animation: "upsaathi-rise 600ms 200ms ease both" }}>
        <div style={{ fontSize: "2rem", fontWeight: 900, color: BRAND.navy, letterSpacing: "0.5px" }}>Upsaathi</div>
        <div style={{ fontSize: "0.95rem", fontWeight: 600, color: BRAND.greenDark, marginTop: "2px" }}>Teddy companion</div>
      </div>
      <div style={{ display: "flex", gap: "8px", marginTop: "8px" }} aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            style={{
              width: "9px",
              height: "9px",
              borderRadius: "50%",
              backgroundColor: [BRAND.green, BRAND.blue, BRAND.navy][i],
              animation: `upsaathi-dot 1s ${i * 150}ms ease-in-out infinite`,
            }}
          />
        ))}
      </div>
      <style>{`
        @keyframes upsaathi-pop { from { transform: scale(0.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        @keyframes upsaathi-rise { from { transform: translateY(10px); opacity: 0; } to { transform: none; opacity: 1; } }
        @keyframes upsaathi-dot { 0%, 100% { transform: translateY(0); opacity: .5; } 50% { transform: translateY(-6px); opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { [aria-label="Loading Upsaathi"] * { animation: none !important; } }
      `}</style>
    </div>
  );
}
