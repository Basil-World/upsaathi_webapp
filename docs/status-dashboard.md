# Pre-demo status dashboard (`/status`)

Open `/status` **on the phone/laptop you will demo from**, on the demo Wi-Fi.
Every check runs in that browser, so it sees exactly what the app will see
(the ESP32 and MQTT broker are on the local network, so a cloud server could not check them).

## What it checks

| Section | Check | How |
| --- | --- | --- |
| Convex | URL configured, realtime WebSocket, query round-trip, HTTP actions | `NEXT_PUBLIC_CONVEX_URL`, `client.subscribeToConnectionState`, `health.ping`, `GET <site>/api/health` |
| Teddy hardware | ESP32 heartbeat (last seen, RSSI, firmware) | `POST /api/heartbeat` (or legacy `GET /api/hardware-sync`) upserts `device_heartbeats` |
| | Command queue | `generating`/`pending` `hardware_commands` older than 30s means TTS or the MQTT publish is failing |
| | Speaker end-to-end / Speak a message | Generates speech for your text, then watches generating → pending → sent (→ acked). See `docs/speaker-reminders.md` |
| Sensor pipeline | Cry / fall endpoints | POSTs a `[STATUS TEST]` alert like the ESP32 does, waits for it to sync back, auto-resolves it |
| MQTT | Broker connect + publish/echo | mqtt.js over WebSocket to `NEXT_PUBLIC_MQTT_URL` |
| Tunnels | Any URL you list | `NEXT_PUBLIC_HEALTH_PROBES='[{"name":"ngrok","url":"https://…"}]'` |
| External | MediaPipe CDN/model, OSM tiles | no-cors reachability probes |
| Device | Online, HTTPS, mic / camera / location permissions | Browser APIs, with a "Grant" button |

It also flags **mixed content**: if the app is served over HTTPS (Vercel), the
browser blocks `ws://` / `http://` connections. Point MQTT at a `wss://` URL (for example through a tunnel).

## Optional firmware additions

- `POST <site>/api/heartbeat?device=teddy-esp32&rssi=<WiFi.RSSI()>&fw=<version>` every ~10s.
- After playing audio: `POST <site>/api/hardware-ack` with `{"id": "<id from the MQTT message>"}`.
  The speaker test then turns green on its own, with no "I heard it" click needed.

## Running

```bash
npx convex dev        # deploys schema + convex/health.ts, writes .env.local
npm run dev           # app: http://localhost:3000, dashboard: http://localhost:3000/status
```
