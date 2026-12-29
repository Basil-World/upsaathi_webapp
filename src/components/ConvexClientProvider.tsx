"use client";

import { ReactNode } from "react";
import { ConvexReactClient } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { api } from "../../convex/_generated/api";

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
// Without the URL (e.g. the variable isn't set for this Vercel environment) the
// app shows a setup message instead of crashing the build or the page.
const convex = CONVEX_URL ? new ConvexReactClient(CONVEX_URL) : null;

export default function ConvexClientProvider({ children }: { children: ReactNode }) {
  if (!convex) {
    return (
      <div style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px", textAlign: "center", backgroundColor: "#FFFFFF" }}>
        <div style={{ maxWidth: "360px" }}>
          <h1 style={{ fontSize: "1.3rem", marginBottom: "8px" }}>Upsaathi isn&apos;t connected yet</h1>
          <p style={{ fontSize: "0.9rem" }}>
            This deployment has no backend address. In Vercel, set the environment variable{" "}
            <code>NEXT_PUBLIC_CONVEX_URL</code> for this environment and redeploy.
          </p>
        </div>
      </div>
    );
  }
  return (
    <ConvexAuthProvider client={convex} api={{ refreshSession: api.auth.refreshSession, signOut: api.auth.signOut, isAuthenticated: api.auth.isAuthenticated }}>
      {children}
    </ConvexAuthProvider>
  );
}
