"""
Sign recognition for the teddy's ESP32-CAM.

photo (JPEG) -> MediaPipe hand landmarks -> nearest-example classifier -> vote across frames

Each sign has one or more examples: 21 MediaPipe landmarks in the normalized image
coordinates of the camera that recorded it (plus that image's width/height). The
app stores the examples in Convex and sends them with every request, so a newly
taught sign is recognised immediately, without retraining or redeploying.
signs.json (the 15 signs recorded with the sign_to_speech browser webcam) is the
fallback when a request carries no signs.

A photo's distance to a sign is the mean of its closest examples (up to K_NEAREST).

Improvements over sign_to_speech/backend/vision/classifier.py:
- Aspect ratio: landmarks are converted to true pixel proportions, so QVGA
  (320x240), VGA and square photos all compare correctly with the templates.
- Tilt: the photo's hand is rotated to the template's orientation when they
  differ by up to MAX_TILT_DEG (a tilted camera or hand). Larger differences are
  NOT undone, so signs that differ only by orientation (thumbs up "good" vs
  thumbs down) stay distinguishable.
- Mirroring: each hand is also tried mirrored, so left/right hands and mirrored
  camera images still match.
- Confidence is real (distance relative to the threshold, reduced when the
  runner-up sign is almost as close) instead of being clamped to 80-99%.
- Several frames are combined by majority vote.
"""

from __future__ import annotations

import json
import math
import os
from collections import Counter
from dataclasses import dataclass, field
from typing import Iterable, Optional, Sequence

Point = tuple[float, float]

# Width/height of the webcam the templates were recorded with. sign_to_speech asks
# for 640x480, but measured against real photos the templates fit 16:9 best
# (laptop webcams typically deliver 1280x720). Override with TEMPLATE_ASPECT.
TEMPLATE_ASPECT = float(os.environ.get("TEMPLATE_ASPECT", 16 / 9))
MAX_TILT_DEG = 35.0  # camera/hand tilt that is corrected
DISTANCE_THRESHOLD = float(os.environ.get("SIGN_DISTANCE_THRESHOLD", 0.35))  # mean landmark distance, palm lengths
K_NEAREST = 3  # examples per sign averaged into its distance
AMBIGUITY_MARGIN = 0.03  # runner-up this close to the best -> confidence reduced
# Added to the distance for each finger that is clearly extended in the photo but
# clearly folded in the template (or the reverse). Without it, signs that differ by
# one finger (victory / three / four) score almost the same on overall shape.
FINGER_PENALTY = 0.12


@dataclass
class Sign:
    """One example of a sign (a sign can have many)."""
    id: int
    name: str
    ml_name: str
    emoji: str
    speak: str  # what the teddy says for this sign
    points: list[Point]  # normalized: wrist at origin, palm length 1
    angle: float  # direction of the palm vector (wrist -> middle MCP), radians
    fingers: tuple[int, ...] = ()  # finger_states(): thumb..pinky, 1 extended / -1 folded / 0 unclear


@dataclass
class FrameResult:
    hand_found: bool
    sign: Optional[str] = None
    distance: Optional[float] = None
    confidence: float = 0.0
    mirrored: bool = False
    runner_up: Optional[str] = None
    error: Optional[str] = None

    def to_dict(self) -> dict:
        d = {"handFound": self.hand_found, "sign": self.sign, "confidence": round(self.confidence, 3)}
        if self.distance is not None:
            d["distance"] = round(self.distance, 4)
        if self.runner_up:
            d["runnerUp"] = self.runner_up
        if self.mirrored:
            d["mirrored"] = True
        if self.error:
            d["error"] = self.error
        return d


@dataclass
class Recognition:
    sign: Optional[str]
    ml_name: Optional[str]
    emoji: Optional[str]
    speak: Optional[str]
    confidence: float
    votes: int
    frames: int
    frames_with_hand: int
    per_frame: list[FrameResult] = field(default_factory=list)
    reason: Optional[str] = None

    def to_dict(self) -> dict:
        return {
            "sign": self.sign,
            "mlName": self.ml_name,
            "emoji": self.emoji,
            "speak": self.speak,
            "confidence": round(self.confidence, 3),
            "votes": self.votes,
            "frames": self.frames,
            "framesWithHand": self.frames_with_hand,
            "reason": self.reason,
            "perFrame": [f.to_dict() for f in self.per_frame],
        }


