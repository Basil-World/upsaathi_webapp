# Reminders → teddy speaker

Everything runs in the cloud. No laptop, local TTS server, tunnel, MQTT broker or open browser is needed.
The teddy talks to Convex directly over HTTPS.

```
Reminders page ──addReminder──▶ Convex reminders row + scheduler.runAt(fireAt)
                                         │  (at the reminder time)
                                         ▼
                          reminders.fire ──▶ alerts row (app notification)
                                         └─▶ hardware_commands row          status: generating
                                                  │ speaker.deliver (action)
                                                  ▼
                          Google Cloud TTS (LINEAR16, 16 kHz mono) ──▶ WAV in Convex storage
                                                                         status: pending, audio_url set
                                                  ▲
                          teddy: GET /api/hardware-sync every 10 s ──▶ claimNext   status: sent
                          teddy: downloads + plays WAV, POST /api/hardware-ack     ackedAt set
```

`hardware_commands.status` is `generating` → `pending` → `sent`, or `failed` (TTS error, see `error`),
or `expired` (the teddy didn't check in within 15 minutes, so the reminder is dropped instead of playing late).

## `GET /api/hardware-sync`

Query params (all optional): `device=teddy-esp32&rssi=<dBm>&fw=<version>&uptime=<ms>`. Every call counts as a heartbeat.

```json
{ "hasCommand": true, "id": "<hardware_commands id>", "action": "play_voice",
  "text": "It is 16:00, time for tea", "payload": "It is 16:00, time for tea",
  "audio_url": "https://intent-schnauzer-31.convex.cloud/api/storage/<uuid>" }
```

Or `{ "hasCommand": false }`. Each command is handed out once. After playing it, `POST /api/hardware-ack` with `{"id": "<id>"}`.

## One-time setup

### 1. Google Cloud Text-to-Speech
1. In Google Cloud Console, enable **Cloud Text-to-Speech API**.
2. Go to **APIs & Services → Credentials → Create credentials → API key**, and restrict it to the Text-to-Speech API.
3. In the Convex dashboard, go to `intent-schnauzer-31` → Settings → Environment Variables and add:

| Name | Value |
| --- | --- |
| `GOOGLE_TTS_API_KEY` | the API key (`AIza…`) |
| `GOOGLE_TTS_LANGUAGE` (optional) | `en-IN` (default), `hi-IN` |
| `GOOGLE_TTS_VOICE` (optional) | e.g. `en-IN-Wavenet-D` |

### Languages
In Profile, a family chooses whether its teddy speaks English or Malayalam (`convex/teddyLanguage.ts`). That covers
reminders, signs and the short common sentences; stories stay in English, and a reminder's title is said as it was typed.
The voice follows the letters: text with Malayalam letters is spoken with Google's `ml-IN` voice, all other text with the
one in the table above. The teddy itself needs no change, it only plays the WAV.

### 2. Teddy firmware
`firmware/teddy_speaker/` is a reference sketch for ESP32 (Arduino core 3.x) with an I2S amp such as the MAX98357A
(BCLK 26, LRC 25, DIN 22). Install **ArduinoJson** (v7), copy `secrets.example.h` to `secrets.h`, add your Wi-Fi details,
then flash it.

### 3. Web app
Set `NEXT_PUBLIC_CONVEX_URL=https://intent-schnauzer-31.convex.cloud` wherever the app is hosted.

## Deploying
`.github/workflows/convex-deploy-dev.yml` deploys `convex/` to `intent-schnauzer-31` on every push to the working branch.
It needs the repository secret `CONVEX_DEPLOY_KEY`, and refuses to deploy if that key points anywhere else.

## Test it
Open `/status`, type a message in **Speak a message**, and press **Speak**. The row goes from generating speech to
waiting for the teddy, then sent (and acked once the firmware confirms playback). A failure shows the exact error.

## Later: adding an MQTT broker
Polling adds up to 10 seconds of delay. To get instant delivery later, have `speaker.deliver` publish
`{id, text, audio_url}` to a broker after `markAudioReady`, and have the firmware subscribe instead of polling.
Keep `claimNext` as the single place that marks a command `sent`, so a command never plays twice.

## Notes
- Reminder times are computed in the caregiver's browser timezone and stored as an absolute `fireAt`.
  Daily reminders reschedule themselves 24 hours later.
- Reminders created before this change have no `fireAt` and will not fire. Re-create them.
- Common sentences are made in advance and a reminder's speech is made when it is saved, so they play at the teddy's next check.
- Who can use a teddy is explained in [teddies-and-login.md](teddies-and-login.md).
- The firmware skips TLS certificate checks (`setInsecure`) for simplicity. Pin a root CA before production.
