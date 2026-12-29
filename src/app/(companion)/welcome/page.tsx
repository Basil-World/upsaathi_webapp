"use client";

import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Welcome } from "@/components/Welcome";
import { BigButton, Page, Penguin } from "@/components/play/kit";
import { Contained } from "@/components/ui";
import { t } from "@/i18n";

function Start() {
  const child = useQuery(api.childProfile.get);
  return child === undefined ? <Page><p role="status" style={{ textAlign: "center", marginTop: "40vh" }}>{t("Loading…")}</p></Page> : <Welcome child={child} />;
}

export default function WelcomePage() {
  return (
    <Contained
      fallback={
        <Page>
          <div style={{ textAlign: "center", marginTop: "12vh" }}><Penguin height={180} /></div>
          <h1 style={{ textAlign: "center" }}>{t("Penguin can't start right now")}</h1>
          <p style={{ textAlign: "center" }}>{t("Check your connection and try again in a few minutes.")}</p>
          <BigButton href="/">{t("Go to Home")}</BigButton>
        </Page>
      }
    >
      <Start />
    </Contained>
  );
}
