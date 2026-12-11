"""Camera + hand points on the SG2002 NPU, through Sipeed MaixPy (needs the MaixPy
system image, firmware 4.9.3 or newer, on the SD card).

Same interface as vision.py, so main.py, teach.py and teacher.py work unchanged:
  Camera.read()          -> a frame (maix.image.Image) or None
  Camera.latest_jpeg(q)  -> JPEG bytes of the latest frame (for teaching from the app)
  HandDetector.detect(f) -> (21 points as {x, y} fractions of the image, width / height)

The model is MaixPy's nn.HandLandmarks (ported from MediaPipe, INT8 on the NPU). Each
detected hand's `points` holds 8 box values, then x, y, z for each of the 21 keypoints,
in pixels of the frame passed to detect().
"""

from __future__ import annotations

import threading
from typing import Optional

from maix import camera, image, nn

DEFAULT_MODEL = "/root/models/hand_landmarks.mud"


class HandDetector:
    def __init__(self, cfg: dict):
        self.cfg = cfg
        self.net = nn.HandLandmarks(model=cfg.get("npu_model") or DEFAULT_MODEL)

    def input_format(self):
        return self.net.input_format()

    def detect(self, frame) -> tuple[Optional[list[dict]], float]:
        w, h = frame.width(), frame.height()
        objs = self.net.detect(frame, conf_th=float(self.cfg.get("npu_conf", 0.7)), iou_th=0.45,
                               conf_th2=float(self.cfg.get("npu_conf2", 0.8)), landmarks_rel=False)
        if not objs or len(objs) == 0:
            return None, w / h
        best = max((objs[i] for i in range(len(objs))), key=lambda o: o.score)
        kp = list(best.points)[8:8 + 63]  # skip the 4 box corners; x, y, z per keypoint
        if len(kp) < 63:
            return None, w / h
        return [{"x": kp[i] / w, "y": kp[i + 1] / h} for i in range(0, 63, 3)], w / h


class Camera:
    def __init__(self, cfg: dict, detector: HandDetector):
        w = int(cfg.get("npu_width", 320))
        h = int(cfg.get("npu_height", 224))
        # The detector refuses frames in another pixel format, so open the camera in its format
        self.cam = camera.Camera(w, h, detector.input_format())
        flip = cfg.get("flip", "none")
        for name, wanted in (("hmirror", flip in ("horizontal", "both")), ("vflip", flip in ("vertical", "both"))):
            if wanted and hasattr(self.cam, name):
                getattr(self.cam, name)(True)
        try:
            self.cam.skip_frames(10)  # let exposure settle
        except Exception:
            pass
        self._latest = None
        self._lock = threading.Lock()

    def read(self):
        img = self.cam.read()
        if img is None:
            return None
        with self._lock:
            self._latest = img
        return img

    def latest_jpeg(self, quality: int = 85) -> Optional[bytes]:
        with self._lock:
            img = self._latest
        if img is None:
            return None
        try:
            jpg = img.to_jpeg(max(51, quality))  # MaixCAM raises quality <= 50 to 51
        except (AttributeError, TypeError):
            jpg = img.to_format(image.Format.FMT_JPEG)
        return jpg.to_bytes()

    def latest(self):
        with self._lock:
            return self._latest

    def close(self) -> None:
        close = getattr(self.cam, "close", None)
        if close:
            close()
