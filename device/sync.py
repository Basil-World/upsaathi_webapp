"""Download the signs taught in the Upsaathi app, and a speech clip for each, into data/.

    python3 sync.py

Run it on the board while it has internet, or on a laptop and then copy the whole
folder (with data/) to the SD card. main.py also runs it in the background every
sync_every_s seconds when the board is online, so signs taught in the app arrive
on their own. Recognition itself never needs internet.
"""

from __future__ import annotations

import json
import os
import sys

from common import AUDIO, BUNDLE_FILE, http, load_config, read_json, write_json


def sync(cfg: dict, quiet: bool = False) -> tuple[bool, str]:
    """Returns (changed, message). Raises on network errors."""
    if not cfg["base_url"]:
        return False, "no base_url in config.json"
    status, body = http(cfg, "GET", "/api/device-bundle", timeout=120)
    if status != 200:
        return False, f"download failed: HTTP {status} {body[:120]!r}"
    bundle = json.loads(body)
    old = read_json(BUNDLE_FILE, {})

    os.makedirs(AUDIO, exist_ok=True)
    fetched, missing = 0, []
    for a in bundle["audio"]:
        path = os.path.join(AUDIO, a["file"])
        if os.path.exists(path):
            continue
        if not a.get("url"):
            missing.append(f'{a["text"]} ({a.get("error", "no clip")})')
            continue
        st, wav = http(cfg, "GET", a["url"], timeout=60)
        if st == 200 and wav[:4] == b"RIFF":
            with open(path + ".tmp", "wb") as f:
                f.write(wav)
            os.replace(path + ".tmp", path)
            fetched += 1
        else:
            missing.append(f'{a["text"]} (HTTP {st})')

    changed = bundle["version"] != old.get("version") or fetched > 0
    if changed:
        write_json(BUNDLE_FILE, bundle)
    names = ", ".join(s["name"] for s in bundle["signs"]) or "none"
    msg = f"{len(bundle['signs'])} signs ({names}); {fetched} new clips"
    if missing:
        msg += f"; no clip yet for: {'; '.join(missing)}"
    return changed, msg


if __name__ == "__main__":
    try:
        changed, msg = sync(load_config())
    except Exception as e:  # no internet, DNS, TLS ...
        print(f"Sync failed: {e}")
        print("Recognition still works with the signs already in data/.")
        sys.exit(1)
    print(("Updated: " if changed else "Already up to date: ") + msg)
