"use client";

import { Meter, Page, Penguin, PlayHeader, playCss as css } from "@/components/play/kit";
import { MOVES } from "@/data/moves";
import { SOUNDS } from "@/data/speech";
import { usePlayRecords } from "@/hooks/usePlay";
import { useNow } from "@/utils/alertDisplay";
import { currentLevel, dayStart, soundCounts, stars, thisWeek } from "@/utils/playStats";

export default function ProgressPage() {
  const now = useNow(60_000);
  const records = usePlayRecords(now);
  const week = thisWeek(records ?? [], now);
  const done = (game: string) => week.filter((r) => r.game === game && r.result === "done");
  const tiles = [
    { icon: "🐻", n: done("move").length, one: "move", label: "moves" },
    { icon: "🗣️", n: done("speech").length, one: "word", label: "words" },
    { icon: "🌙", n: done("story").length, one: "story", label: "stories" },
  ];
  const days = [6, 5, 4, 3, 2, 1, 0].map((ago) => {
    const from = dayStart(now, ago);
    const to = dayStart(now, ago - 1);
    return { from, stars: stars(week.filter((r) => r.at >= from && r.at < to)) };
  });
  const sounds = soundCounts(week);
  const moves = MOVES.filter((m) => done("move").some((r) => r.item === m.id));

  return (
    <Page>
      <PlayHeader title="Progress" back="/play" />
      <div className={css.card} style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        <Penguin height={112} />
        <div>
          <div style={{ fontSize: "2.4rem", fontWeight: 800, lineHeight: 1.1 }}>⭐ {records ? stars(week) : "…"}</div>
          <p>stars in the last 7 days</p>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
        {tiles.map((t) => (
          <div key={t.label} className={css.card} style={{ textAlign: "center", padding: "12px 6px" }}>
            <div aria-hidden style={{ fontSize: "1.8rem", lineHeight: 1.2 }}>{t.icon}</div>
            <div style={{ fontSize: "1.6rem", fontWeight: 800, lineHeight: 1.1 }}>{records ? t.n : "…"}</div>
            <div>{t.n === 1 ? t.one : t.label}</div>
          </div>
        ))}
      </div>
      <div className={css.card}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "10px" }}>Stars each day</h2>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          {days.map((d) => (
            <div key={d.from} style={{ textAlign: "center", fontSize: "0.82rem" }}>
              <div style={{ width: "38px", height: "38px", borderRadius: "50%", display: "grid", placeItems: "center", marginBottom: "3px", fontSize: "1.05rem", fontWeight: 800, background: d.stars ? "#FFC83D" : "#EEF4FD" }}>{d.stars}</div>
              {d.from === dayStart(now) ? "Today" : new Date(d.from).toLocaleDateString("en-IN", { weekday: "short" })}
            </div>
          ))}
        </div>
      </div>
      <div className={css.card}>
        <h2 style={{ fontSize: "1.1rem" }}>Sounds this week</h2>
        {sounds.length === 0 && <p>No sounds practised yet.</p>}
        {sounds.map((c) => (
          <div key={c.sound} style={{ marginTop: "8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><b>{SOUNDS.find((s) => s.id === c.sound)?.letter ?? c.sound}</b><span>{c.right} of {c.total} said well</span></div>
            <Meter value={c.right} max={c.total} color="#C93F24" track="#FFE6DC" />
          </div>
        ))}
      </div>
      <div className={css.card}>
        <h2 style={{ fontSize: "1.1rem" }}>Moves this week</h2>
        {moves.length === 0 && <p>No moves done yet.</p>}
        {moves.map((m) => (
          <div key={m.id} style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
            <span aria-hidden>{m.icon}</span>
            <span style={{ flex: 1 }}>{m.title}</span>
            <span>{m.levels[currentLevel(records ?? [], m)].text}</span>
          </div>
        ))}
      </div>
    </Page>
  );
}
