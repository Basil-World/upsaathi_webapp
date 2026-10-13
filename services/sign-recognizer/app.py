"""
HTTP API for the teddy sign recognizer.

POST /recognize   Authorization: Bearer <SIGN_SERVICE_TOKEN>
  {"frames": [{"url": "https://..."} | {"base64": "..."}],     (1-10 JPEG photos)
   "signs": [{"name": "Water", "speak": "I want water",          (optional; the signs
              "samples": [{"landmarks": [{"x","y"}]*21, "aspect": 1.333}]}]}  taught in the app)
  -> {"sign": "Water", "speak": "I want water", "confidence": 0.82, "votes": 4, "frames": 5,
      "framesWithHand": 5, "reason": null, "perFrame": [...]}
  Without "signs", the bundled signs.json is used.

POST /landmarks   same auth, {"frames": [...]}
  -> {"frames": [{"handFound": true, "landmarks": [{"x","y"}]*21, "aspect": 1.333}, ...]}
  Used to teach a sign from the teddy camera's photos.

GET /health       -> {"ok": true, "signs": 16, ...}

Convex calls /recognize after the ESP32-CAM has uploaded its photo sequence.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import os
import threading
import time
from typing import Optional

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, model_validator

from recognizer import DEFAULT_MODEL, DEFAULT_SIGNS, TEMPLATE_ASPECT, SignClassifier, SignRecognizer

MAX_FRAMES = 10
MAX_SIGNS = 200
MAX_SAMPLES_PER_SIGN = 200
MAX_FRAME_BYTES = 2 * 1024 * 1024
DOWNLOAD_TIMEOUT_S = 10.0

app = FastAPI(title="Upsaathi sign recognizer", version="1.0.0")
_recognizer: Optional[SignRecognizer] = None
_lock = threading.Lock()  # MediaPipe landmarker instances are not thread-safe


def recognizer() -> SignRecognizer:
    global _recognizer
    with _lock:
        if _recognizer is None:
            _recognizer = SignRecognizer(os.environ.get("SIGNS_PATH", DEFAULT_SIGNS), DEFAULT_MODEL)
        return _recognizer


def require_token(authorization: Optional[str] = Header(default=None)) -> None:
    expected = os.environ.get("SIGN_SERVICE_TOKEN")
    if not expected:
        raise HTTPException(503, "SIGN_SERVICE_TOKEN is not configured on the service")
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(supplied, expected):
        raise HTTPException(401, "invalid token")


class Frame(BaseModel):
    url: Optional[str] = None
    base64: Optional[str] = None

    @model_validator(mode="after")
    def one_source(self) -> "Frame":
        if bool(self.url) == bool(self.base64):
            raise ValueError("each frame needs exactly one of url or base64")
        if self.url and not self.url.startswith("https://"):
            raise ValueError("frame url must be https")
        return self


class Point(BaseModel):
    x: float
    y: float


class Sample(BaseModel):
    landmarks: list[Point] = Field(min_length=21, max_length=21)
    aspect: float = Field(gt=0.2, lt=5)


class SignSpec(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    speak: Optional[str] = Field(default=None, max_length=500)
    samples: list[Sample] = Field(min_length=1, max_length=MAX_SAMPLES_PER_SIGN)


class FramesRequest(BaseModel):
    frames: list[Frame] = Field(min_length=1, max_length=MAX_FRAMES)


class RecognizeRequest(FramesRequest):
    signs: Optional[list[SignSpec]] = Field(default=None, min_length=1, max_length=MAX_SIGNS)


_classifiers: dict[str, SignClassifier] = {}  # payload hash -> classifier (the set rarely changes)


def classifier_for(signs: Optional[list[SignSpec]]) -> Optional[SignClassifier]:
    if not signs:
        return None
    payload = [s.model_dump() for s in signs]
    key = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    clf = _classifiers.get(key)
    if clf is None:
        clf = SignClassifier.from_payload(payload)
        if len(_classifiers) >= 4:
            _classifiers.pop(next(iter(_classifiers)))
        _classifiers[key] = clf
    return clf


async def load_frame(client: httpx.AsyncClient, frame: Frame) -> bytes:
    if frame.base64:
        data = base64.b64decode(frame.base64.split(",", 1)[-1], validate=False)
    else:
        resp = await client.get(frame.url)
        if resp.status_code != 200:
            raise ValueError(f"download failed: HTTP {resp.status_code}")
        data = resp.content
    if len(data) > MAX_FRAME_BYTES:
        raise ValueError("frame too large")
    return data


@app.get("/health")
def health() -> dict:
    r = recognizer()
    return {"ok": True, "signs": sorted({s.name for s in r.classifier.signs}),
            "templateAspect": round(TEMPLATE_ASPECT, 4), "threshold": r.classifier.threshold}


async def load_frames(frames: list[Frame]) -> tuple[list[bytes], list[str]]:
    async with httpx.AsyncClient(timeout=DOWNLOAD_TIMEOUT_S, follow_redirects=True) as client:
        results = await asyncio.gather(*(load_frame(client, f) for f in frames), return_exceptions=True)
    images = [r for r in results if isinstance(r, bytes)]
    errors = [str(r)[:200] for r in results if not isinstance(r, bytes)]
    if not images:
        raise HTTPException(422, {"error": "no frame could be loaded", "details": errors})
    return images, errors


@app.post("/recognize", dependencies=[Depends(require_token)])
async def recognize(body: RecognizeRequest) -> dict:
    started = time.perf_counter()
    images, errors = await load_frames(body.frames)

    def run() -> dict:
        r = recognizer()
        with _lock:
            try:
                clf = classifier_for(body.signs)
            except ValueError as exc:
                raise HTTPException(422, str(exc))
            return r.recognize(images, clf).to_dict()

    out = await asyncio.to_thread(run)
    out["downloadErrors"] = errors
    out["elapsedMs"] = round((time.perf_counter() - started) * 1000)
    return out


@app.post("/landmarks", dependencies=[Depends(require_token)])
async def landmarks(body: FramesRequest) -> dict:
    started = time.perf_counter()
    images, errors = await load_frames(body.frames)

    def run() -> list[dict]:
        r = recognizer()
        with _lock:
            return r.landmarks(images)

    return {"frames": await asyncio.to_thread(run), "downloadErrors": errors,
            "elapsedMs": round((time.perf_counter() - started) * 1000)}
