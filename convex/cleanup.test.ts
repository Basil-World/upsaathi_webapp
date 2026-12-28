/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import { FILE_LIFETIME_MS } from "./cleanup";

const modules = import.meta.glob("./**/*.ts");
const START = new Date("2026-12-28T10:00:00Z").getTime();

type T = ReturnType<typeof convexTest>;
const addCapture = (t: T) =>
  t.run(async (ctx) => {
    const storageId = await ctx.storage.store(new Blob(["photo"]));
    const id = await ctx.db.insert("sign_captures", {
      deviceId: "teddy-001", source: "app", status: "done", requestedFrames: 1, intervalMs: 400,
      frames: [{ storageId, index: 1, size: 5, receivedAt: Date.now() }], createdAt: Date.now(), sign: "Hello",
    });
    return { id, storageId };
  });
const addSpeech = (t: T) =>
  t.run(async (ctx) => {
    const storageId = await ctx.storage.store(new Blob(["wav"]));
    const id = await ctx.db.insert("hardware_commands", {
      action: "play_voice", payload: "Hi", status: "sent", timestamp: Date.now(), audioStorageId: storageId, audio_url: "https://x",
    });
    return { id, storageId };
  });
const files = (t: T) => t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).map((f) => f._id));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});

test("deletes day-old photos and speech, keeps newer ones, the history and board clips", async () => {
  const t = convexTest(schema, modules);
  const old = await addCapture(t);
  const oldSpeech = await addSpeech(t);
  const clip = await t.run(async (ctx) => {
    const storageId = await ctx.storage.store(new Blob(["clip"]));
    await ctx.db.insert("device_audio", { text: "Hello", voice: "en-IN|", storageId, createdAt: Date.now() });
    return storageId;
  });
  vi.setSystemTime(START + FILE_LIFETIME_MS + 1000);
  const recent = await addCapture(t);
  const recentSpeech = await addSpeech(t);

  expect(await t.mutation(internal.cleanup.deleteOldFiles, {})).toEqual({ photos: 1, audio: 1 });
  expect((await files(t)).sort()).toEqual([clip, recent.storageId, recentSpeech.storageId].sort());

  const captures = await t.query(api.signCamera.recentCaptures, {});
  expect(captures.find((c) => c._id === old.id)).toMatchObject({ sign: "Hello", frameUrls: [null] });
  expect(await t.query(api.health.getCommand, { id: oldSpeech.id })).toMatchObject({ payload: "Hi", audioUrl: null });
  // Nothing left to do the second time
  expect(await t.mutation(internal.cleanup.deleteOldFiles, {})).toEqual({ photos: 0, audio: 0 });
});

test("works through a backlog, even if a photo was already removed", async () => {
  const t = convexTest(schema, modules);
  const first = await addCapture(t);
  await t.run((ctx) => ctx.storage.delete(first.storageId));
  for (let i = 0; i < 59; i++) await addCapture(t);
  vi.setSystemTime(START + FILE_LIFETIME_MS + 1000);
  await t.mutation(internal.cleanup.deleteOldFiles, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await files(t)).toEqual([]);
});
