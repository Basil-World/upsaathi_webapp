"use client";

import { useEffect, useRef, useState } from "react";

const MAX_MS = 6_000;

/** Records a few seconds to listen back to. Kept in memory only: never saved or sent. */
export function useRecorder() {
  const [state, setState] = useState<"idle" | "starting" | "recording" | "blocked">("idle");
  const [url, setUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const start = async () => {
    setUrl(null);
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach((t) => t.stop());
      if (!alive.current) return release(); // closed while the phone was asking for permission
      const rec = new MediaRecorder(stream);
      const parts: Blob[] = [];
      const limit = setTimeout(() => rec.state === "recording" && rec.stop(), MAX_MS);
      rec.ondataavailable = (e) => parts.push(e.data);
      rec.onstop = () => {
        clearTimeout(limit);
        release();
        if (!alive.current) return;
        setUrl(URL.createObjectURL(new Blob(parts, { type: rec.mimeType })));
        setState("idle");
      };
      recorder.current = rec;
      rec.start();
      setState("recording");
    } catch (error) {
      console.warn("Can't record", error);
      if (alive.current) setState("blocked");
    }
  };
  const stop = () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  };
  return { state, url, start, stop };
}