# ─── geometry ────────────────────────────────────────────────────────────────

def to_pixel_space(landmarks: Sequence[dict], aspect: float) -> list[Point]:
    """MediaPipe x is a fraction of image width and y of image height. Multiply x
    by width/height so both axes are in the same unit (image heights)."""
    return [(float(p["x"]) * aspect, float(p["y"])) for p in landmarks]


def normalize(points: Sequence[Point], mirror: bool = False) -> tuple[list[Point], float]:
    """Wrist at origin, palm length (wrist -> middle MCP) = 1, optionally mirrored
    left-right. Returns the points and the palm vector's angle."""
    if len(points) != 21:
        raise ValueError(f"expected 21 landmarks, got {len(points)}")
    wx, wy = points[0]
    pts = [((x - wx) * (-1 if mirror else 1), y - wy) for x, y in points]
    vx, vy = pts[9]
    scale = math.hypot(vx, vy)
    if scale < 1e-6:
        raise ValueError("degenerate hand (zero palm length)")
    return [(x / scale, y / scale) for x, y in pts], math.atan2(vy, vx)


def rotate(points: Sequence[Point], phi: float) -> list[Point]:
    c, s = math.cos(phi), math.sin(phi)
    return [(x * c - y * s, x * s + y * c) for x, y in points]


def tilt_between(live_angle: float, template_angle: float, max_tilt_deg: float = MAX_TILT_DEG) -> float:
    """Rotation that turns the live palm towards the template's, limited to max_tilt_deg."""
    phi = (template_angle - live_angle + math.pi) % (2 * math.pi) - math.pi
    limit = math.radians(max_tilt_deg)
    return max(-limit, min(limit, phi))


def mean_distance(a: Sequence[Point], b: Sequence[Point]) -> float:
    return sum(math.hypot(ax - bx, ay - by) for (ax, ay), (bx, by) in zip(a, b)) / len(a)


# (tip, pip, mcp) landmark indices, thumb first
_FINGERS = ((4, 3, 2), (8, 6, 5), (12, 10, 9), (16, 14, 13), (20, 18, 17))


def finger_states(points: Sequence[Point]) -> tuple[int, ...]:
    """1 = extended, -1 = folded, 0 = unclear, for thumb, index, middle, ring, pinky.

    A finger is extended when its tip is clearly farther from the wrist than its
    middle joint. The thumb is extended when its tip is clearly farther from the
    pinky base than its own middle joint. Rotation, scale and mirror invariant."""
    def d(a: Point, b: Point) -> float:
        return math.hypot(a[0] - b[0], a[1] - b[1])

    out = []
    for i, (tip, pip, _mcp) in enumerate(_FINGERS):
        if i == 0:
            ratio = d(points[tip], points[17]) / max(d(points[pip], points[17]), 1e-6)
            out.append(1 if ratio >= 1.1 else -1 if ratio <= 0.65 else 0)
        else:
            ratio = d(points[tip], points[0]) / max(d(points[pip], points[0]), 1e-6)
            out.append(1 if ratio >= 1.15 else -1 if ratio <= 0.95 else 0)
    return tuple(out)


def finger_mismatches(a: Sequence[int], b: Sequence[int]) -> int:
    return sum(1 for x, y in zip(a, b) if x * y == -1)


# ─── classifier ──────────────────────────────────────────────────────────────

