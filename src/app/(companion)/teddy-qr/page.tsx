"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Download, Edit2, ExternalLink, Plus, Share2, X } from "lucide-react";
import { useSafetyProfile } from "@/hooks/useSafetyProfile";
import {
  BLOOD_GROUPS,
  COMMON_WEAKNESS_PRESETS,
  TeddySafetyProfile,
  encodeProfileToUrl,
  saveSafetyProfile,
} from "@/utils/safetyProfile";
import { EmptyState, PageHeader, Screen, buttonStyle, cardStyle, colors, inputStyle } from "@/components/ui";

// What the QR on the teddy's belly says. Plain text, so any phone camera shows it
// even without internet. The full emergency card is shared as a link instead.
function qrText(p: TeddySafetyProfile): string {
  return [
    `Name: ${p.childName}`,
    p.primaryContactPhone && `Call: ${p.primaryContactName ? `${p.primaryContactName} ` : ""}${p.primaryContactPhone}`,
    p.secondaryContactPhone && `Or: ${p.secondaryContactName ? `${p.secondaryContactName} ` : ""}${p.secondaryContactPhone}`,
    p.homeAddress && `Address: ${p.homeAddress}`,
    p.bloodGroup && p.bloodGroup !== "Unknown" && `Blood group: ${p.bloodGroup}`,
    p.weaknesses.length > 0 && `Needs: ${p.weaknesses.join(", ")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

const label: React.CSSProperties = { fontSize: "0.8rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "4px", display: "block" };

export default function TeddyQRPage() {
  const saved = useSafetyProfile();
  const [editing, setEditing] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const isEmpty = !saved.childName.trim() || !saved.primaryContactPhone.trim();

  useEffect(() => {
    if (isEmpty) return;
    let cancelled = false;
    QRCode.toDataURL(qrText(saved), { errorCorrectionLevel: "M", margin: 2, width: 360 })
      .then((url) => { if (!cancelled) setQrDataUrl(url); })
      .catch(() => { if (!cancelled) setQrDataUrl(""); });
    return () => { cancelled = true; };
  }, [saved, isEmpty]);

  const flash = (text: string) => {
    setNotice(text);
    setTimeout(() => setNotice(null), 2500);
  };

  const download = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `${saved.childName.replace(/\s+/g, "_") || "teddy"}_safety_QR.png`;
    a.click();
  };

  const share = async () => {
    const url = encodeProfileToUrl(saved);
    try {
      if (navigator.share) {
        await navigator.share({ title: `${saved.childName} – emergency card`, url });
      } else {
        await navigator.clipboard.writeText(url);
        flash("Emergency card link copied");
      }
    } catch {
      // share sheet dismissed
    }
  };

  if (editing || isEmpty) {
    return (
      <ProfileForm
        initial={saved}
        canCancel={!isEmpty}
        onCancel={() => setEditing(false)}
        onSave={(p) => {
          saveSafetyProfile(p);
          setEditing(false);
          flash("Saved");
        }}
      />
    );
  }

  return (
    <Screen>
      <PageHeader title="Teddy QR" backHref="/" />
      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
        Print this and put it on the teddy. Anyone who scans it sees who to call.
      </p>

      <div style={{ ...cardStyle, display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
        {qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qrDataUrl} alt="Teddy safety QR code" style={{ width: "100%", maxWidth: "280px", aspectRatio: "1" }} />
        ) : (
          <EmptyState>Creating QR code…</EmptyState>
        )}
        <div style={{ textAlign: "center" }}>
          <div style={{ fontWeight: 800, fontSize: "1.2rem", color: "var(--text-main)" }}>{saved.childName}</div>
          <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
            {saved.primaryContactName ? `${saved.primaryContactName} · ` : ""}{saved.primaryContactPhone}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
        <button onClick={download} disabled={!qrDataUrl} style={buttonStyle("primary")}><Download size={18} /> Download</button>
        <button onClick={() => void share()} style={buttonStyle("secondary")}><Share2 size={18} /> Share card</button>
        <button onClick={() => setEditing(true)} style={buttonStyle("secondary")}><Edit2 size={18} /> Edit details</button>
        <a href={encodeProfileToUrl(saved)} target="_blank" rel="noreferrer" style={buttonStyle("secondary")}><ExternalLink size={18} /> Preview card</a>
      </div>

      {notice && (
        <div style={{ ...cardStyle, backgroundColor: colors.successSoft, color: colors.success, display: "flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
          <Check size={18} /> {notice}
        </div>
      )}
    </Screen>
  );
}

function ProfileForm({ initial, canCancel, onSave, onCancel }: {
  initial: TeddySafetyProfile;
  canCancel: boolean;
  onSave: (p: TeddySafetyProfile) => void;
  onCancel: () => void;
}) {
  const [p, setP] = useState<TeddySafetyProfile>(initial);
  const [custom, setCustom] = useState("");
  const set = <K extends keyof TeddySafetyProfile>(k: K, v: TeddySafetyProfile[K]) => setP((old) => ({ ...old, [k]: v }));
  const toggleNeed = (w: string) =>
    set("weaknesses", p.weaknesses.includes(w) ? p.weaknesses.filter((x) => x !== w) : [...p.weaknesses, w]);
  const valid = p.childName.trim() && p.primaryContactPhone.trim();

  const field = (key: keyof TeddySafetyProfile, title: string, placeholder = "", type = "text") => (
    <div>
      <label style={label}>{title}</label>
      <input
        style={inputStyle}
        type={type}
        placeholder={placeholder}
        value={(p[key] as string | undefined) ?? ""}
        onChange={(e) => set(key, e.target.value as never)}
      />
    </div>
  );

  return (
    <Screen>
      <PageHeader title={canCancel ? "Edit details" : "Set up Teddy QR"} backHref={canCancel ? undefined : "/"} />
      {!canCancel && (
        <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
          Add your child&apos;s details and an emergency contact. They&apos;re saved only on this phone and printed on the teddy&apos;s QR code.
        </p>
      )}
      <form
        onSubmit={(e) => { e.preventDefault(); if (valid) onSave(p); }}
        style={{ display: "flex", flexDirection: "column", gap: "16px" }}
      >
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ fontWeight: 700 }}>Child</div>
          {field("childName", "Full name *", "e.g. Arjun Kumar")}
          {field("nickname", "Nickname", "What they like to be called")}
          <div>
            <label style={label}>Blood group</label>
            <select style={inputStyle} value={p.bloodGroup} onChange={(e) => set("bloodGroup", e.target.value)}>
              {BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          {field("homeAddress", "Home address")}
        </div>

        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ fontWeight: 700 }}>Emergency contacts</div>
          {field("primaryContactName", "Main contact name")}
          {field("primaryContactPhone", "Main contact phone *", "+91 …", "tel")}
          {field("primaryRelationship", "Relationship", "e.g. Mother")}
          {field("secondaryContactName", "Second contact name")}
          {field("secondaryContactPhone", "Second contact phone", "+91 …", "tel")}
          {field("doctorHospitalInfo", "Doctor / hospital")}
        </div>

        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ fontWeight: 700 }}>Needs to know</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {[...COMMON_WEAKNESS_PRESETS, ...p.weaknesses.filter((w) => !COMMON_WEAKNESS_PRESETS.includes(w))].map((w) => {
              const on = p.weaknesses.includes(w);
              return (
                <button type="button" key={w} onClick={() => toggleNeed(w)}
                  style={{ padding: "8px 12px", borderRadius: "999px", fontSize: "0.8rem", cursor: "pointer", fontFamily: "inherit",
                    border: `1px solid ${on ? colors.primary : colors.border}`, backgroundColor: on ? colors.primarySoft : "#fff", color: on ? colors.primary : "var(--text-main)" }}>
                  {on ? "✓ " : ""}{w}
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <input style={inputStyle} placeholder="Add something else" value={custom} onChange={(e) => setCustom(e.target.value)} />
            <button type="button" aria-label="Add" style={buttonStyle("secondary", { small: true })}
              onClick={() => { const c = custom.trim(); if (c && !p.weaknesses.includes(c)) set("weaknesses", [...p.weaknesses, c]); setCustom(""); }}>
              <Plus size={18} />
            </button>
          </div>
          <div>
            <label style={label}>How to calm them</label>
            <textarea style={{ ...inputStyle, minHeight: "80px", resize: "vertical" }} value={p.soothingInstructions}
              onChange={(e) => set("soothingInstructions", e.target.value)} placeholder="e.g. Speak softly, let them hold the teddy" />
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          {canCancel && <button type="button" onClick={onCancel} style={{ ...buttonStyle("secondary"), flex: 1 }}><X size={18} /> Cancel</button>}
          <button type="submit" disabled={!valid} style={{ ...buttonStyle("primary"), flex: 2, opacity: valid ? 1 : 0.5 }}><Check size={18} /> Save</button>
        </div>
      </form>
    </Screen>
  );
}
