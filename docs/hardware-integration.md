# Upsaathi teddy speaker — hardware integration guide

**For:** the hardware/firmware team
**Goal:** the teddy plays spoken reminders (and "speak a message" texts) sent from the Upsaathi app.
**Backend:** Convex (cloud). No laptop, local server, tunnel or MQTT broker is involved.

---

## 1. How it works (30-second version)

```
App (reminder fires / "Speak a message")
   └─▶ Convex generates speech with Google TTS → stores a WAV file in the cloud

Teddy (ESP32), every 10 s:
   GET  /api/hardware-sync   → "is there something to say?"
        ├─ no  → {"hasCommand": false}            → do nothing
        └─ yes → {"hasCommand": true, id, text, audio_url}
                   → download WAV from audio_url → play it on the speaker
                   → POST /api/hardware-ack {"id": "<id>"}
```

The teddy only makes **outgoing HTTPS requests**. It needs no open ports, no fixed IP and no broker, and works on any Wi-Fi with internet access.

---

## 2. Base URL

```
https://intent-schnauzer-31.convex.site
```

This is the **development** deployment. We'll give you a different URL for production later, so keep it in one `#define` or config value.

---

## 3. API contract

Send the header `x-teddy-key` with every request to our server once we give you this teddy's key (`TEDDY_KEY` in `secrets.h`). Never send it when downloading `audio_url`. A wrong key is answered with `401`. See [teddies-and-login.md](teddies-and-login.md).

### 3.1 `GET /api/hardware-sync`: check for something to play

Call this **every 10 seconds** while powered on. Every call also counts as the teddy's heartbeat ("online" on our `/status` dashboard).

**Query parameters** (all optional, but please send them):

| Param | Example | Meaning |
|---|---|---|
| `device` | `teddy-esp32` | Device name shown on the dashboard. Use exactly `teddy-esp32` for the speaker teddy. |
| `rssi` | `-61` | `WiFi.RSSI()` in dBm |
| `fw` | `speaker-2.0.0` | Your firmware version string |
| `uptime` | `123456` | `millis()` |

Example:
```
GET https://intent-schnauzer-31.convex.site/api/hardware-sync?device=teddy-esp32&rssi=-61&fw=speaker-2.0.0&uptime=123456
```

**Response: nothing to play** (HTTP 200)
```json
{ "hasCommand": false }
```

**Response: something to play** (HTTP 200)
```json
{
  "hasCommand": true,
  "id": "jh7fm0gjnqvts4et7d0sbymqn98g0j30",
  "action": "play_voice",
  "text": "It is 16:00, time for tea",
  "payload": "It is 16:00, time for tea",
  "audio_url": "https://intent-schnauzer-31.convex.cloud/api/storage/af6e0ba1-...."
}
```

| Field | Use |
|---|---|
| `id` | Keep it; send it back in the ack. Treat it as an opaque string of about 32 characters. |
| `action` | Currently always `play_voice`. Ignore unknown actions (just ack them) so we can add new ones later. |
| `text` | What is being said. Handy for the serial log or a display. `payload` is the same value, kept for old firmware. |
| `audio_url` | HTTPS link to the WAV file. Download and play it. It can be long (~100 characters), so use a `String` or a buffer of at least 512 bytes. |

**Important behaviour:**
- **Each message is handed out exactly once.** As soon as the teddy receives it, the server marks it `sent`, and the next poll won't return it again. So play the message you receive; don't rely on asking again.
- **At most one message per poll.** If several are queued, you get them on consecutive polls. After playing one, it's fine to poll again immediately instead of waiting the full 10 s.
- **Messages older than 15 minutes are dropped by the server.** A teddy that was switched off won't play a burst of old reminders when it comes back.

### 3.2 Downloading the audio: `GET <audio_url>`

- HTTPS, `Content-Type: audio/wav`
- **Format: WAV, PCM, 16-bit signed little-endian, mono, 16000 Hz**
- A typical short reminder is 1–4 s, about 32 KB per second of audio. Messages are capped at 500 characters, so worst case is roughly 30–40 s, or about 1.2 MB.
- **Stream it straight to I2S while downloading.** Don't buffer the whole file in RAM.
- The header is normally the standard 44-byte RIFF header, but please **parse the chunks** (`RIFF` → `WAVE` → `fmt ` → `data`) instead of assuming 44 bytes, and read the sample rate and channels from `fmt `.
- Treat the URL as short-lived: download it right after you receive it, and don't store it for later.

### 3.3 `POST /api/hardware-ack`: confirm it was played

Call this **after playback finishes**.

```
POST https://intent-schnauzer-31.convex.site/api/hardware-ack
Content-Type: application/json

{"id": "jh7fm0gjnqvts4et7d0sbymqn98g0j30"}
```

| Response | Meaning |
|---|---|
| `200 {"success": true}` | Recorded. The app's dashboard turns green. |
| `404 {"success": false}` | Unknown id. Log it and move on. |
| `400` | Body missing `id`. That's a firmware bug. |

If playback failed (bad download, I2S error), **don't ack**, just log the error. The app then shows "delivered but not confirmed", which tells us something went wrong on the device.

### 3.4 `POST /api/heartbeat`: optional