class SignClassifier:
    def __init__(self, signs: Iterable[dict], template_aspect: float = TEMPLATE_ASPECT,
                 threshold: float = DISTANCE_THRESHOLD):
        self.threshold = threshold
        self.signs: list[Sign] = []
        for s in signs:
            lm = s.get("landmarks") or []
            if len(lm) != 21:
                continue
            try:
                points, angle = normalize(to_pixel_space(lm, float(s.get("aspect") or template_aspect)))
            except ValueError:
                continue  # degenerate example
            self.signs.append(Sign(
                id=int(s.get("id", len(self.signs))),
                name=s["name"],
                ml_name=s.get("mlName") or s["name"],
                emoji=s.get("emoji") or "",
                speak=s.get("speak") or s["name"],
                points=points,
                angle=angle,
                fingers=finger_states(points),
            ))
        if not self.signs:
            raise ValueError("no usable sign templates")

    @classmethod
    def from_file(cls, path: str, **kwargs) -> "SignClassifier":
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return cls(data["signs"] if isinstance(data, dict) else data, **kwargs)

    @classmethod
    def from_payload(cls, signs: Iterable[dict], **kwargs) -> "SignClassifier":
        """Convex format: [{name, speak, samples: [{landmarks: [{x,y}]*21, aspect}]}]"""
        flat = []
        for s in signs:
            for ex in s.get("samples") or []:
                flat.append({"name": s["name"], "speak": s.get("speak"), "emoji": s.get("emoji"),
                             "landmarks": ex.get("landmarks"), "aspect": ex.get("aspect")})
        return cls(flat, **kwargs)

    def by_name(self, name: str) -> Sign:
        return next(s for s in self.signs if s.name == name)

    def classify(self, landmarks: Sequence[dict], image_aspect: float) -> FrameResult:
        """Classify one hand. landmarks: 21 MediaPipe points (x,y in 0..1)."""
        raw = to_pixel_space(landmarks, image_aspect)
        live_fingers = finger_states(raw)
        per_example: dict[str, list[tuple[float, bool]]] = {}  # sign name -> [(distance, mirrored)]
        lives = [normalize(raw, mirror=m) + (m,) for m in (False, True)]
        for sign in self.signs:
            penalty = FINGER_PENALTY * finger_mismatches(live_fingers, sign.fingers)
            d, mirror = min((mean_distance(rotate(live, tilt_between(angle, sign.angle)), sign.points) + penalty, m)
                            for live, angle, m in lives)
            per_example.setdefault(sign.name, []).append((d, mirror))
        best: dict[str, tuple[float, bool]] = {}  # sign name -> (mean of K nearest, mirrored of nearest)
        for name, ds in per_example.items():
            ds.sort()
            # Average more neighbours only once a sign has plenty of examples, so a
            # sign recorded in a few different ways is not penalised for its variety.
            k = ds[:max(1, min(K_NEAREST, len(ds) // 3))]
            best[name] = (sum(d for d, _ in k) / len(k), k[0][1])
        ranked = sorted(best.items(), key=lambda kv: kv[1][0])
        (name, (dist, mirrored)), runner = ranked[0], ranked[1] if len(ranked) > 1 else None
        if dist > self.threshold:
            return FrameResult(hand_found=True, distance=dist, runner_up=name)
        confidence = max(0.0, 1.0 - dist / self.threshold)
        if runner and runner[1][0] - dist < AMBIGUITY_MARGIN:
            confidence *= 0.5  # nearly tied with another sign
        return FrameResult(hand_found=True, sign=name, distance=dist, confidence=confidence,
                           mirrored=mirrored, runner_up=runner[0] if runner else None)

    def vote(self, frames: list[FrameResult]) -> Recognition:
        """Majority vote: the winning sign needs more than half of the frames that
        matched anything, and at least 2 votes when 2+ frames show a hand."""
        with_hand = [f for f in frames if f.hand_found]
        matched = [f for f in with_hand if f.sign]
        base = dict(frames=len(frames), frames_with_hand=len(with_hand), per_frame=frames)
        if not with_hand:
            return Recognition(None, None, None, None, 0.0, 0, reason="no hand found in any photo", **base)
        if not matched:
            return Recognition(None, None, None, None, 0.0, 0, reason="hand found but no trained sign matched", **base)
        counts = Counter(f.sign for f in matched)
        top = sorted(counts.items(), key=lambda kv: (-kv[1], min(f.distance for f in matched if f.sign == kv[0])))
        winner, votes = top[0]
        needed_votes = 2 if len(with_hand) >= 2 else 1
        if votes * 2 <= len(matched) or votes < needed_votes:
            return Recognition(None, None, None, None, 0.0, votes,
                               reason=f"photos disagree ({dict(counts)})", **base)
        sign = self.by_name(winner)
        conf = sum(f.confidence for f in matched if f.sign == winner) / votes * (votes / len(with_hand))
        return Recognition(winner, sign.ml_name, sign.emoji, sign.speak, conf, votes, **base)


# ─── hand detection (MediaPipe) ──────────────────────────────────────────────

class HandDetector:
    """Wraps MediaPipe Hand Landmarker (image mode)."""

    def __init__(self, model_path: str):
        import mediapipe as mp  # imported lazily so the classifier can be used without it
        from mediapipe.tasks.python import BaseOptions, vision

        self._mp = mp
        self._landmarker = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=model_path),
            running_mode=vision.RunningMode.IMAGE,
            num_hands=2,
            min_hand_detection_confidence=0.4,
            min_hand_presence_confidence=0.4,
        ))

    def detect(self, image_bytes: bytes) -> tuple[Optional[list[dict]], float]:
        """Returns (landmarks of the most confident hand or None, image aspect)."""
        import cv2
        import numpy as np

        img = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("not a decodable image")
        found = self._detect(img)
        if found[0] is None:
            # The palm detector needs the wrist. When the hand is at the bottom edge of
            # the photo (wrist cut off), extending the image downwards often recovers it.
            pad = img.shape[0] // 2
            found = self._detect(cv2.copyMakeBorder(img, 0, pad, 0, 0, cv2.BORDER_REPLICATE))
        return found

    def _detect(self, img) -> tuple[Optional[list[dict]], float]:
        import cv2

        h, w = img.shape[:2]
        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        result = self._landmarker.detect(self._mp.Image(image_format=self._mp.ImageFormat.SRGB, data=rgb))
        if not result.hand_landmarks:
            return None, w / h
        scores = [hd[0].score if hd else 0.0 for hd in result.handedness]
        best = max(range(len(result.hand_landmarks)), key=lambda i: scores[i])
        return [{"x": p.x, "y": p.y, "z": p.z} for p in result.hand_landmarks[best]], w / h

    def close(self) -> None:
        self._landmarker.close()


