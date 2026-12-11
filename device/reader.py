"""Frame-by-frame sign reading: classifier + rolling vote + speaking once per sign."""

from __future__ import annotations

import shlex
import subprocess
import time
from collections import Counter, deque
from typing import Optional

from recognizer import FrameResult, SignClassifier


class Player:
    """Plays a sign's WAV with play_command (aplay), or says the text with speak_command."""

    def __init__(self, cfg: dict):
        self.play_cmd = cfg.get("play_command") or ""
        self.speak_cmd = cfg.get("speak_command") or ""
        self.proc: Optional[subprocess.Popen] = None
        self.volume = cfg.get("volume", 80)  # maix.audio only (aplay uses the system mixer)
        self.maix_player = None
        self.warned: set[str] = set()

    def say(self, text: str, clip: Optional[str]) -> None:
        if clip and self.play_cmd:
            cmd = [part.replace("{file}", clip) for part in shlex.split(self.play_cmd)]
        elif self.speak_cmd:
            cmd = [part.replace("{text}", text) for part in shlex.split(self.speak_cmd)]
        else:
            return
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()  # a new sign interrupts the previous one
        try:
            self.proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError as e:
            if clip and self._maix_play(clip):
                return
            if cmd[0] not in self.warned:
                self.warned.add(cmd[0])
                print(f"  (can't play sound: {cmd[0]} not available: {e})")

    def _maix_play(self, clip: str) -> bool:
        """MaixPy system image without aplay: play the WAV with maix.audio."""
        try:
            from maix import audio
            self.maix_player = audio.Player(clip, block=False)  # kept so it isn't freed mid-clip
            self.maix_player.volume(int(self.volume))
            self.maix_player.play()
            return True
        except Exception as e:
            if "maix" not in self.warned:
                self.warned.add("maix")
                print(f"  (can't play sound with maix.audio either: {e})")
            return False


class SignReader:
    def __init__(self, cfg: dict, signs: list[dict], clips: dict[str, str]):
        self.cfg = cfg
        self.window: deque[FrameResult] = deque(maxlen=int(cfg["window"]))
        self.last_spoken: Optional[str] = None
        self.last_spoken_at = 0.0
        self.quiet_frames = 0
        self.load(signs, clips)

    def load(self, signs: list[dict], clips: dict[str, str]) -> None:
        self.classifier = SignClassifier.from_payload(signs)
        self.speak = {s["name"]: s["speak"] for s in signs}
        self.clips = clips
        self.window.clear()

    def add(self, landmarks: Optional[list[dict]], aspect: float) -> tuple[FrameResult, Optional[str]]:
        """Adds one frame. Returns (this frame's result, sign to speak now or None)."""
        frame = self.classifier.classify(landmarks, aspect) if landmarks else FrameResult(hand_found=False)
        self.window.append(frame)
        winner = self.winner()
        now = time.monotonic()
        if winner is None:
            self.quiet_frames += 1
            if self.quiet_frames >= max(2, self.window.maxlen // 2):
                self.last_spoken = None  # hand gone or changed: the same sign may be spoken again
            return frame, None
        self.quiet_frames = 0
        repeat = float(self.cfg.get("repeat_after_s") or 0)
        if winner != self.last_spoken or (repeat > 0 and now - self.last_spoken_at >= repeat):
            self.last_spoken, self.last_spoken_at = winner, now
            return frame, winner
        return frame, None

    def winner(self) -> Optional[str]:
        matched = [f for f in self.window if f.sign]
        if not matched:
            return None
        sign, votes = Counter(f.sign for f in matched).most_common(1)[0]
        if votes < int(self.cfg["votes_needed"]):
            return None
        conf = sum(f.confidence for f in matched if f.sign == sign) / votes
        return sign if conf >= float(self.cfg["min_confidence"]) else None

    def text_and_clip(self, sign: str) -> tuple[str, Optional[str]]:
        text = self.speak.get(sign, sign)
        return text, self.clips.get(text)
