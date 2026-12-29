import type { ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReference, type FunctionReturnType } from "convex/server";
import { api } from "../../convex/_generated/api";
import type { Doc, Id, TableNames } from "../../convex/_generated/dataModel";
import type { Language } from "../../convex/language";
import { STARTER_SIGNS } from "../../convex/signTemplates";

// The demo: the real app with made-up data. This stands in for the Convex client, keeps
// everything in memory and never contacts the server or a teddy. Closing the demo forgets it.

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
type Query = FunctionReference<"query">;
type Alert = Doc<"alerts">;

const hhmm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);

function makeData(now: number) {
  let made = 0;
  const row = <T extends TableNames>(at: number) => ({ _id: `demo${made++}` as Id<T>, _creationTime: at });
  const dayStart = new Date(now).setHours(0, 0, 0, 0);
  // Never in the future, whatever time the demo is opened
  const at = (daysAgo: number, hour: number) => Math.min(dayStart - daysAgo * DAY + hour * HOUR, now - 40 * MIN);

  const alert = (type: string, when: number, extra: Partial<Alert> = {}): Alert => ({
    ...row<"alerts">(when), type, message: "", timestamp: when, lastDetectedAt: when, count: 1, confidence: 0.86, resolved: true, resolvedAt: when + 3 * MIN, ...extra,
  });
  const reasons = ["hungry", "tired", "upset", "hungry", undefined, "tired", "unwell"];
  const alerts: Alert[] = [];
  for (let d = 34; d >= 0; d--) {
    for (let i = 0; i < [1, 2, 0, 1, 3, 1, 2][d % 7] + (d > 6 && d % 3 === 0 ? 1 : 0); i++) {
      alerts.push(alert("cry_detection", at(d, 8 + i * 4), { count: 1 + (i % 3), outcome: reasons[(d + i) % 7] }));
    }
    if (d === 3) alerts.push(alert("fall_detection", at(d, 17), { outcome: "teddy_dropped" }));
    if (d === 16) alerts.push(alert("fall_detection", at(d, 11), { outcome: "child_fell", note: "Slipped on the mat, no injury" }));
    if (d > 0) alerts.push(alert("reminder", at(d, 20), { said: { time: "20:00", title: "Vitamin D drops" }, medicine: "Vitamin D drops", outcome: d % 6 === 2 ? "not_given" : "given", outcomeAt: at(d, 20) + 5 * MIN }));
  }
  alerts.push(alert("reminder", now - 12 * MIN, { said: { time: hhmm(now - 12 * MIN), title: "Cough syrup" }, medicine: "Cough syrup", resolved: false, resolvedAt: undefined }));

  const next = (hour: number) => (dayStart + hour * HOUR > now ? dayStart + hour * HOUR : dayStart + DAY + hour * HOUR);
  const reminder = (title: string, icon: string, type: string, hour: number): Doc<"reminders"> => ({
    ...row<"reminders">(now - 40 * DAY), title, icon, type, time: `${String(hour).padStart(2, "0")}:00`, date: "Every day", isActive: true, repeatDaily: true, fireAt: next(hour),
  });
  const games = [["move", "bunny"], ["speech", "m:mama"], ["story", "moon"]] as const;
  const plays: FunctionReturnType<typeof api.play.recent> = [];
  for (let d = 0; d < 20; d++) {
    const [game, item] = games[d % 3];
    plays.push({ id: `demo${made++}` as Id<"play_records">, at: at(d, 18), game, item, result: d % 5 === 4 ? "tried" : "done", level: 1, amount: undefined, easier: undefined });
  }
  const signs = STARTER_SIGNS.map((s) => ({ _id: `demo${made++}` as Id<"sign_classes">, name: s.name, speak: s.name, sampleCount: 5, createdAt: now - 30 * DAY }));
  return { alerts, reminders: [reminder("Vitamin D drops", "💊", "Important", 20), reminder("Nap", "😴", "Daily Task", 14), reminder("Drink water", "💧", "General", 11)], plays, signs, child: { name: "Demo child", age: 5 as number | undefined }, language: "en" as Language, now };
}

const NOT_IN_DEMO = "This isn't part of the demo";