class SignRecognizer:
    def __init__(self, signs_path: str, model_path: str):
        self.classifier = SignClassifier.from_file(signs_path)
        self.detector = HandDetector(model_path)

    def landmarks(self, images: list[bytes]) -> list[dict]:
        """Per photo: {handFound, landmarks, aspect} (used to teach a sign)."""
        out = []
        for data in images:
            try:
                lm, aspect = self.detector.detect(data)
            except Exception as exc:
                out.append({"handFound": False, "error": str(exc)[:200]})
                continue
            out.append({"handFound": lm is not None, "aspect": round(aspect, 5),
                        "landmarks": [{"x": round(p["x"], 5), "y": round(p["y"], 5)} for p in lm] if lm else None})
        return out

    def recognize(self, images: list[bytes], classifier: Optional[SignClassifier] = None) -> Recognition:
        clf = classifier or self.classifier
        frames: list[FrameResult] = []
        for data in images:
            try:
                landmarks, aspect = self.detector.detect(data)
            except Exception as exc:  # corrupt JPEG etc. — skip the frame, keep the rest
                frames.append(FrameResult(hand_found=False, error=str(exc)[:200]))
                continue
            frames.append(clf.classify(landmarks, aspect) if landmarks else FrameResult(hand_found=False))
        return clf.vote(frames)


HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_SIGNS = os.path.join(HERE, "signs.json")
DEFAULT_MODEL = os.environ.get("HAND_MODEL_PATH", os.path.join(HERE, "models", "hand_landmarker.task"))
