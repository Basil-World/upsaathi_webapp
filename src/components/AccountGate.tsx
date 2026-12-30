"use client";

import { Fragment, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ConvexProvider, useMutation, useQuery } from "convex/react";
import { useOauth, useSignInWithGoogle } from "@convex-dev/auth/methods/google/react";
import { api } from "../../convex/_generated/api";
import { createDemoClient } from "@/demo/demoClient";
import { DemoContext } from "@/demo/demoMode";
import { useSignOut } from "@/hooks/useSignOut";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import OfflineBar from "@/components/OfflineBar";
import PrivacyLink from "@/components/PrivacyLink";
import { Page, Penguin } from "@/components/play/kit";
import { Contained, buttonStyle, cardStyle, colors, inputStyle } from "@/components/ui";
import { t, tx, useLanguage, type Key } from "@/i18n";
import { IS_APP } from "@/utils/platform";

// The demo lasts until its tab is closed, so links and reloads stay in it
const DEMO_KEY = "upsaathi_demo";
const demoListeners = new Set<() => void>();
// The website's "Try the app" button opens /?demo. Those visitors have no teddy, so their tab stays
// in the demo, and leaving it goes back to the website.
const WEBSITE = "https://create.iiitkottayam.ac.in/upsaathi/";
let fromWebsite = false;
if (typeof window !== "undefined") {
  fromWebsite = new URLSearchParams(window.location.search).has("demo");
  try {
    if (fromWebsite) sessionStorage.setItem(DEMO_KEY, "website");
    else fromWebsite = sessionStorage.getItem(DEMO_KEY) === "website";
  } catch {
    // storage blocked: the demo lasts until the page is reloaded
  }
}
const inDemo = () => {
  if (fromWebsite) return true;
  try {
    return sessionStorage.getItem(DEMO_KEY) === "1";
  } catch {
    return false;
  }
};
function setDemo(on: boolean) {
  if (!on && fromWebsite) return window.location.assign(WEBSITE);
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
export function AccountGate({ children: app }: { children: React.ReactNode }) {
  const language = useLanguage();
  useEffect(() => {
    document.documentElement.lang = language;
    if ("speechSynthesis" in window) window.speechSynthesis.getVoices(); // starts loading them, for spoken alerts
  }, [language]);
  // Another language: the app starts again, so every sentence is written anew
  const children = <Fragment key={language}>{app}</Fragment>;
  const demo = useSyncExternalStore(subscribeDemo, inDemo, () => false);
  if (demo) return <Demo>{children}</Demo>;
  // The backend refuses strangers itself. If it can't say who this is (e.g. it is older than
  // this page), the app opens as before and each part shows what it is allowed to.
  return <Contained fallback={children}><Gate>{children}</Gate></Contained>;
}

function Gate({ children }: { children: React.ReactNode }) {
  const me = useQuery(api.account.me);
  if (me === undefined) return <Outside><p role="status" style={{ textAlign: "center", marginTop: "40vh" }}>{t("Connecting…")}</p></Outside>;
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
        <aside aria-label={t("Demo")} style={{ position: "sticky", top: 0, zIndex: 950, display: "flex", alignItems: "center", gap: "10px", padding: "4px 8px 4px 18px", backgroundColor: "#FFE9A8", color: "#4A3500", fontSize: "0.9rem", fontWeight: 600 }}>
          <span style={{ flex: 1 }}>{t("Demo with made-up data")}</span>
          <button type="button" onClick={() => setDemo(false)} style={{ minHeight: "44px", padding: "0 12px", background: "none", border: "none", font: "inherit", fontWeight: 800, color: "inherit", textDecoration: "underline", cursor: "pointer" }}>{t("Leave demo")}</button>
        </aside>
        {children}
      </ConvexProvider>
    </DemoContext.Provider>
  );
}

