"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Story } from "../../convex/storyData";
import { readingMs } from "@/utils/voice";

type CommandId = Id<"hardware_commands">;
const FETCH_MS = 45_000; // the teddy checks every ~10 s, and may still be reading another page
const NO_ACK_MS = 15_000; // extra time before assuming a page was read, if the teddy never says so

/**
 * Reads a story on the teddy, page by page. The next page is sent while the current one is
 * being read, so there is no long gap. `active` false holds back pages that aren't read yet.
 */
export function useTeddyReading({ story, page, active, onRead, onFail }: { story: Story; page: number; active: boolean; onRead: () => void; onFail: () => void }) {
  const readPage = useMutation(api.stories.readPage);
  const cancelPages = useMutation(api.stories.cancelPages);
  const asked = useRef(new Map<number, { id?: CommandId }>());
  const [ids, setIds] = useState<Partial<Record<number, CommandId>>>({});
  const currentId = ids[page];
  const nextId = ids[page + 1];
  const current = useQuery(api.health.getCommand, currentId ? { id: currentId } : "skip");
  const next = useQuery(api.health.getCommand, nextId ? { id: nextId } : "skip");

  const callbacks = useRef({ onRead, onFail });
  useEffect(() => {
    callbacks.current = { onRead, onFail };
  });

  const reading = current?.status === "sent";
  const wantNext = reading && page + 1 < story.pages.length;
  useEffect(() => {
    if (!active) return;
    for (const p of wantNext ? [page, page + 1] : [page]) {
      if (asked.current.has(p)) continue;
      const ask: { id?: CommandId } = {};
      asked.current.set(p, ask);
      readPage({ story: story.id, page: p }).then(
        (id) => {
          if (asked.current.get(p) !== ask) return void cancelPages({ ids: [id] }).catch(console.error); // stopped meanwhile
          ask.id = id;
          setIds((all) => ({ ...all, [p]: id }));
        },
        (error) => {
          console.warn("The teddy can't read this page", error);
          if (asked.current.get(p) !== ask) return;
          asked.current.delete(p);
          if (p === page) callbacks.current.onFail();
        },
      );
    }
  }, [active, wantNext, page, story.id, readPage, cancelPages]);

  /** Takes back pages the teddy hasn't fetched. A page it is reading stays. */
  const takeBack = useCallback(
    (keep?: number) => {
      const waiting = [...asked.current].filter(([p]) => p !== keep);
      waiting.forEach(([p]) => asked.current.delete(p));
      const list = waiting.flatMap(([, a]) => a.id ?? []).slice(-10); // earlier ones were read long ago
      if (list.length) cancelPages({ ids: list }).catch(console.error);
      return new Set(waiting.map(([p]) => p));
    },
    [cancelPages],
  );
  useEffect(() => () => void takeBack(), [takeBack]);

  /** Call when pausing, jumping to another page or closing the story. */
  const stop = (keepCurrent: boolean) => {
    const gone = takeBack(keepCurrent && reading ? page : undefined);
    setIds((all) => Object.fromEntries(Object.entries(all).filter(([p]) => !gone.has(Number(p)))));
  };

  const failed = current === null || ["failed", "expired", "cancelled"].includes(current?.status ?? "");
  const read = !!current?.ackedAt || next?.status === "sent"; // it only fetches a page after finishing the last
  const text = story.pages[page].text;
  useEffect(() => {
    if (!active) return;
    const wait = failed ? 0 : read ? 400 : reading ? readingMs(text) + NO_ACK_MS : FETCH_MS;
    const id = setTimeout(() => (read || (reading && !failed) ? callbacks.current.onRead() : callbacks.current.onFail()), wait);
    return () => clearTimeout(id);
  }, [active, failed, read, reading, text]);

  return { reading, stop };
}
