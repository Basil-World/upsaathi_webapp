# Teddy sign camera: hardware integration guide

**For:** the hardware/firmware team
**Goal:** a child shows a hand sign to the teddy. The ESP32-CAM takes 5 photos, the cloud recognises the sign, and the teddy's speaker says it out loud (sign → text → speech).
**Firmware:** `firmware/teddy_camera/teddy_camera.ino` (cam-2.0.0), based on your MQTT sketch.

---

## 1. How it works

```
Parent taps "Read sign with teddy camera" in the app (/teddy-sign)
   └─▶ Convex creates a capture request

ESP32-CAM, every 1 s:
   GET  /api/camera-trigger          → 204 nothing to do
                                     → 200 {"type":"capture_image_sequence","count":5,
                                            "interval_ms":400,"sequence_id":"<id>"}
   takes 5 photos, and for each one:
   POST /api/camera-snapshot  (JPEG body + headers below)

Convex: all 5 photos in → Python sign service → "Hello"
   └─▶ Google TTS → the speaker ESP32 plays "Hello" (same path as reminders)
```

**Why not MQTT?** We tested publishing the trigger from Convex to `broker.hivemq.com`. Port 1883 and the WebSocket port 8884 both time out from the cloud, so the camera could never receive it. HTTPS polling uses the same approach as the speaker: outgoing requests only, no broker, works on any Wi-Fi.

Your MQTT code is still in the sketch (`USE_MQTT 1`) as a second path. If a trigger arrives both ways, the camera runs it only once, because it remembers the last `sequence_id`. Set `USE_MQTT 0` to drop MQTT entirely.

---

## 2. Base URL

```
https://intent-schnauzer-31.convex.site
```

This is the dev deployment. Put it in `secrets.h` only.

---

## 3. API contract

### 3.1 `GET /api/camera-trigger`: poll for a request

| Header | Value |
|---|---|
| `x-device-id` | `teddy-001` (required) |
| `x-upload-token` | only if we give you one (see §6) |
| `x-teddy-key` | this teddy's key, once we give it to you ([details](teddies-and-login.md)) |

- `204`: nothing to do.
- `200`: JSON trigger (above). Each trigger is handed out **once**. A request older than 20 s is not handed out.
- `400`: missing device id. `401`: wrong token.

### 3.2 `POST /api/camera-snapshot`: upload one photo

