"""Online helper thread for main.py (only does anything while the board has internet).

1. Teaching from the app: the board acts as the "teddy camera". When a parent taps
   "Teach with teddy" on a sign in the app, the board picks the request up
   (GET /api/camera-trigger, polled every second), takes the photos with its own
   camera and uploads them (POST /api/camera-snapshot). The app then saves the hand
   points as examples of that sign, the same as with the ESP32-CAM, but recorded
   with the camera that will read the sign.
2. Keeping signs fresh: every sync_every_s seconds it downloads the sign set again
   (sync.py), and main.py reloads it when something changed.

Without internet both fail quietly and recognition carries on offline.
"""

from __future__ import annotations

import json
import threading
import time

import cv2

from common import http
from sync import sync


class OnlineHelper(threading.Thread):
    def __init__(self, cfg: dict, camera, log=print):
        super().__init__(daemon=True)
        self.cfg, self.camera, self.log = cfg, camera, log
        self.signs_changed = threading.Event()
        self.busy_teaching = threading.Event()
        self.online = False

    def run(self) -> None:
        self.next_sync = 0.0
        while True:
            try:
                if self.cfg.get("teach_listener", True):
                    self.poll_trigger()
                if time.monotonic() >= self.next_sync:
                    self.next_sync = time.monotonic() + float(self.cfg.get("sync_every_s") or 20)
                    changed, msg = sync(self.cfg)
                    if changed:
                        self.log(f"[sync] {msg}")
                        self.signs_changed.set()
                self.set_online(True)
            except Exception as e:  # offline, DNS, TLS ...
                self.set_online(False, e)
                time.sleep(5)
            time.sleep(1)

    def set_online(self, online: bool, err: Exception = None) -> None:
        if online != self.online:
            self.log("[net] online: teaching from the app and sign updates work" if online
                     else f"[net] offline ({err}); recognising with the signs already on the board")
        self.online = online

    def poll_trigger(self) -> None:
        status, body = http(self.cfg, "GET", "/api/camera-trigger",
                            headers={"x-device-id": self.cfg["device_id"]}, timeout=10)
        if status == 204:
            return
        if status != 200:
            raise RuntimeError(f"camera-trigger HTTP {status}")
        trigger = json.loads(body)
        if trigger.get("type") != "capture_image_sequence":
            return
        self.take_photos(int(trigger.get("count", 5)), int(trigger.get("interval_ms", 400)), trigger["sequence_id"])

    def take_photos(self, count: int, interval_ms: int, sequence_id: str) -> None:
        self.busy_teaching.set()
        self.log(f"[teach] app asked for {count} photos; hold the sign still")
        try:
            sent = 0
            for i in range(1, count + 1):
                time.sleep(interval_ms / 1000)
                frame = self.camera.latest()
                if frame is None:
                    continue
                ok, jpg = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), int(self.cfg.get("jpeg_quality", 85))])
                if not ok:
                    continue
                status, body = http(self.cfg, "POST", "/api/camera-snapshot", body=jpg.tobytes(), timeout=20, headers={
                    "Content-Type": "image/jpeg",
                    "x-device-id": self.cfg["device_id"],
                    "x-sequence-id": sequence_id,
                    "x-frame-index": str(i),
                    "x-frame-count": str(count),
                })
                if status == 200:
                    sent += 1
                else:
                    self.log(f"[teach] photo {i}/{count} -> HTTP {status} {body[:100]!r}")
            self.log(f"[teach] sent {sent}/{count} photos; the app is saving the examples. "
                     "The board picks them up on the next sync.")
        finally:
            self.busy_teaching.clear()
            # The phone/sign service needs a few seconds to read the photos; fetch soon after
            self.next_sync = min(self.next_sync, time.monotonic() + 12)
