# Upsaathi sign reader on the LicheeRV Nano

The board reads a child's custom signs with its own camera and says them on its
speaker. **Recognition and speech run offline.** The internet is only used to fetch
the signs taught in the Upsaathi app, and to teach from the app.

```
camera → hand points (21) → nearest-example classifier → same sign in 4 of the last 6 frames
       → plays that sign's voice clip → said once; again after the hand moves away
```

The hand points come from one of two modes. `main.py` picks the NPU when the
board runs Sipeed's MaixPy system image, otherwise the CPU (`"backend"` in `config.json`
forces one):

| Mode | Hand-point model | Runs on | Needs on the SD card |
|---|---|---|---|
| **npu** | MaixPy `nn.HandLandmarks` (ported from MediaPipe, INT8) | SG2002 NPU | MaixPy system image, firmware 4.9.3+ |
| **cpu** | Google MediaPipe Hand Landmarker | CPU | Linux with OpenCV + MediaPipe (your earlier setup) |

Everything after the hand points (classifier, teaching, sync, speech) is the same in both.

## What's in the folder

| File | What it does |
|---|---|
| `main.py` | The demo: camera → sign → speaker |
| `teach.py` | Teach a sign on the board, offline (option B) |
| `sync.py` | Download the signs taught in the app and their voice clips into `data/` |
| `teacher.py` | Used by `main.py` when online: answers the app's "Teach with teddy" button (option A) and keeps signs up to date |
| `vision_npu.py` | Camera + hand points on the NPU (MaixPy) |
| `vision.py` | Camera + hand points on the CPU (OpenCV + MediaPipe) |
| `reader.py`, `common.py`, `recognizer.py` | Classifier, voting, sound, shared code |
| `config.json` | Settings (camera, speaker command, server address) |
| `data/` | Downloaded signs (`bundle.json`), voice clips (`audio/`), signs taught on the board (`local_signs.json`) |

## 1. Install (SD card)

1. On a laptop with internet, in the repo: `cd device`, then `python package.py`.
   This downloads the latest signs and clips and builds `device/dist/upsaathi-sign/`.
2. Copy the `upsaathi-sign` folder to the board's SD card, for example to `/root/upsaathi-sign`.
3. On the board:
   ```sh
   cd /root/upsaathi-sign
   python3 --version                         # needs 3.9 or newer
   python3 -c "import cv2, mediapipe"        # the packages your 5-sign code already uses
   aplay data/audio/*.wav                    # you should hear all the signs' words
   python3 main.py --check                   # show signs; each frame's match is printed
   ```

If the camera doesn't open (`camera 0 did not open`), try `"camera": 1` in `config.json`.
If OpenCV can't use the board's camera at all, copy the frame-reading code from your
earlier 5-sign script into `Camera.read()` in `vision.py`. It only has to return a BGR image.

If the picture is upside down or mirrored, set `"flip"` to `"vertical"`, `"horizontal"` or `"both"`.
Mirroring doesn't affect recognition, which already tries both hands.

## 1b. NPU mode (MaixPy system image)

Use a **spare SD card**, so the working CPU setup stays untouched as a fallback.

