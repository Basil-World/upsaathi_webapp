"""Camera + hand points with MediaPipe on the CPU ("cpu" mode; vision_npu.py is "npu" mode).

If the board's camera doesn't open with OpenCV, replace Camera.read() with the code
from your earlier 5-sign script that already reads frames. It only has to return a
BGR image (numpy array, as cv2 uses) or None.
"""

from __future__ import annotations

import os
import threading
from typing import Optional

import cv2


class Camera:
    def __init__(self, cfg: dict):
        src = cfg["camera"]
        self.cap = cv2.VideoCapture(int(src) if str(src).isdigit() else src)
        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, cfg["width"])
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, cfg["height"])
        self.flip = {"horizontal": 1, "vertical": 0, "both": -1}.get(cfg.get("flip", "none"))
        if not self.cap.isOpened():
            raise RuntimeError(f"camera {src!r} did not open (see vision.py)")
        self._latest = None
        self._lock = threading.Lock()

    def read(self):
        ok, frame = self.cap.read()
        if not ok or frame is None:
            return None
        if self.flip is not None:
            frame = cv2.flip(frame, self.flip)
        with self._lock:
            self._latest = frame
        return frame

    def latest(self):
        """Most recent frame (used by the teach listener while main.py reads the camera)."""
        with self._lock:
            return None if self._latest is None else self._latest.copy()

    def latest_jpeg(self, quality: int = 85) -> Optional[bytes]:
        """JPEG bytes of the latest frame (photos for teaching from the app)."""
        frame = self.latest()
        if frame is None:
            return None
        ok, jpg = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), int(quality)])
        return jpg.tobytes() if ok else None

    def close(self) -> None:
        self.cap.release()


class HandDetector:
    """21 MediaPipe hand points of the most confident hand, x/y as fractions of the image."""

    def __init__(self, model_path: Optional[str] = None):
        import mediapipe as mp

        self._mp = mp
        self._hands = None
        self._landmarker = None
        if hasattr(mp, "solutions") and hasattr(mp.solutions, "hands"):
            # Same model the app uses, video mode: tracks the hand between frames (faster)
            self._hands = mp.solutions.hands.Hands(
                static_image_mode=False, max_num_hands=1, model_complexity=0,
                min_detection_confidence=0.5, min_tracking_confidence=0.5)
        else:  # newer mediapipe without mp.solutions: needs hand_landmarker.task
            from mediapipe.tasks.python import BaseOptions, vision
            path = model_path or os.path.join(os.path.dirname(os.path.abspath(__file__)), "hand_landmarker.task")
            self._landmarker = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
                base_options=BaseOptions(model_asset_path=path),
                running_mode=vision.RunningMode.IMAGE, num_hands=1,
                min_hand_detection_confidence=0.4, min_hand_presence_confidence=0.4))

    def detect(self, frame) -> tuple[Optional[list[dict]], float]:
        h, w = frame.shape[:2]
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        if self._hands is not None:
            res = self._hands.process(rgb)
            hands = res.multi_hand_landmarks or []
            pts = hands[0].landmark if hands else None
        else:
            res = self._landmarker.detect(self._mp.Image(image_format=self._mp.ImageFormat.SRGB, data=rgb))
            pts = res.hand_landmarks[0] if res.hand_landmarks else None
        if not pts:
            return None, w / h
        return [{"x": p.x, "y": p.y} for p in pts], w / h
