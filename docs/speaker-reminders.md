# Reminders → teddy speaker

Everything runs in the cloud. No laptop, local TTS server, tunnel or open browser is needed.

```
Reminders page ──addReminder──▶ Convex reminders row + scheduler.runAt(fireAt)
                                         │  (at the reminder time)
                                         ▼
                          reminders.fire ──▶ alerts row (app notification)
                                         └─▶ hardware_commands row  status: generating
                                                  │ speakerNode.deliver (Node action)
                                                  ▼
                          Google Cloud TTS (LINEAR16, 16 kHz mono) ──▶ WAV in Convex storage
                                                  │                     status: pending, audio_url set
                                                  ▼
                          MQTT publish (QoS 1) to HiveMQ Cloud          status: sent
                          topic upsaathi/teddy/reminders
                                                  ▼
                          ESP32 downloads + plays WAV ──▶ POST /api/hardware-ack   ackedAt set
```

`hardware_commands.status` is `generating` → `pending` → `sent`, or `failed` with `error`.
`sent` means the broker accepted the message. `ackedAt` means the teddy finished playing it.

## MQTT message

```json
{
  "id": "<hardware_commands id>",
  "action": "play_voice",
  "text": "It is 16:00, time for tea",
  "audio_url": "https://<deployment>.convex.cloud/api/storage/<uuid>"
}
```

## One-time setup

### 1. Google Cloud Text-to-Speech
1. In Google Cloud Console, create or pick a project and enable **Cloud Text-to-Speech API**.
2. Go to **APIs & Services → Credentials → Create credentials → API key**. Restrict the key to the Text-to-Speech API.

### 2. HiveMQ Cloud (free Serverless cluster)
1. Create a cluster at console.hivemq.cloud and note its host (`xxxx.s1.eu.hivemq.cloud`).
2. Under **Access Management**, create two credentials: one for Convex (publish) and one for the teddy (subscribe).

### 3. Convex environment variables
Go to Dashboard → `energized-donkey-138` → Settings → Environment Variables:

| Name | Value |
| --- | --- |
| `GOOGLE_TTS_API_KEY` | key from step 1 |
| `MQTT_URL` | `mqtts://<cluster-host>:8883` |
| `MQTT_USERNAME` / `MQTT_PASSWORD` | Convex credential from step 2 |
| `GOOGLE_TTS_LANGUAGE` (optional) | `en-IN` (default), `hi-IN`, `ml-IN` |
| `GOOGLE_TTS_VOICE` (optional) | e.g. `en-IN-Wavenet-D` |
| `MQTT_TOPIC` (optional) | default `upsaathi/teddy/reminders` |

### 4. Teddy firmware
`firmware/teddy_speaker/` is a reference sketch for ESP32 (Arduino core 3.x) with an I2S amp such as the MAX98357A
(BCLK 26, LRC 25, DIN 22). Install **PubSubClient** and **ArduinoJson** (v7), copy `secrets.example.h` to `secrets.h`,
fill it in with the teddy's HiveMQ credential, then flash it.

## Test it
Open `/status`, type a message in **Speak a message**, and press **Speak**. The row moves from generating
to sent (and to acked if the firmware acks). A failure shows the exact error, for example a missing env var or a TTS 403.

## Notes
- Reminder times are computed in the caregiver's browser timezone and stored as an absolute `fireAt`.
  Daily reminders reschedule themselves 24 hours later.
- Reminders created before this change have no `fireAt` and will not fire. Re-create them.
- The app has no login yet, so anyone with the app URL can add reminders or make the teddy speak.
