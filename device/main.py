"""Upsaathi sign reader for the board: camera -> hand points -> sign -> speaker. Offline.

    python3 main.py            run the demo
    python3 main.py --check    also print every frame's best match, to find weak signs
    python3 main.py --offline  don't use the internet at all (no teaching from the app, no sync)
    python3 main.py --show     show the camera with the result (cpu mode, screen attached)

Hand points run on the SG2002 NPU when the board has the MaixPy system image ("npu"
mode, vision_npu.py), otherwise on the CPU with OpenCV + MediaPipe ("cpu" mode,
vision.py). Force one with "backend" in config.json.

Signs come from data/ (sync.py downloads the ones taught in the app; teach.py adds
ones taught on the board). See README.md.
"""

from __future__ import annotations

import argparse
import sys
import time

from common import load_config, load_sign_payload


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="print each frame's match")
    ap.add_argument("--offline", action="store_true", help="no teaching from the app, no sign updates")
    ap.add_argument("--show", action="store_true", help="show the camera window (needs a screen)")
    args = ap.parse_args()
    cfg = load_config()

    signs, clips, version = load_sign_payload()
    if not signs:
        print("No signs yet. Run `python3 sync.py` with internet, or teach one with teach.py.")
        if args.offline or not cfg["base_url"]:
            return 1

    from common import open_vision
    from reader import Player, SignReader

    camera, detector, mode = open_vision(cfg)
    if args.show and mode != "cpu":
        print("--show only works in cpu mode; ignoring it.")
        args.show = False
    player = Player(cfg)
    reader = SignReader(cfg, signs, clips) if signs else None
    print(f"Ready ({mode.upper()} mode): {len(signs)} signs (bundle {version or 'none'}), "
          f"{len(clips)} with a voice clip.")

    helper = None
    if not args.offline and cfg["base_url"]:
        from teacher import OnlineHelper
        helper = OnlineHelper(cfg, camera)
        helper.start()

    frames, t0 = 0, time.monotonic()
    try:
        while True:
            frame = camera.read()
            if frame is None:
                time.sleep(0.05)
                continue
            if helper and helper.signs_changed.is_set():
                helper.signs_changed.clear()
                signs, clips, version = load_sign_payload()
                if signs:
                    if reader:
                        reader.load(signs, clips)
                    else:
                        reader = SignReader(cfg, signs, clips)
                    print(f"Reloaded: {len(signs)} signs (bundle {version}).")
            if reader is None:
                continue

            landmarks, aspect = detector.detect(frame)
            result, speak = reader.add(landmarks, aspect)
            frames += 1

            if args.check and result.hand_found:
                if result.sign:
                    print(f"  {result.sign:<14} conf {result.confidence:.2f}  dist {result.distance:.3f}"
                          f"  runner-up {result.runner_up}")
                else:
                    print(f"  (no match)     closest {result.runner_up} dist {result.distance:.3f}"
                          f"  (needs <= {reader.classifier.threshold})")
            if speak and not (helper and helper.busy_teaching.is_set()):
                text, clip = reader.text_and_clip(speak)
                print(f">>> {speak}: \"{text}\"")
                player.say(text, clip)
            if args.show:
                show(frame, result, speak)
            if args.check and frames % 30 == 0:
                print(f"  [{frames / (time.monotonic() - t0):.1f} frames/s]")
    except KeyboardInterrupt:
        pass
    finally:
        camera.close()
    return 0


def show(frame, result, speak) -> None:
    import cv2
    label = result.sign or ("hand, no match" if result.hand_found else "no hand")
    cv2.putText(frame, label, (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0) if result.sign else (0, 0, 255), 2)
    cv2.imshow("Upsaathi", frame)
    if cv2.waitKey(1) & 0xFF == 27:
        raise KeyboardInterrupt


if __name__ == "__main__":
    sys.exit(main())