export function createDemoClient(): ConvexReactClient {
  const data = makeData(Date.now());
  const listeners = new Set<() => void>();
  let answers = new Map<string, unknown>(); // the same answer until something changes, as the real client does
  const changed = () => {
    answers = new Map();
    listeners.forEach((l) => l());
  };
  const newestFirst = (rows: Alert[]) => [...rows].sort((a, b) => b.timestamp - a.timestamp);
  const ofType = (type: string) => newestFirst(data.alerts.filter((a) => a.type === type));

  const answer = (name: string, args: Record<string, unknown>): unknown => {
    const is = <Q extends Query>(query: Q, result: () => FunctionReturnType<Q>) => (getFunctionName(query) === name ? { result: result() } : null);
    const now = Date.now();
    const since = Number(args.since ?? 0);
    const found =
      is(api.health.ping, () => ({ serverTime: now })) ??
      is(api.alerts.getAlerts, () => newestFirst(data.alerts.filter((a) => !a.resolved))) ??
      is(api.alerts.getCryHistory, () => ofType("cry_detection")) ??
      is(api.alerts.getFallHistory, () => ofType("fall_detection")) ??
      is(api.reminders.getReminders, () => data.reminders) ??
      is(api.childProfile.get, () => data.child) ??
      is(api.teddyLanguage.get, () => data.language) ??
      is(api.play.recent, () => data.plays.filter((p) => p.at >= since)) ??
      is(api.signs.listSigns, () => data.signs) ??
      is(api.health.getSystemStatus, () => ({
        // Checked in "now" for the whole demo
        devices: [["teddy-esp32", "hardware-sync"], ["teddy-001", "camera-trigger"]].map(([deviceId, source]) => ({ _id: `demo-${deviceId}` as Id<"device_heartbeats">, _creationTime: data.now, deviceId, lastSeen: now + DAY, source })),
        pendingCommandCount: 0, oldestPendingTimestamp: null, unresolvedAlertCount: 0, latestAlert: null,
      })) ??
      is(api.reports.detections, () => {
        const [cries, falls, medicine] = ["cry_detection", "fall_detection", "reminder"].map((t) => ofType(t).filter((a) => a.timestamp >= since));
        const nothing = (a: Alert) => a.outcome === "teddy_dropped" || a.outcome === "false_alarm";
        return {
          cries: cries.map((a) => a.timestamp),
          falls: falls.filter((a) => !nothing(a)).map((a) => ({ id: a._id, at: a.timestamp, checked: a.resolved, outcome: a.outcome, note: a.note })),
          reasons: cries.flatMap((a) => (a.outcome ? [{ at: a.timestamp, outcome: a.outcome, note: a.note }] : [])),
          falseAlarms: falls.filter(nothing).map((a) => ({ at: a.timestamp, type: a.type })),
          medicine: medicine.flatMap((a) => (a.medicine === undefined ? [] : [{ id: a._id, at: a.timestamp, name: a.medicine, outcome: a.outcome, answeredAt: a.outcomeAt, answeredBy: undefined }])),
          onlineHours: Array.from({ length: 35 * 24 }, (_, i) => Math.floor(now / HOUR) * HOUR - i * HOUR).filter((h) => h >= since),
          trackedFrom: now - 35 * DAY,
        };
      }) ??
      is(api.location.getLatest, () => null) ??
      is(api.signCamera.recentCaptures, () => []) ??
      is(api.signCamera.pendingForPhone, () => null) ??
      is(api.signCamera.pipelineStatus, () => ({ signServiceConfigured: true, lastRequest: null })) ??
      is(api.health.getCommand, () => null) ??
      is(api.push.isSubscribed, () => false);
    if (!found) throw new Error(NOT_IN_DEMO);
    return found.result;
  };

  const change = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    const is = (mutation: FunctionReference<"mutation">) => getFunctionName(mutation) === name;
    const now = Date.now();
    const edit = <T extends { _id: string }>(rows: T[], id: unknown, patch: Partial<T>) => rows.map((r) => (r._id === id ? { ...r, ...patch } : r));
    const checked = { resolved: true, resolvedAt: now };
    const { id, ...fields } = args;
    let result: unknown = null;
    if (is(api.alerts.setOutcome)) data.alerts = edit(data.alerts, id, { ...checked, outcome: args.outcome as string, outcomeAt: now, note: args.note as string | undefined });
    else if (is(api.alerts.resolveAlert)) data.alerts = edit(data.alerts, id, checked);
    else if (is(api.alerts.resolveAllOfType)) data.alerts = data.alerts.map((a) => (a.type === args.type && !a.resolved && a.medicine === undefined ? { ...a, ...checked } : a));
    else if (is(api.reminders.addReminder)) {
      result = `demo-new-${now}`;
      data.reminders = [{ ...(fields as Omit<Doc<"reminders">, "_id" | "_creationTime" | "isActive">), _id: result as Id<"reminders">, _creationTime: now, isActive: true }, ...data.reminders];
    } else if (is(api.reminders.updateReminder)) data.reminders = edit(data.reminders, id, fields);
    else if (is(api.reminders.deleteReminder)) data.reminders = data.reminders.filter((r) => r._id !== id);
    else if (is(api.childProfile.save)) data.child = { name: String(args.name), age: args.age as number | undefined };
    else if (is(api.teddyLanguage.set)) data.language = args.language as Language;
    else if (is(api.play.record)) data.plays = [{ ...(args as Omit<(typeof data.plays)[number], "id" | "at">), id: `demo-play-${now}` as Id<"play_records">, at: now }, ...data.plays];
    else throw new Error(NOT_IN_DEMO);
    changed();
    return result;
  };

  const connection = { hasInflightRequests: false, isWebSocketConnected: true, timeOfOldestInflightRequest: null, hasEverConnected: true, connectionCount: 1, connectionRetries: 0, inflightMutations: 0, inflightActions: 0 };
  const client = {
    url: "",
    watchQuery: (query: Query, args: Record<string, unknown> = {}) => ({
      onUpdate: (listener: () => void) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
      localQueryResult: () => {
        const name = getFunctionName(query);
        const key = `${name} ${JSON.stringify(args)}`;
        if (!answers.has(key)) answers.set(key, answer(name, args));
        return answers.get(key);
      },
      localQueryLogs: () => undefined,
      journal: () => undefined,
    }),
    mutation: (mutation: FunctionReference<"mutation">, args: Record<string, unknown> = {}) => change(getFunctionName(mutation), args),
    action: () => Promise.reject(new Error(NOT_IN_DEMO)),
    connectionState: () => connection,
    subscribeToConnectionState: () => () => {},
  };
  return client as unknown as ConvexReactClient;
}