const small: React.CSSProperties = { fontSize: "0.9rem", color: "#475569" };
const linkStyle: React.CSSProperties = { color: colors.primary, fontWeight: 600 };
const signInButton: React.CSSProperties = { ...buttonStyle("secondary", { full: true }), minHeight: "54px", fontSize: "1.05rem" };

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
      <LanguageSwitch />
      <div style={{ textAlign: "center", marginTop: "1vh" }}><Penguin height={190} /></div>
      <h1 style={{ textAlign: "center", fontSize: "1.9rem", fontWeight: 800 }}>{t("Welcome to Upsaathi")}</h1>
      <p style={{ textAlign: "center" }}>{t("Your teddy tells you about crying, falls and reminders. Sign in to see your own child's teddy.")}</p>
      <div style={{ display: "grid", gap: "12px", width: "100%", maxWidth: "360px", margin: "8px auto 0" }}>
        {/* Google refuses to open inside an app; the app needs its own way to sign in first */}
        {IS_APP ? <p style={{ textAlign: "center", fontWeight: 600 }}>{t("Signing in is coming to this app soon. For now, use the website for your own teddy.")}</p> : (
          <button type="button" onClick={() => void start()} disabled={state === "busy"} style={{ ...signInButton, gap: "12px", backgroundColor: "#fff", color: "#1F1F1F", boxShadow: "inset 0 0 0 1px rgba(0,89,153,0.12), 0 10px 24px -12px rgba(22,50,80,0.45)", opacity: state === "busy" ? 0.6 : 1 }}>
            <Google /> {state === "busy" ? t("Opening Google…") : t("Sign in with Google")}
          </button>
        )}
        {problem && (
          <p role="alert" style={{ textAlign: "center", color: colors.danger, fontWeight: 600 }}>
            {problem === "ACCESS_DENIED" ? t("Google didn't sign you in. Try again when you're ready.") : t("Signing in didn't work. Check your connection and try again.")}
          </p>
        )}
        <button type="button" onClick={() => setDemo(true)} style={{ ...signInButton, backgroundColor: "rgba(0,89,153,0.1)", boxShadow: "none" }}>{t("Try the demo")}</button>
        <p style={{ ...small, textAlign: "center" }}>{t("The demo uses made-up data. No account or teddy needed.")}</p>
      </div>
      <p style={{ textAlign: "center" }}><PrivacyLink style={{ ...linkStyle, display: "inline-block", padding: "12px", fontSize: "0.95rem", textDecoration: "none" }}>{t("How we handle your data")}</PrivacyLink></p>
    </>
  );
}

const WHY_NOT: Record<string, Key> = {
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
      if (!result.ok) setError(t(WHY_NOT[result.reason]));
    } catch {
      setError(t("That didn't work. Check your connection and try again."));
    }
    setBusy(false);
  };
  return (
    <>
      <LanguageSwitch />
      <div style={{ textAlign: "center" }}><Penguin height={130} /></div>
      <h1 style={{ textAlign: "center", fontSize: "1.6rem", fontWeight: 800, overflowWrap: "anywhere" }}>{t("Hello, {name}!", { name })}</h1>
      <form onSubmit={(e) => { e.preventDefault(); if (ready) void submit(); }} style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "14px" }}>
        <label style={{ fontWeight: 700 }}>
          {t("Enter your code")}
          <input style={{ ...inputStyle, marginTop: "6px", fontSize: "1.2rem", letterSpacing: "0.06em", textTransform: "uppercase" }} value={code} maxLength={30} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="XXXX-XXXX-XXXX" aria-describedby="code-help" onChange={(e) => setCode(e.target.value)} />
        </label>
        <p id="code-help" style={small}>{t("It is on the sticker on your teddy. If someone in your family already uses the teddy, ask them for an invite code.")}</p>
        <label style={{ display: "flex", gap: "12px", alignItems: "flex-start", fontSize: "0.95rem" }}>
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ width: "24px", height: "24px", flexShrink: 0, accentColor: colors.primary }} />
          <span>{tx("I am the child's parent or guardian, or I look after the child with their permission. I have read {link} and agree.", { link: <PrivacyLink key="link" target="_blank" style={linkStyle}>{t("how the data is handled")}</PrivacyLink> })}</span>
        </label>
        {error && <p role="alert" style={{ color: colors.danger, fontWeight: 600 }}>{error}</p>}
        <button type="submit" disabled={!ready} style={{ ...buttonStyle("primary", { full: true }), opacity: ready ? 1 : 0.5 }}>{busy ? t("Checking…") : t("Continue")}</button>
      </form>
      <p style={{ ...small, textAlign: "center", overflowWrap: "anywhere" }}>{email ? t("Signed in as {email}", { email }) : t("Signed in")}</p>
      <div style={{ display: "flex", gap: "10px" }}>
        <button type="button" onClick={() => void signOut.run()} disabled={signOut.busy} style={{ ...buttonStyle("secondary", { small: true }), flex: 1 }}>{t("Sign out")}</button>
        <button type="button" onClick={() => void signOut.run({ deleteAccount: true })} disabled={signOut.busy} style={{ ...buttonStyle("secondary", { small: true }), flex: 1 }}>{t("Delete my account")}</button>
      </div>
      {signOut.failed && <p role="alert" style={{ color: colors.danger, textAlign: "center" }}>{t("That didn't work. Check your connection and try again.")}</p>}
    </>
  );
}
