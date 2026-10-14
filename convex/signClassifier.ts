// Sign matcher: 21 MediaPipe hand points per photo -> which sign, voted across photos.
// TypeScript port of services/sign-recognizer/recognizer.py (SignClassifier), so the
// app can recognise signs from hand points found on the phone, without the Python
// service. Keep the two in step: same constants, same maths.

export type Pt = { x: number; y: number };
type P = [number, number];

export type SignExample = { name: string; speak: string; landmarks: Pt[]; aspect: number };

export type FrameResult = {
  handFound: boolean;
  sign?: string;
  distance?: number;
  confidence: number;
  runnerUp?: string;
};

export type Recognition = {
  sign?: string;
  speak?: string;
  confidence: number;
  votes: number;
  frames: number;
  framesWithHand: number;
  reason?: string;
  perFrame: FrameResult[];
};

const MAX_TILT_DEG = 35;
export const DISTANCE_THRESHOLD = 0.35; // mean landmark distance, in palm lengths
const K_NEAREST = 3;
const AMBIGUITY_MARGIN = 0.03;
const FINGER_PENALTY = 0.12;

// ─── geometry ────────────────────────────────────────────────────────────────

/** x is a fraction of image width, y of height: scale x so both are in image heights. */
const toPixelSpace = (lm: Pt[], aspect: number): P[] => lm.map((p) => [p.x * aspect, p.y]);

/** Wrist at origin, palm length (wrist -> middle MCP) = 1, optionally mirrored. */
function normalize(points: P[], mirror = false): { pts: P[]; angle: number } | null {
  if (points.length !== 21) return null;
  const [wx, wy] = points[0];
  const pts: P[] = points.map(([x, y]) => [(x - wx) * (mirror ? -1 : 1), y - wy]);
  const [vx, vy] = pts[9];
  const scale = Math.hypot(vx, vy);
  if (scale < 1e-6) return null;
  return { pts: pts.map(([x, y]) => [x / scale, y / scale]), angle: Math.atan2(vy, vx) };
}

function rotate(points: P[], phi: number): P[] {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  return points.map(([x, y]) => [x * c - y * s, x * s + y * c]);
}

