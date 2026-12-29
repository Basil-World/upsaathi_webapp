/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import { MAX_SPEECH_CHARS } from "./speaker";
import { STORIES } from "./storyData";

const modules = import.meta.glob("./**/*.ts");
const START = new Date("2026-10-11T10:00:00Z").getTime();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});

test("results are listed newest first, from the asked moment on", async () => {
  const t = convexTest(schema, modules);
  await t.mutation(api.play.record, { game: "story", item: "sleepy-moon", result: "done" });
  vi.setSystemTime(START + 5000);
  await t.mutation(api.play.record, { game: "move", item: "crab-hold", result: "done", level: 1, amount: 10 });
  vi.setSystemTime(START + 6000);
  await t.mutation(api.play.record, { game: "speech", item: "m:mango", result: "tried" });
  const rows = await t.query(api.play.recent, { since: START + 1000 });
  expect(rows.map((r) => r.item)).toEqual(["m:mango", "crab-hold"]);
  expect(rows[1]).toMatchObject({ game: "move", level: 1, amount: 10, at: START + 5000 });
});

describe("stories on the teddy", () => {
  test("every page fits in one message, and no two pages are the same", () => {
    const pages = STORIES.flatMap((s) => s.pages.map((p) => p.text));
    for (const text of pages) expect(text.length).toBeLessThanOrEqual(MAX_SPEECH_CHARS);
    expect(new Set(pages).size).toBe(pages.length);
  });

  test("queues exactly the page asked for, and refuses anything else", async () => {
    const t = convexTest(schema, modules);
    const id = await t.mutation(api.stories.readPage, { story: "sleepy-moon", page: 1 });
    expect(await t.query(api.health.getCommand, { id })).toMatchObject({ status: "generating", payload: STORIES[0].pages[1].text });
    await expect(t.mutation(api.stories.readPage, { story: "sleepy-moon", page: 99 })).rejects.toThrow("no such page");
    await expect(t.mutation(api.stories.readPage, { story: "x", page: 0 })).rejects.toThrow("no such page");
  });

  test("a cancelled page never reaches the teddy, even if its speech is finished afterwards", async () => {
    const t = convexTest(schema, modules);
    const id = await t.mutation(api.stories.readPage, { story: "sleepy-moon", page: 0 });
    await t.mutation(api.stories.cancelPages, { ids: [id] });
    const storageId = await t.run((ctx) => ctx.storage.store(new Blob(["wav"])));
    await t.mutation(internal.speaker.markAudioReady, { id, storageId });
    expect(await t.mutation(internal.speaker.claimNext, { deviceId: "teddy-esp32" })).toBeNull();
    // The finished speech is kept, so the page is ready the next time
    const again = await t.mutation(api.stories.readPage, { story: "sleepy-moon", page: 0 });
    expect(await t.query(api.health.getCommand, { id: again })).toMatchObject({ status: "pending", audioUrl: await t.run((ctx) => ctx.storage.getUrl(storageId)) });
  });

  test("cancelling can't stop a reminder", async () => {
    const t = convexTest(schema, modules);
    const id = await t.run((ctx) => ctx.db.insert("hardware_commands", { action: "play_voice", payload: "Time for medicine", status: "pending", timestamp: START }));
    await t.mutation(api.stories.cancelPages, { ids: [id] });
    expect(await t.query(api.health.getCommand, { id })).toMatchObject({ status: "pending" });
  });
});
