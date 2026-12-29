"use client";

import { useState } from "react";
import { Phone } from "lucide-react";
import { useEmergencyContact } from "@/hooks/useEmergencyContact";
import { saveEmergencyContact } from "@/utils/emergencyContact";
import { buttonStyle, cardStyle, colors, inputStyle } from "@/components/ui";
import { t } from "@/i18n";

/** Who the alarm's Call button calls. Saved on this phone only. */
export function EmergencyContact() {
  const saved = useEmergencyContact();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(saved);
  const hasContact = Boolean(saved.phone);

  return (
    <div id="contact" style={{ ...cardStyle, scrollMarginTop: "16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <Phone size={22} color={colors.primary} style={{ flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{t("Emergency contact")}</div>
          <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {hasContact ? [saved.name, saved.phone].filter(Boolean).join(" · ") : t("Not set yet")}
          </div>
        </div>
        {!editing && (
          <button onClick={() => { setDraft(saved); setEditing(true); }} style={buttonStyle(hasContact ? "secondary" : "primary", { small: true })}>
            {hasContact ? t("Edit") : t("Add")}
          </button>
        )}
      </div>
      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveEmergencyContact(draft);
            setEditing(false);
          }}
          style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "12px" }}
        >
          <input style={inputStyle} placeholder={t("Name")} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input style={inputStyle} placeholder={t("Phone")} type="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} required />
          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" onClick={() => setEditing(false)} style={{ ...buttonStyle("secondary", { small: true }), flex: 1 }}>{t("Cancel")}</button>
            <button type="submit" disabled={!draft.phone.trim()} style={{ ...buttonStyle("primary", { small: true }), flex: 1, opacity: draft.phone.trim() ? 1 : 0.5 }}>{t("Save")}</button>
          </div>
        </form>
      )}
    </div>
  );
}
