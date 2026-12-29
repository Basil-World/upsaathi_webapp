"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ConvexProvider, useMutation, useQuery } from "convex/react";
import { useOauth, useSignInWithGoogle } from "@convex-dev/auth/methods/google/react";
import { api } from "../../convex/_generated/api";
import { createDemoClient } from "@/demo/demoClient";
import { DemoContext } from "@/demo/demoMode";
import { useSignOut } from "@/hooks/useSignOut";
import OfflineBar from "@/components/OfflineBar";
import { Page, Penguin } from "@/components/play/kit";
import { Contained, buttonStyle, cardStyle, colors, inputStyle } from "@/components/ui";

// The demo lasts until its tab is closed, so links and reloads stay in it
const DEMO_KEY = "upsaathi_demo";
const demoListeners = new Set<() => void>();
const inDemo = () => {
  try {
    return sessionStorage.getItem(DEMO_KEY) === "1";
  } catch {
    return false;
  }
};
function setDemo(on: boolean) {
  try {
    if (on) sessionStorage.setItem(DEMO_KEY, "1");
    else sessionStorage.removeItem(DEMO_KEY);
  } catch {
    // storage blocked: the demo can't start
  }
  demoListeners.forEach((l) => l());
}
const subscribeDemo = (l: () => void) => {
  demoListeners.add(l);
  return () => void demoListeners.delete(l);
};

/** Shows the app only to people who belong to a family, once the backend asks for that. */
export function AccountGate({ children }: { children: React.ReactNode }) {
  const demo = useSyncExternalStore(subscribeDemo, inDemo, () => false);
  if (demo) return <Demo>{children}</Demo>;
  // The backend refuses strangers itself. If it can't say who this is (e.g. it is older than
  // this page), the app opens as before and each part shows what it is allowed to.
  return <Contained fallback={children}><Gate>{children}</Gate></Contained>;
}

function Gate({ children }: { children: React.ReactNode }) {
  const me = useQuery(api.account.me);
  if (me === undefined) return <Outside><p role="status" style={{ textAlign: "center", marginTop: "40vh" }}>Connecting…</p></Outside>;
  if (!me.loginRequired || me.role) return children;
  return <Outside>{me.user ? <EnterCode name={me.user.name} email={me.user.email} /> : <SignIn />}</Outside>;
}

function Outside({ children }: { children: React.ReactNode }) {
  return <><OfflineBar /><main><Page>{children}</Page></main></>;
}

function Demo({ children }: { children: React.ReactNode }) {
  const client = useMemo(() => createDemoClient(), []);
  return (
    <DemoContext.Provider value={true}>
      <ConvexProvider client={client}>
        <aside aria-label="Demo" style={{ position: "sticky", top: 0, zIndex: 950, display: "flex", alignItems: "center", gap: "10px", padding: "4px 8px 4px 18px", backgroundColor: "#FFE9A8", color: "#4A3500", fontSize: "0.9rem", fontWeight: 600 }}>
          <span style={{ flex: 1 }}>Demo with made-up data</span>
          <button type="button" onClick={() => setDemo(false)} style={{ minHeight: "44px", padding: "0 12px", background: "none", border: "none", font: "inherit", fontWeight: 800, color: "inherit", textDecoration: "underline", cursor: "pointer" }}>Leave demo</button>
        </aside>
        {children}
      </ConvexProvider>
    </DemoContext.Provider>
  );
}

const small: React.CSSProperties = { fontSize: "0.9rem", color: "#475569" };
const linkStyle: React.CSSProperties = { color: colors.primary, fontWeight: 600 };

