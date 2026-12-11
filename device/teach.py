"""Teach a sign on the board itself, offline (stop main.py first, it uses the camera).

    python3 teach.py "Water" "I want water"          child holds the sign; ~4 s of examples
    python3 teach.py "Water" "I want water" --voice  also record the words with the board's mic
    python3 teach.py --list                          signs taught on the board
    python3 teach.py --delete "Water"                forget a sign taught on the board

Examples go to data/local_signs.json, next to the signs downloaded from the app.
Teaching a sign that already exists in the app adds the board's examples to it.
Signs taught here stay on the board (they don't appear in the app).
"""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import time

from common import LOCAL_AUDIO, LOCAL_FILE, load_config, load_sign_payload, read_json, write_json

MAX_EXAMPLES = 15  # per teaching round, spread over the recording


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "sign"


def capture(cfg: dict, seconds: float) -> list[dict]:
    from common import open_vision

    camera, detector, mode = open_vision(cfg)
    print(f"  ({mode.upper()} mode)")
    try:
        for n in (3, 2, 1):
            print(f"  Get ready... {n}")
            end = time.monotonic() + 1
            while time.monotonic() < end:
                camera.read()  # keep the camera's exposure settling
        print(f"  Hold the sign now ({seconds:.0f} s)")
        found, frames = [], 0
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            frame = camera.read()
            if frame is None:
                continue
            frames += 1
            lm, aspect = detector.detect(frame)
            if lm:
                found.append({"landmarks": [{"x": round(p["x"], 5), "y": round(p["y"], 5)} for p in lm],
                              "aspect": round(aspect, 5)})
        print(f"  Hand seen in {len(found)} of {frames} frames")
    finally:
        camera.close()
    if len(found) > MAX_EXAMPLES:  # evenly spread, so slightly different poses are kept
        step = len(found) / MAX_EXAMPLES
        found = [found[int(i * step)] for i in range(MAX_EXAMPLES)]
    return found


def check_against_others(name: str, samples: list[dict]) -> None:
    """Warn when the new examples look like a different, existing sign."""
    from recognizer import SignClassifier

    signs, _, _ = load_sign_payload()
    others = [s for s in signs if s["name"].lower() != name.lower()]
    if not others:
        return
    clf = SignClassifier.from_payload(others)
    hits = [r.sign for r in (clf.classify(s["landmarks"], s["aspect"]) for s in samples) if r.sign]
    if hits:
        common = max(set(hits), key=hits.count)
        print(f"  Warning: {hits.count(common)}/{len(samples)} of these examples also look like "
              f"\"{common}\". Make the two signs more different, or add more examples of both.")


def record_voice(path: str, seconds: int) -> bool:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    input("  Press Enter, then say the words clearly... ")
    try:
        subprocess.run(["arecord", "-q", "-d", str(seconds), "-f", "S16_LE", "-r", "16000", "-c", "1", path], check=True)
        print("  Recorded. Playing it back:")
        subprocess.run(["aplay", "-q", path])
        return True
    except (OSError, subprocess.CalledProcessError) as e:
        print(f"  Could not record ({e}). The sign will use the app's clip or espeak instead.")
        return False


def main() -> int:
    ap = argparse.ArgumentParser(description="Teach a sign on the board (offline)")
    ap.add_argument("name", nargs="?")
    ap.add_argument("speak", nargs="?", help="what the board says (default: the name)")
    ap.add_argument("--seconds", type=float, default=4)
    ap.add_argument("--voice", action="store_true", help="record the words with the board's microphone")
    ap.add_argument("--voice-seconds", type=int, default=3)
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--delete", metavar="NAME")
    args = ap.parse_args()

    data = read_json(LOCAL_FILE, {"signs": []})
    if args.list:
        for s in data["signs"]:
            print(f"  {s['name']:<16} says \"{s['speak']}\"  {len(s['samples'])} examples"
                  f"{'  (own voice)' if s.get('clip') else ''}")
        if not data["signs"]:
            print("  No signs taught on the board yet.")
        return 0
    if args.delete:
        before = len(data["signs"])
        data["signs"] = [s for s in data["signs"] if s["name"].lower() != args.delete.lower()]
        write_json(LOCAL_FILE, data)
        print("Deleted." if len(data["signs"]) < before else "No sign with that name on the board.")
        return 0
    if not args.name:
        ap.print_help()
        return 1

    cfg = load_config()
    name = args.name.strip()
    speak = (args.speak or name).strip()
    print(f"Teaching \"{name}\" (says \"{speak}\")")
    samples = capture(cfg, args.seconds)
    if len(samples) < 3:
        print("Too few frames with a hand. Move closer, add light in front of the child, and try again.")
        return 1
    check_against_others(name, samples)

    entry = next((s for s in data["signs"] if s["name"].lower() == name.lower()), None)
    if entry is None:
        entry = {"name": name, "speak": speak, "samples": []}
        data["signs"].append(entry)
    entry["speak"] = speak
    entry["samples"] = (entry["samples"] + samples)[-100:]
    if args.voice:
        clip = f"{slug(name)}.wav"
        if record_voice(os.path.join(LOCAL_AUDIO, clip), args.voice_seconds):
            entry["clip"] = clip
    write_json(LOCAL_FILE, data)
    print(f"Saved {len(samples)} examples ({len(entry['samples'])} in total for \"{name}\"). "
          "Restart main.py to use them.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