1. Download the latest MaixCAM system image (`maixcam-….img.xz`, version 4.9.3 or newer) from
   [MaixPy releases](https://github.com/sipeed/MaixPy/releases) and flash it to the spare card with
   balenaEtcher or Rufus. Don't format the card if Windows asks.
2. Boot the LicheeRV Nano from that card. **Sipeed doesn't officially list this board for the
   MaixCAM image**, so first check the camera works (e.g. MaixPy's camera example).
3. Check the hand model is there: `ls /root/models/hand_landmarks.mud`.
4. Copy the `upsaathi-sign` folder to `/root/upsaathi-sign` (SD card, `scp`, or MaixVision).
5. Run it:
   ```sh
   cd /root/upsaathi-sign
   python3 main.py --check        # must print "Ready (NPU mode)"
   ```
   Note the frames/s it prints and compare with CPU mode.
6. Sound: it uses `aplay` if the image has it, otherwise MaixPy's `maix.audio` (set `"volume"`, 0–100).

If the image doesn't boot, the camera doesn't work, or recognition is worse than in CPU mode,
put the original card back: CPU mode is unchanged.

| NPU setting | Default | Meaning |
|---|---|---|
| `backend` | `auto` | `npu`, `cpu`, or `auto` (NPU when MaixPy is installed) |
| `npu_model` | `/root/models/hand_landmarks.mud` | Use `hand_landmarks_bf16.mud` for higher precision (slower) |
| `npu_width`, `npu_height` | 320 × 224 | Camera size in NPU mode (frames are resized to the model anyway) |

## 2. Teach the child's signs

The best examples come from **the board's own camera**, at the distance and in the
light of the exhibit. Use 5–10 examples per sign and vary the pose a little.

### Option A: from the app (board online)
1. Connect the board to Wi-Fi and run `python3 main.py`. It prints `[net] online`.
2. In the app, open **Signs**, create the sign (name + what to say), and tap **Teach with teddy** (not "Teach with phone").
   Keep the app open on the phone: it reads the photos.
3. The board prints `[teach] app asked for 10 photos`. The child holds the sign still for about 4 s.
4. About 15–30 s later the board prints `[sync] …` and `Reloaded`, and the new sign works.
   Its voice clip is made in the cloud and downloaded automatically.

### Option B: on the board (offline, e.g. at the venue)
Stop `main.py` first (Ctrl+C), because both use the camera.
```sh
python3 teach.py "Water" "I want water"            # 3-2-1, then hold the sign for 4 s
python3 teach.py "Water" "I want water" --voice    # also record the words with the board's mic
python3 teach.py --list
python3 teach.py --delete "Water"
python3 main.py
```
- Teaching a name that already exists in the app adds the board's examples to it.
- A new sign uses, in this order: your recorded voice (`--voice`), the app's clip for the same words, then `espeak` if it's installed.
  Without any of these the sign is printed but silent, so use `--voice` or teach it in the app.
- If teach.py warns that the examples "also look like" another sign, make the signs more different or add examples of both.
- Signs taught this way stay on the board and don't appear in the app.

## 3. Before the demo

1. With internet: `python3 sync.py` (or `python package.py` on the laptop, then copy again).
2. Run `python3 main.py --check` and show every sign a few times:
   - `victory conf 0.45 dist 0.19 runner-up Food`: good.
   - `(no match) closest Food dist 0.41`: not recognised. Add examples of that sign.
   - Two signs keep swapping: add examples of both, or make them more different.
3. At the venue run `python3 main.py --offline` if the Wi-Fi is bad, so it doesn't keep trying to connect.

## Settings (`config.json`)

| Key | Default | Meaning |
|---|---|---|
| `base_url` | dev deployment | Convex site URL (`…convex.site`) |
| `device_id` | `teddy-001` | Name the board uses towards Convex (same as the old teddy camera) |
| `upload_token` | empty | Only if `CAMERA_UPLOAD_TOKEN` is set in Convex |
| `teddy_key` | empty | This teddy's own key, from the software team |
| `camera`, `width`, `height`, `flip` | `0`, 640×480, none | Camera |
| `window`, `votes_needed` | 6, 4 | A sign must win 4 of the last 6 frames. Lower = faster but less sure |
| `min_confidence` | 0.15 | Below this nothing is said |
| `repeat_after_s` | 4 | A sign held this long is said again (0 = only once) |
| `play_command` | `aplay -q {file}` | Plays a WAV |
| `speak_command` | `espeak -s 140 {text}` | Used when a sign has no clip |
| `sync_every_s` | 20 | How often to check the app for new signs when online |
| `insecure_tls` | false | Set true only if HTTPS fails because the board has no CA certificates |

## Troubleshooting

| What you see | Fix |
|---|---|
| `No signs yet` | Run `python3 sync.py` with internet, or teach one with `teach.py` |
| `Sync failed: … CERTIFICATE_VERIFY_FAILED` | The board's clock is wrong (`date`) or it has no CA certificates; fix the clock, or set `insecure_tls` to true |
| No sound | `aplay -l` should list the board's audio; try `aplay data/audio/<file>.wav`; check the volume with `alsamixer` |
| `(no match)` all the time | Hand too far or backlit. Teach with the board's camera, at the demo distance |
| Slow (see `frames/s` in `--check`) | Lower `width`/`height` to 320×240, or lower `window`/`votes_needed` to 4/3 |
