"""Build the folder to copy to the board's SD card (run on a laptop with internet).

    python package.py           downloads the latest signs, then writes dist/upsaathi-sign/
                                and dist/upsaathi-sign.zip
    python package.py --no-sync package what is already in data/

Copy dist/upsaathi-sign/ to the SD card (e.g. to /root/upsaathi-sign on the board).
"""

from __future__ import annotations

import argparse
import os
import shutil
import sys

from common import DATA, HERE, load_config

FILES = ["main.py", "reader.py", "vision.py", "vision_npu.py", "teacher.py", "teach.py", "sync.py", "common.py",
         "config.example.json", "README.md"]
MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
             "hand_landmarker/float16/1/hand_landmarker.task")
RECOGNIZER = os.path.join(HERE, "..", "services", "sign-recognizer", "recognizer.py")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-sync", action="store_true")
    args = ap.parse_args()

    if not args.no_sync:
        from sync import sync
        try:
            changed, msg = sync(load_config())
            print(("Downloaded: " if changed else "Signs already up to date: ") + msg)
        except Exception as e:
            print(f"Sync failed ({e}); packaging the signs already in data/.")

    out = os.path.join(HERE, "dist", "upsaathi-sign")
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    for name in FILES:
        shutil.copy2(os.path.join(HERE, name), out)
    shutil.copy2(RECOGNIZER, out)  # same classifier as the cloud sign service
    config = os.path.join(HERE, "config.json")
    shutil.copy2(config if os.path.exists(config) else os.path.join(HERE, "config.example.json"),
                 os.path.join(out, "config.json"))
    # Hand model for newer MediaPipe versions (without mp.solutions); older ones don't need it
    model = os.path.join(HERE, "hand_landmarker.task")
    if not os.path.exists(model):
        import urllib.request
        try:
            urllib.request.urlretrieve(MODEL_URL, model)
        except Exception as e:
            print(f"Warning: could not download hand_landmarker.task ({e})")
    if os.path.exists(model):
        shutil.copy2(model, out)
    if os.path.isdir(DATA):
        shutil.copytree(DATA, os.path.join(out, "data"), ignore=shutil.ignore_patterns("*.tmp"))
    else:
        print("Warning: no data/ yet; the board will need internet once to download the signs.")

    zip_path = shutil.make_archive(os.path.join(HERE, "dist", "upsaathi-sign"), "zip", os.path.dirname(out), "upsaathi-sign")
    print(f"Ready: {out}\n       {zip_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
