import { describe, expect, test } from "vitest";
import browser from "../services/sign-recognizer/tests/browser_mediapipe_landmarks.json";
import fixture from "../services/sign-recognizer/tests/esp32cam_victory_landmarks.json";
import { SignClassifier, type FrameResult, type Pt, type SignExample } from "./signClassifier";
import { STARTER_ASPECT, STARTER_SIGNS } from "./signTemplates";

const examples: SignExample[] = STARTER_SIGNS.flatMap((s) =>
  s.examples.map((ex) => ({ name: s.name, speak: s.name, aspect: STARTER_ASPECT, landmarks: ex.map(([x, y]) => ({ x, y })) })),
);
const clf = new SignClassifier(examples);
const A = 4 / 3;

// A stored template turned back into raw MediaPipe-style coords of a 4:3 photo
type Template = { name: string; points: Pt[] };
const live = (ex: Template): Pt[] => ex.points.map((p) => ({ x: 0.5 + (p.x * 0.15) / A, y: 0.5 + p.y * 0.15 }));
const tilted = (lm: Pt[], deg: number): Pt[] => {
  const a = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const cx = lm[0].x * A;
  const cy = lm[0].y;
  return lm.map((p) => {
    const x = p.x * A - cx;
    const y = p.y - cy;
    return { x: (cx + x * c - y * s) / A, y: cy + x * s + y * c };
  });
};
const templates = clf.templates;
const firstOf = (name: string) => templates.find((e) => e.name === name)!;

describe("SignClassifier", () => {
  test("every starter example recognises itself", () => {
    for (const ex of templates) expect(clf.classify(live(ex), A).sign).toBe(ex.name);
  });

  test.each([-30, -15, 15, 30])("camera tilt of %i degrees is corrected", (deg) => {
    for (const ex of templates) expect(clf.classify(tilted(live(ex), deg), A).sign).toBe(ex.name);
  });

  test("a mirrored hand is recognised", () => {
    for (const ex of templates) {
      expect(clf.classify(live(ex).map((p) => ({ x: 1 - p.x, y: p.y })), A).sign).toBe(ex.name);
    }
  });

  test("upside down is not silently corrected", () => {
    expect(clf.classify(tilted(live(firstOf("good")), 180), A).sign).not.toBe("good");
  });

  test("real ESP32-CAM victory is not read as three or four", () => {
    const results = Object.values(fixture.frames).map((lm) => clf.classify(lm, fixture.aspect));
    expect(results.map((r) => r.sign)).toEqual(results.map(() => "victory"));
    expect(clf.vote(results).sign).toBe("victory");
  });

  test("hand points found by MediaPipe in a real browser (phone path) read as the right signs", () => {
    // Produced by src/components/SignPhoneWorker.tsx readPhoto() on the Python test photos, headless Chromium
    const expected = { victory: "victory", thumbs_up: "good", thumbs_down: "Bad" } as const;
    for (const [photo, sign] of Object.entries(expected)) {
      const r = browser[photo as keyof typeof browser];
      expect(clf.classify(r.landmarks, r.aspect).sign).toBe(sign);
    }
  });

  test("a vote needs a majority", () => {
    const f = (sign: string): FrameResult => ({ handFound: true, sign, distance: 0.1, confidence: 0.7 });
    const none: FrameResult = { handFound: false, confidence: 0 };
    const [hello, four] = [f("Hello"), f("four")];
    expect(clf.vote([hello, hello, hello, four, none]).sign).toBe("Hello");
    expect(clf.vote([hello, hello, four, four, none]).sign).toBeUndefined();
    expect(clf.vote([hello, none, none, none, none]).sign).toBe("Hello");
    expect(clf.vote([hello, four, none, none, none]).sign).toBeUndefined();
    expect(clf.vote([hello, hello, four, none, none]).sign).toBe("Hello");
    expect(clf.vote([none, none]).reason).toBe("no hand found in any photo");
  });
});