Same query parameters as `hardware-sync`, with an empty body. You **don't need this** if you poll `hardware-sync`, since every poll is already a heartbeat. It's there for other boards, such as sensor boards that don't play audio.

---

## 4. Timing summary

| Thing | Value |
|---|---|
| Poll interval | 10 s (please don't go below 5 s, because each poll costs us a backend call) |
| Max delay from "send" to "speaker starts" | about 10 s plus download time |
| HTTP timeout | 15 s per request is fine |
| Server drops undelivered messages after | 15 min |
| The dashboard shows the teddy yellow / red if no poll for | 25 s / 60 s |

---

## 5. Error handling we expect

| Situation | What the firmware should do |
|---|---|
| Wi-Fi drops | Reconnect, then resume polling. Don't reboot-loop. |
| `hardware-sync` returns non-200 or invalid JSON | Log it and try again on the next poll interval. |
| `audio_url` download fails | Log it and **don't ack**. Continue polling. |
| WAV isn't 16-bit | Log it and don't ack. We only send 16-bit, so this indicates a bug. |
| Unknown `action` | Ack it without playing, so it doesn't look stuck. |
| Brown-out or reboot mid-playback | Nothing special. That message is lost, and the next poll continues normally. |

---

## 6. Reference firmware (starting point)

The repository contains a working reference sketch you can use as-is or merge into your existing firmware:

```
firmware/teddy_speaker/teddy_speaker.ino     ← polling, WAV streaming to I2S, ack
firmware/teddy_speaker/secrets.example.h     ← copy to secrets.h (git-ignored), set Wi-Fi
```

- **Board:** ESP32, Arduino core **3.x** (uses `ESP_I2S.h`)
- **Library:** ArduinoJson **v7**
- **Amplifier:** I2S DAC/amp such as the **MAX98357A**

| MAX98357A pin | ESP32 GPIO |
|---|---|
| BCLK | 26 |
| LRC (WS) | 25 |
| DIN | 22 |
| VIN | 5V (or 3V3) |
| GND | GND |
| SD / GAIN | Leave as default, or set gain per your speaker |

Change the pin `#define`s at the top of the sketch if your board uses different pins.

The reference sketch hasn't been compiled or run on hardware by the software side, so please treat it as a starting point and tell us about anything you had to fix.

**Security note:** the sketch uses `WiFiClientSecure::setInsecure()`, which skips certificate checks to keep things simple during development. Before production, please pin a root CA with `setCACert()`. We can help find the right certificate.

---

## 7. Testing without the app

You can test with `curl` (or Postman) before the firmware is done.

**1. Queue a test message.** This makes Convex generate speech for your text:
```bash
curl -X POST https://intent-schnauzer-31.convex.cloud/api/mutation \
  -H 'Content-Type: application/json' \
  -d '{"path":"health:sendTestSound","args":{"payload":"Hello from the hardware team"},"format":"json"}'
```

**2. Pretend to be the teddy** (wait about 2 s after step 1 so the audio is ready):
```bash
curl "https://intent-schnauzer-31.convex.site/api/hardware-sync?device=bench-test&fw=dev"
```
Use `device=bench-test` while testing from a laptop, so the dashboard doesn't show the real teddy as online.

**3. Download the audio** and play it on your laptop, using the `audio_url` from step 2:
```bash
curl -o test.wav "<audio_url>"
```

**4. Ack it:**
```bash
curl -X POST https://intent-schnauzer-31.convex.site/api/hardware-ack \
  -H 'Content-Type: application/json' -d '{"id":"<id from step 2>"}'
```

**Or use the app:** open `/status` in the Upsaathi web app and type into **Speak a message**. That row shows the message's progress live: generating → waiting for teddy → sent → confirmed.

---

## 8. Acceptance checklist

The integration is done when all of these pass:

- [ ] Teddy shows **online (green)** on `/status` within 30 s of power-on, with RSSI and firmware version, and stays green.
- [ ] "Speak a message" on `/status` plays on the teddy within about 10 s, clearly audible.
- [ ] The `/status` speaker row turns **green ("ESP32 confirmed playback")**, which proves the ack works.
- [ ] A reminder created in the app's Reminders page for 2 minutes ahead plays on time, **with no browser or laptop open**.
- [ ] Two messages sent back-to-back both play, in order, with neither playing twice.
- [ ] Unplug Wi-Fi for 1 minute, then restore it: the teddy reconnects and resumes without a manual reset.
- [ ] Power-cycle the teddy: it comes back online without anyone touching it.

---

## 9. Changes from the old setup

- **No more localtunnel, laptop TTS server or local MQTT broker** (`ws://10.242.1.157`). Remove that code.
- The MQTT topic `upsaathi/teddy/reminders` is **no longer used**. We may add an MQTT broker later for instant delivery, and will send an updated contract if we do.
- `audio_url` is now always a real **WAV** (it used to be a placeholder `.ogg` alarm sound).
- `hardware-sync` responses add `text` and `id`. `payload` is still there for compatibility.

---

## 10. Contact

For backend questions, a different audio format or sample rate, a production URL, or a new `action` type, contact the app team.
Server-side details are in `docs/speaker-reminders.md`.
