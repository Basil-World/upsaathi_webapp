"use client";

import React from "react";
import { useQuery } from "convex/react";
import { ExternalLink, MapPin } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { useNow } from "@/utils/alertDisplay";
import { locationStatus } from "@/utils/locationDisplay";
import { EmptyState, PageHeader, Screen, buttonStyle, cardStyle, colors } from "@/components/ui";
import { t } from "@/i18n";

const DOT = { ok: colors.success, fail: colors.danger, idle: "#94A3B8" };

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "10px 0", borderTop: `1px solid ${colors.border}`, fontSize: "0.9rem" }}>
      <span style={{ color: "var(--text-secondary)" }}>{label}</span>
      <span style={{ fontWeight: 600 }}>{value}</span>
    </div>
  );
}

export default function LocationPage() {
  const now = useNow(5_000);
  const location = useQuery(api.location.getLatest);
  const status = locationStatus(location, now);
  const position = location?.position;

  return (
    <Screen>
      <PageHeader title={t("Teddy location")} backHref="/" />
      {!location ? (
        <EmptyState>
          {location === undefined ? t("Checking…") : t("No GPS connected yet. The teddy's position shows here once its GPS starts sending.")}
        </EmptyState>
      ) : (
        <div style={cardStyle}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", paddingBottom: "14px" }}>
            <MapPin size={28} color={colors.primary} style={{ flexShrink: 0 }} />
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
              <span style={{ width: "10px", height: "10px", borderRadius: "50%", backgroundColor: DOT[status.state], flexShrink: 0 }} />
              {status.text}
            </div>
          </div>
          {position ? (
            <>
              <Detail label={t("Latitude, longitude")} value={`${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}`} />
              {position.accuracyM !== undefined && <Detail label={t("Accuracy")} value={t("about {n} m", { n: Math.round(position.accuracyM) })} />}
              {position.speedKmh !== undefined && <Detail label={t("Speed")} value={t("{n} km/h", { n: position.speedKmh.toFixed(1) })} />}
              {location.satellites !== undefined && <Detail label={t("Satellites")} value={String(location.satellites)} />}
              {/* A link, not an embedded map: the position goes to Google only when tapped */}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${position.lat},${position.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ ...buttonStyle("primary", { full: true }), marginTop: "12px" }}
              >
                {status.state === "ok" ? t("Open in Google Maps") : t("Open last position in Google Maps")} <ExternalLink size={18} />
              </a>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--text-secondary)" }}>
              {t("The GPS hasn't found a position yet. It works best outdoors or near a window.")}
            </p>
          )}
        </div>
      )}
    </Screen>
  );
}
