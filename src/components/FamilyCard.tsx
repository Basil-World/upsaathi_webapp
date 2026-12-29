"use client";

import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Users } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useSignOut } from "@/hooks/useSignOut";
import { buttonStyle, cardStyle, colors } from "@/components/ui";

const text: React.CSSProperties = { margin: 0, fontSize: "0.88rem", color: "var(--text-secondary)" };
const FAILED = "That didn't work. Check your connection and try again.";

/** Profile: who else sees this teddy, inviting them, signing out and deleting. */
export function Family() {
  const me = useQuery(api.account.me);
  return me?.loginRequired && me.role ? <FamilyCards first={me.role === "first"} /> : null;
}

function FamilyCards({ first }: { first: boolean }) {
  return (
    <>
      <h2 style={{ margin: "6px 2px -6px", fontSize: "1rem" }}>Family</h2>
      <Members first={first} />
      <h2 style={{ margin: "6px 2px -6px", fontSize: "1rem" }}>Your account and data</h2>
      <Account first={first} />
    </>
  );
}

function Members({ first }: { first: boolean }) {
  const members = useQuery(api.account.family);
  const removeMember = useMutation(api.account.removeMember);
  const createInvite = useAction(api.account.createInvite);
  const [asking, setAsking] = useState<Id<"members"> | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(false);
    try {
      await work();
    } catch {
      setError(true);
    }
    setBusy(false);
  };
  return (
    <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "12px" }}>
      <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: "12px" }}>
        {members?.map((m) => (
          <li key={m.id}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <Users size={20} color={colors.primary} style={{ flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                <div style={{ fontWeight: 600 }}>{m.name}{m.isMe && " (you)"}</div>
                <div style={text}>{m.role === "first" ? "First parent" : m.email}</div>
              </div>
              {first && !m.isMe && asking !== m.id && <button type="button" onClick={() => setAsking(m.id)} aria-label={`Remove ${m.name}`} style={buttonStyle("secondary", { small: true })}>Remove</button>}
            </div>
            {asking === m.id && (
              <div role="group" aria-label={`Remove ${m.name}?`} style={{ marginTop: "8px" }}>
                <p style={text}>{m.name} will no longer see your child&apos;s data, and their account is deleted.</p>
                <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
                  <button type="button" onClick={() => setAsking(null)} style={{ ...buttonStyle("secondary", { small: true }), flex: 1 }}>Cancel</button>
                  <button type="button" disabled={busy} onClick={() => void run(async () => { await removeMember({ id: m.id }); setAsking(null); })} style={{ ...buttonStyle("danger", { small: true }), flex: 1 }}>Yes, remove</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {first && (invite ? (
        <div role="status" style={{ padding: "12px", borderRadius: "18px", backgroundColor: colors.primarySoft, textAlign: "center" }}>
          <div style={{ fontSize: "1.3rem", fontWeight: 800, letterSpacing: "0.05em", userSelect: "all" }}>{invite}</div>
          <p style={{ ...text, color: "#334155" }}>Send this to one person you trust. It works once, for 24 hours. They sign in with Google and enter it.</p>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => void run(async () => setInvite((await createInvite({})).code))} style={{ ...buttonStyle("primary", { small: true }), opacity: busy ? 0.6 : 1 }}>Invite someone</button>
      ))}
      {error && <p role="alert" style={{ ...text, color: colors.danger }}>{FAILED}</p>}
    </div>
  );
}

function Account({ first }: { first: boolean }) {
  const signOut = useSignOut();
  const [asking, setAsking] = useState(false);
  return (
    <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "12px" }}>
      {!asking && <button type="button" onClick={() => void signOut.run()} disabled={signOut.busy} style={buttonStyle("secondary", { small: true })}>Sign out</button>}
      {!asking && <button type="button" onClick={() => setAsking(true)} disabled={signOut.busy} style={{ ...buttonStyle("secondary", { small: true }), color: colors.danger }}>{first ? "Delete all data" : "Leave and delete my account"}</button>}
      {asking && (
        <div role="alertdialog" aria-label={first ? "Delete all data?" : "Leave this family?"}>
          <p style={{ fontWeight: 700, marginBottom: "4px" }}>{first ? "Delete everything, for everyone?" : "Leave this family?"}</p>
          <p style={text}>
            {first
              ? "This deletes your child's name, alerts, reports, reminders, game results, signs, photos and location, and the accounts of everyone in the family. It can't be undone. The teddy can then be used by a new family with the code on its sticker."
              : "This deletes your account and stops alerts on this phone. Your child's data stays for the rest of the family. To delete that too, ask the first parent."}
          </p>
          <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
            <button type="button" onClick={() => setAsking(false)} disabled={signOut.busy} style={{ ...buttonStyle("secondary", { small: true }), flex: 1 }}>Cancel</button>
            <button type="button" onClick={() => void signOut.run(first ? { deleteEverything: true } : { deleteAccount: true })} disabled={signOut.busy} style={{ ...buttonStyle("danger", { small: true }), flex: 1 }}>{signOut.busy ? "Deleting…" : first ? "Yes, delete all" : "Yes, leave"}</button>
          </div>
        </div>
      )}
      {signOut.failed && <p role="alert" style={{ ...text, color: colors.danger }}>{FAILED}</p>}
    </div>
  );
}