function Google() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function SignIn() {
  const { signIn } = useSignInWithGoogle(api.auth);
  const { flowError } = useOauth();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const start = async () => {
    setState("busy");
    const result = await signIn({ redirectTo: window.location.origin });
    if (result.status === "error") setState("failed"); // otherwise Google's page opens
  };
  const problem = state === "failed" ? "OTHER_ERROR" : state === "idle" ? flowError?.error : undefined;
  return (
    <>
      <div style={{ textAlign: "center", marginTop: "4vh" }}><Penguin height={190} /></div>
      <h1 style={{ textAlign: "center", fontSize: "1.9rem", fontWeight: 800 }}>Welcome to Upsaathi</h1>
      <p style={{ textAlign: "center" }}>Your teddy tells you about crying, falls and reminders. Sign in to see your own child&apos;s teddy.</p>
      <button type="button" onClick={() => void start()} disabled={state === "busy"} style={{ ...buttonStyle("secondary", { full: true }), backgroundColor: "#fff", color: "#1F1F1F", opacity: state === "busy" ? 0.6 : 1 }}>
        <Google /> {state === "busy" ? "Opening Google…" : "Sign in with Google"}
      </button>
      {problem && (
        <p role="alert" style={{ textAlign: "center", color: colors.danger, fontWeight: 600 }}>
          {problem === "ACCESS_DENIED" ? "Google didn't sign you in. Try again when you're ready." : "Signing in didn't work. Check your connection and try again."}
        </p>
      )}
      <button type="button" onClick={() => setDemo(true)} style={buttonStyle("secondary", { full: true })}>Try the demo</button>
      <p style={{ ...small, textAlign: "center" }}>The demo uses made-up data. No account or teddy needed.</p>
      <p style={{ textAlign: "center" }}><Link href="/privacy" style={{ ...linkStyle, display: "inline-block", padding: "12px" }}>How we handle your data</Link></p>
    </>
  );
}

const WHY_NOT = {
  wrong: "That code doesn't work. Check the letters, or ask for a new invite code.",
  too_many: "Too many wrong codes. Try again in an hour.",
  taken: "This teddy already has a family. Ask its first parent for an invite code.",
  busy: "This teddy is still being cleared. Try again in a few minutes.",
  full: "This family already has as many people as it can.",
};

function EnterCode({ name, email }: { name: string; email: string }) {
  const join = useMutation(api.account.join);
  const signOut = useSignOut();
  const [code, setCode] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = agreed && code.trim() !== "" && !busy;
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await join({ code, agreed: true });
      if (!result.ok) setError(WHY_NOT[result.reason]);
    } catch {
      setError("That didn't work. Check your connection and try again.");
    }
    setBusy(false);
  };
  return (
    <>
      <div style={{ textAlign: "center", marginTop: "2vh" }}><Penguin height={130} /></div>
      <h1 style={{ textAlign: "center", fontSize: "1.6rem", fontWeight: 800, overflowWrap: "anywhere" }}>Hello, {name}!</h1>
      <form onSubmit={(e) => { e.preventDefault(); if (ready) void submit(); }} style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "14px" }}>
        <label style={{ fontWeight: 700 }}>
          Enter your code
          <input style={{ ...inputStyle, marginTop: "6px", fontSize: "1.2rem", letterSpacing: "0.06em", textTransform: "uppercase" }} value={code} maxLength={30} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="XXXX-XXXX-XXXX" aria-describedby="code-help" onChange={(e) => setCode(e.target.value)} />
        </label>
        <p id="code-help" style={small}>It is on the sticker on your teddy. If someone in your family already uses the teddy, ask them for an invite code.</p>
        <label style={{ display: "flex", gap: "12px", alignItems: "flex-start", fontSize: "0.95rem" }}>
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ width: "24px", height: "24px", flexShrink: 0, accentColor: colors.primary }} />
          <span>I am the child&apos;s parent or guardian, or I look after the child with their permission. I have read <Link href="/privacy" target="_blank" style={linkStyle}>how the data is handled</Link> and agree.</span>
        </label>
        {error && <p role="alert" style={{ color: colors.danger, fontWeight: 600 }}>{error}</p>}
        <button type="submit" disabled={!ready} style={{ ...buttonStyle("primary", { full: true }), opacity: ready ? 1 : 0.5 }}>{busy ? "Checking…" : "Continue"}</button>
      </form>
      <p style={{ ...small, textAlign: "center", overflowWrap: "anywhere" }}>Signed in{email && ` as ${email}`}</p>
      <div style={{ display: "flex", gap: "10px" }}>
        <button type="button" onClick={() => void signOut.run()} disabled={signOut.busy} style={{ ...buttonStyle("secondary", { small: true }), flex: 1 }}>Sign out</button>
        <button type="button" onClick={() => void signOut.run({ deleteAccount: true })} disabled={signOut.busy} style={{ ...buttonStyle("secondary", { small: true }), flex: 1 }}>Delete my account</button>
      </div>
      {signOut.failed && <p role="alert" style={{ color: colors.danger, textAlign: "center" }}>That didn&apos;t work. Check your connection and try again.</p>}
    </>
  );
}
