"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { t } from "@/i18n";

// Reads the teddy camera's photos on this phone. While the app is open it watches for
// a capture that is waiting to be read (signCamera.pendingForPhone), claims it, finds
// the hand in each photo with MediaPipe and sends the 21 hand points back. Convex then
// matches them against the signs and the teddy speaks. If this phone can't do it, Convex
// hands the photos to the Python sign service instead (signCamera.failReading).

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

type Point = { x: number; y: number };
export type Landmarker = { detect: (img: HTMLCanvasElement) => { landmarks: Point[][] }; close: () => void };
type Photo = { landmarks?: Point[]; aspect: number };

let landmarkerPromise: Promise<Landmarker> | null = null;

// Loaded once, only when there is something to read
function getLandmarker(): Promise<Landmarker> {
  landmarkerPromise ??= (async () => {
    const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
    const vision = await FilesetResolver.forVisionTasks(WASM_URL);
    const create = (delegate: "GPU" | "CPU") =>
      HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: "IMAGE",
        numHands: 1,
        minHandDetectionConfidence: 0.3,
      });
    return (await create("GPU").catch(() => create("CPU"))) as unknown as Landmarker;
  })().catch((e) => {
    landmarkerPromise = null; // try again next time
    throw e;
  });
  return landmarkerPromise;
}

/** One photo -> hand points + the aspect (width/height) of the image they refer to. */
export async function readPhoto(landmarker: Landmarker, url: string): Promise<Photo> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`photo download failed (${res.status})`);
  const bitmap = await createImageBitmap(await res.blob());
  const { width: w, height: h } = bitmap;
  const canvas = document.createElement("canvas");
  const draw = (pad: number) => {
    canvas.width = w;
    canvas.height = h + pad;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    if (pad) ctx.drawImage(bitmap, 0, h - 1, w, 1, 0, h, w, pad); // repeat the bottom row
    return landmarker.detect(canvas).landmarks?.[0];
  };
  // The palm detector needs the wrist: when the hand sits at the bottom edge, extend the photo downwards
  let hand = draw(0);
  let height = h;
  if (!hand) {
    const pad = Math.floor(h / 2);
    hand = draw(pad);
    height = h + pad;
  }
  bitmap.close();
  return hand ? { landmarks: hand.map((p) => ({ x: p.x, y: p.y })), aspect: w / height } : { aspect: w / h };
}

export default function SignPhoneWorker() {
  const pending = useQuery(api.signCamera.pendingForPhone);
  const claimReading = useMutation(api.signCamera.claimReading);
  const submitReading = useMutation(api.signCamera.submitReading);
  const failReading = useMutation(api.signCamera.failReading);
  const clientId = useRef("");
  const busy = useRef(false);
  const [working, setWorking] = useState(false);

  const captureId = pending?.captureId;
  useEffect(() => {
    if (!captureId || busy.current) return;
    busy.current = true;
    clientId.current ||= crypto.randomUUID();
    const me = clientId.current;
    void (async () => {
      let claimed = false;
      try {
        const job = await claimReading({ captureId, clientId: me });
        if (!job) return; // another phone got it
        claimed = true;
        setWorking(true);
        const landmarker = await getLandmarker();
        const photos: Photo[] = [];
        for (const url of job.urls) photos.push(await readPhoto(landmarker, url));
        await submitReading({ captureId, clientId: me, photos });
      } catch (e) {
        if (claimed) await failReading({ captureId, clientId: me, error: e instanceof Error ? e.message : String(e) }).catch(() => {});
      } finally {
        busy.current = false;
        setWorking(false);
      }
    })();
  }, [captureId, claimReading, submitReading, failReading]);

  if (!working) return null;
  return (
    <div
      role="status"
      style={{
        position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: "90px", zIndex: 50,
        padding: "8px 16px", borderRadius: "999px", backgroundColor: "#213592", color: "#fff",
        fontSize: "0.85rem", fontWeight: 600, boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
      }}
    >
      {t("Reading the sign on this phone…")}
    </div>
  );
}
