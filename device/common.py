"""Shared helpers for the on-device sign reader: config, paths, HTTP, sign files.

Everything here uses only the Python standard library, so it runs on the board's
stock Python (3.9 or newer) without installing anything.
"""

from __future__ import annotations

import json
import os
import ssl
import sys
import urllib.error
import urllib.request
from typing import Any, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
AUDIO = os.path.join(DATA, "audio")
BUNDLE_FILE = os.path.join(DATA, "bundle.json")  # signs downloaded from the app (sync.py)
LOCAL_FILE = os.path.join(DATA, "local_signs.json")  # signs taught on the board (teach.py)
LOCAL_AUDIO = os.path.join(DATA, "local_audio")

# The classifier is shared with the cloud sign service. In the package it sits next to
# this file; in the repo it is read from services/sign-recognizer.
for path in (HERE, os.path.join(HERE, "..", "services", "sign-recognizer")):
    if os.path.exists(os.path.join(path, "recognizer.py")):
        sys.path.insert(0, os.path.abspath(path))
        break

DEFAULTS: dict[str, Any] = {
    "backend": "auto",  # npu (MaixPy on the SG2002 NPU) | cpu (OpenCV + MediaPipe) | auto: npu if MaixPy is there
    "npu_model": "/root/models/hand_landmarks.mud",
    "npu_width": 320,
    "npu_height": 224,
    "base_url": "",
    "device_id": "teddy-001",
    "upload_token": "",
    "teddy_key": "",  # this teddy's own key, from the software team
    "camera": 0,
    "width": 640,
    "height": 480,
    "flip": "none",  # none | horizontal | vertical | both
    "window": 6,  # recent frames looked at
    "votes_needed": 4,  # of those, how many must show the same sign
    "min_confidence": 0.15,
    "repeat_after_s": 4.0,  # same sign held this long is spoken again
    "play_command": "aplay -q {file}",
    "speak_command": "espeak -s 140 {text}",  # fallback when a sign has no clip
    "sync_every_s": 20,
    "teach_listener": True,
    "jpeg_quality": 85,
    "insecure_tls": False,
}


def load_config() -> dict[str, Any]:
    cfg = dict(DEFAULTS)
    for name in ("config.json",):
        path = os.path.join(HERE, name)
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                cfg.update(json.load(f))
    cfg["base_url"] = str(cfg.get("base_url") or "").rstrip("/")
    return cfg


def read_json(path: str, default: Any) -> Any:
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def write_json(path: str, data: Any) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, path)  # never leave a half-written file if the power goes


def http(cfg: dict[str, Any], method: str, path_or_url: str, body: Optional[bytes] = None,
         headers: Optional[dict[str, str]] = None, timeout: float = 15) -> tuple[int, bytes]:
    url = path_or_url if path_or_url.startswith("http") else cfg["base_url"] + path_or_url
    req = urllib.request.Request(url, data=body, method=method, headers=dict(headers or {}))
    if not path_or_url.startswith("http"):  # only ever sent to our own server
        for header, setting in (("x-upload-token", "upload_token"), ("x-teddy-key", "teddy_key")):
            if cfg.get(setting):
                req.add_header(header, cfg[setting])
    ctx = ssl._create_unverified_context() if cfg.get("insecure_tls") else None
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as res:
            return res.status, res.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def load_sign_payload() -> tuple[list[dict], dict[str, str], Optional[str]]:
    """All signs (downloaded + taught on the board) in the classifier's payload format,
    a map speak text -> WAV path, and the downloaded bundle's version."""
    bundle = read_json(BUNDLE_FILE, {})
    local = read_json(LOCAL_FILE, {"signs": []})
    clips: dict[str, str] = {}
    for a in bundle.get("audio", []):
        path = os.path.join(AUDIO, a["file"])
        if os.path.exists(path):
            clips[a["text"]] = path
    signs: dict[str, dict] = {}
    for s in bundle.get("signs", []):
        signs[s["name"].lower()] = {"name": s["name"], "speak": s["speak"], "samples": list(s["samples"])}
    for s in local.get("signs", []):
        key = s["name"].lower()
        if key in signs:  # taught on the board too: add the board's examples to the app's
            signs[key]["samples"].extend(s["samples"])
            if s.get("clip"):
                s = dict(s, speak=signs[key]["speak"])  # the recording is for the app's words
        else:
            signs[key] = {"name": s["name"], "speak": s["speak"], "samples": list(s["samples"])}
        if s.get("clip") and os.path.exists(os.path.join(LOCAL_AUDIO, s["clip"])):
            clips[s["speak"]] = os.path.join(LOCAL_AUDIO, s["clip"])  # a recorded voice wins
    return list(signs.values()), clips, bundle.get("version")


def open_vision(cfg: dict[str, Any]):
    """(camera, hand detector, mode). NPU mode when MaixPy is installed (or asked for),
    otherwise OpenCV + MediaPipe on the CPU."""
    backend = str(cfg.get("backend") or "auto").lower()
    if backend in ("npu", "auto"):
        try:
            import vision_npu
        except ImportError as e:
            if backend == "npu":
                raise RuntimeError(f"NPU mode needs the MaixPy system image ({e}). "
                                   'Set "backend": "cpu" in config.json to use the CPU.') from e
        else:
            detector = vision_npu.HandDetector(cfg)
            return vision_npu.Camera(cfg, detector), detector, "npu"
    import vision
    return vision.Camera(cfg), vision.HandDetector(), "cpu"