| Header | Value |
|---|---|
| `Content-Type` | `image/jpeg` |
| `x-device-id` | `teddy-001` (required) |
| `x-sequence-id` | the `sequence_id` from the trigger |
| `x-frame-index` | 1, 2, 3, 4, 5 |
| `x-frame-count` | 5 (the trigger's `count`) |
| `x-teddy-key` | this teddy's key, once we give it to you ([details](teddies-and-login.md)) |
| `x-upload-token` | only if we give you one |

Body: raw JPEG bytes (must start with `FF D8 FF`, max 1.5 MB).

| Response | Meaning |
|---|---|
| `200 {"success":true,"captureId":"…","frame":3,"complete":false}` | stored; `complete:true` on the last photo |
| `400` | missing `x-device-id` |
| `401` | wrong/missing upload token |
| `409` | duplicate frame index, or the request already finished (too late) |
| `413` / `415` | too big / not a JPEG |

Photos sent **without** `x-sequence-id` (your old sketch) still work. They join the open request from the last 60 s.

---

## 4. Firmware changes (all in `teddy_camera.ino`)

1. **Secrets out of the code.** Wi-Fi credentials and the Convex URL move to `secrets.h`. Copy `secrets.example.h` and fill it in. `secrets.h` is git-ignored. Please don't paste Wi-Fi passwords into chats or docs again.
2. **URL changed** from `energized-donkey-138` (old, no longer used) to `intent-schnauzer-31`.
3. **HTTPS polling trigger:** `pollTrigger()` runs every 1 s in `loop()`.
4. **Sequence headers** (`x-sequence-id`, `x-frame-index`, `x-frame-count`) on every upload.
5. **The sequence runs from `loop()`**, not inside the MQTT callback. Running it inside the callback blocked MQTT, and a second trigger could arrive mid-sequence.
6. **VGA 640×480 with 2 PSRAM buffers** and `CAMERA_GRAB_LATEST`. QVGA (320×240) is too small for reliable hand landmarks. The first frame is thrown away so the photos are taken *after* the trigger, not before. The sketch falls back to QVGA if the board has no PSRAM.
7. **One upload retry** if a photo fails (a dropped TLS connection on a hotspot is common).
8. **One TLS client reused** for polls and uploads (keep-alive), which is faster than a new handshake each time.
9. **Wi-Fi reconnect** in `loop()`. MQTT reconnect no longer blocks for 9 s.
10. **Brownout detector:** still disabled, as in your sketch, but please use a solid 5 V / 2 A supply. Random resets during upload mean power, not code.

Libraries: PubSubClient and ArduinoJson. The sketch uses ArduinoJson **v7** (`JsonDocument`). On v6, change it to `StaticJsonDocument<384>`.

---

## 5. Mounting and photo quality (matters most for accuracy)

- **Upright photos.** If the camera is upside down in the teddy, set `set_vflip` and `set_hmirror` to `1` in `startCamera()`. Check with the live viewer at `http://<camera-ip>/`.
- **Distance:** the whole hand should fill about 1/4–1/2 of the photo, roughly 40–80 cm from the camera.
- **Light:** in front of the child, not behind. Backlight (a window behind the hand) is the most common failure.
- **Hold the sign still** for about 3 s while the 5 photos are taken. The cloud uses a majority vote across the photos.

Signs the model knows today: Bad, Food, Hello, I Love You, Love, Super, Thank You, You, four, good, i, left, think, three, victory.

---

## 6. Security note

Anyone who knows the URL can upload photos. Before production we'll set `CAMERA_UPLOAD_TOKEN` in Convex and give you the value privately (not in chat). You then put it in `secrets.h`; no code change is needed.

---

## 7. How to test

1. Flash `teddy_camera.ino` with `secrets.h` filled in. The Serial Monitor (115200) should show:
   ```
   Upsaathi teddy camera cam-2.0.0
   Camera initialized OK (VGA, PSRAM)
   Open: http://192.168.x.x   (RSSI -55 dBm)
   ```
   With no request pending, the poll is silent (204).
2. In the app open **/teddy-sign** and tap **Read sign with teddy camera** while showing a sign. Serial should show:
   ```
   [poll] trigger: 5 frames, 400 ms apart, sequence n17…
   Snapshot 1/5 - 41234 bytes
   Upload 1/5 -> 200  {"success":true,…"frame":1}
   …
   Upload 5/5 -> 200  {…"complete":true…}
   ```
3. The app shows the 5 photos, the sign, "x/5 photos agree" and "Sent to the teddy's speaker". The speaker ESP32 then says the sign within about 10 s, on its next `hardware-sync` poll.

| What you see | Likely cause |
|---|---|
| App: "The camera did not pick up the request" | Camera offline, wrong URL in `secrets.h`, or no internet on the hotspot |
| `Trigger poll -> -1 connection refused` | Wi-Fi up but no internet / TLS failing |
| `Upload -> 409` | Photos arrived too late (>~30 s) or the same index was sent twice |
| App: "No sign recognised – no hand found" | Hand too far or too dark, or the photo is upside down |
| App: "photos disagree" | Hand moved during the 5 photos |
| Resets during upload | Power supply (brownout) |

## Who reads the photos: the phone first, the Python service as fallback

When the camera's photos are in, the capture goes to `recognizing` and:

1. **A phone with the app open** (any page; `SignPhoneWorker` is mounted in the layout) sees it
   through `signCamera.pendingForPhone`, claims it (`claimReading`), runs MediaPipe on each photo in the
   browser and sends the 21 hand points back (`submitReading`). Convex matches them with
   `signClassifier.ts` (a TypeScript port of the Python matcher, same constants and tests) against the
   taught signs, or the 15 starter signs when none are taught, then queues the speech.
2. **No phone claims it within 10 s** (`PHONE_CLAIM_MS`), or the phone claims it but doesn't answer within
   30 s (`PHONE_WORK_MS`), or the phone reports an error (`failReading`): `recognize` sends the photos to the
   Python service if `SIGN_SERVICE_URL`/`SIGN_SERVICE_TOKEN` are set.
3. Neither available: the capture fails with "Keep the Upsaathi app open on a phone to read signs".

The first phone use downloads the MediaPipe model (~8 MB, from jsDelivr and storage.googleapis.com), so
the phone needs internet. `captures.engine` is `phone` or `service`.