/** Rotation turning the live palm towards the example's, limited to MAX_TILT_DEG. */
function tiltBetween(live: number, example: number): number {
  const twoPi = 2 * Math.PI;
  const phi = ((((example - live + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
  const limit = (MAX_TILT_DEG * Math.PI) / 180;
  return Math.max(-limit, Math.min(limit, phi));
}

const meanDistance = (a: P[], b: P[]) => a.reduce((sum, [ax, ay], i) => sum + Math.hypot(ax - b[i][0], ay - b[i][1]), 0) / a.length;

// (tip, pip) landmark indices, thumb first
const FINGERS: [number, number][] = [[4, 3], [8, 6], [12, 10], [16, 14], [20, 18]];

/** 1 extended, -1 folded, 0 unclear: thumb, index, middle, ring, pinky. */
function fingerStates(points: P[]): number[] {
  const d = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  return FINGERS.map(([tip, pip], i) => {
    if (i === 0) {
      const ratio = d(points[tip], points[17]) / Math.max(d(points[pip], points[17]), 1e-6);
      return ratio >= 1.1 ? 1 : ratio <= 0.65 ? -1 : 0;
    }
    const ratio = d(points[tip], points[0]) / Math.max(d(points[pip], points[0]), 1e-6);
    return ratio >= 1.15 ? 1 : ratio <= 0.95 ? -1 : 0;
  });
}

const fingerMismatches = (a: number[], b: number[]) => a.filter((x, i) => x * b[i] === -1).length;

// ─── classifier ──────────────────────────────────────────────────────────────

type Prepared = { name: string; speak: string; pts: P[]; angle: number; fingers: number[] };

export class SignClassifier {
  private readonly examples: Prepared[];

  constructor(examples: SignExample[], readonly threshold = DISTANCE_THRESHOLD) {
    this.examples = [];
    for (const ex of examples) {
      if (ex.landmarks.length !== 21) continue;
      const n = normalize(toPixelSpace(ex.landmarks, ex.aspect));
      if (!n) continue;
      this.examples.push({ name: ex.name, speak: ex.speak || ex.name, pts: n.pts, angle: n.angle, fingers: fingerStates(n.pts) });
    }
  }

  /** Palm-normalised examples (wrist at 0, palm length 1); used by tests. */
  get templates(): { name: string; points: Pt[] }[] {
    return this.examples.map((e) => ({ name: e.name, points: e.pts.map(([x, y]) => ({ x, y })) }));
  }

  get size() {
    return this.examples.length;
  }

  speakFor(name: string): string {
    return this.examples.find((e) => e.name === name)?.speak ?? name;
  }

  /** One hand: 21 MediaPipe points (0..1) in a photo of width/height `aspect`. */
  classify(landmarks: Pt[], aspect: number): FrameResult {
    const raw = toPixelSpace(landmarks, aspect);
    const lives = [false, true].map((m) => ({ n: normalize(raw, m), m }));
    if (!lives[0].n || this.examples.length === 0) return { handFound: true, confidence: 0 };
    const liveFingers = fingerStates(raw);

    const perSign = new Map<string, number[]>();
    for (const ex of this.examples) {
      const penalty = FINGER_PENALTY * fingerMismatches(liveFingers, ex.fingers);
      let best = Infinity;
      for (const { n } of lives) {
        if (!n) continue;
        best = Math.min(best, meanDistance(rotate(n.pts, tiltBetween(n.angle, ex.angle)), ex.pts) + penalty);
      }
      perSign.set(ex.name, [...(perSign.get(ex.name) ?? []), best]);
    }
    // Mean of the nearest examples; average more only once a sign has plenty of
    // examples, so a sign recorded in a few different ways isn't penalised.
    const ranked = [...perSign.entries()]
      .map(([name, ds]) => {
        ds.sort((a, b) => a - b);
        const k = ds.slice(0, Math.max(1, Math.min(K_NEAREST, Math.floor(ds.length / 3))));
        return { name, dist: k.reduce((a, b) => a + b, 0) / k.length };
      })
      .sort((a, b) => a.dist - b.dist);

    const [best, runner] = ranked;
    if (best.dist > this.threshold) return { handFound: true, distance: best.dist, confidence: 0, runnerUp: best.name };
    let confidence = Math.max(0, 1 - best.dist / this.threshold);
    if (runner && runner.dist - best.dist < AMBIGUITY_MARGIN) confidence *= 0.5; // nearly tied
    return { handFound: true, sign: best.name, distance: best.dist, confidence, runnerUp: runner?.name };
  }

  /** Majority vote: more than half of the matched photos, and 2+ votes when 2+ photos show a hand. */
  vote(frames: FrameResult[]): Recognition {
    const withHand = frames.filter((f) => f.handFound);
    const matched = withHand.filter((f) => f.sign);
    const base = { frames: frames.length, framesWithHand: withHand.length, perFrame: frames };
    if (withHand.length === 0) return { ...base, confidence: 0, votes: 0, reason: "no hand found in any photo" };
    if (matched.length === 0) return { ...base, confidence: 0, votes: 0, reason: "hand found but no trained sign matched" };

    const counts = new Map<string, number>();
    for (const f of matched) counts.set(f.sign!, (counts.get(f.sign!) ?? 0) + 1);
    const minDist = (name: string) => Math.min(...matched.filter((f) => f.sign === name).map((f) => f.distance ?? Infinity));
    const [winner, votes] = [...counts.entries()].sort((a, b) => b[1] - a[1] || minDist(a[0]) - minDist(b[0]))[0];
    const needed = withHand.length >= 2 ? 2 : 1;
    if (votes * 2 <= matched.length || votes < needed) {
      const summary = [...counts.entries()].map(([k, v]) => `${k}: ${v}`).join(", ");
      return { ...base, confidence: 0, votes, reason: `photos disagree (${summary})` };
    }
    const conf =
      (matched.filter((f) => f.sign === winner).reduce((a, f) => a + f.confidence, 0) / votes) * (votes / withHand.length);
    return { ...base, sign: winner, speak: this.speakFor(winner), confidence: conf, votes };
  }
}
