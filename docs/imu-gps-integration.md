# Upsaathi teddy: IMU and GPS handover

**For:** the hardware team. **From:** the app team.

Send both sensors the same way you already send the cry alert: an HTTPS POST with a small JSON body. No MQTT, no new libraries on the network side.

| Sensor | What it does in the app | Send to | When |
|---|---|---|---|
| IMU | Fall alarm with a Call button | `POST /api/fall-detected` | Only when a fall happens |
| GPS | "Teddy location" page | `POST /api/location` | Every 30 seconds |

**Base URL:** `https://intent-schnauzer-31.convex.site` (same as the cry alert)

An IMU can't give a location. It measures movement only, so location needs a separate GPS module.

## 1. Please send us these details

**Board**

1. Which board will the IMU and GPS be wired to: the teddy ESP32 (which model: ESP32 or ESP32-S3?) or the LicheeRV Nano?
2. Your latest teddy firmware (`.ino`), if it is newer than `speaker-2.2.1`.

**IMU**

3. Module name (for example MPU6050, MPU9250, BNO055).
4. SDA and SCL pins, and the I2C address.
5. Is your fall detection code already working? If yes, what thresholds do you use?

**GPS**

6. Module name (for example NEO-6M, NEO-M8N).
7. RX and TX pins, and the baud rate (usually 9600).
8. Does it get a position indoors, where we will demo? How long does the first one take?

**Internet and power**

9. How will the teddy get internet outdoors: a phone hotspot or a SIM module? Without internet the location can't reach the app.
10. Is the battery enough for the GPS running all the time?

## 2. IMU: fall alert

Decide on the board that a fall happened, then send **one** request. Don't stream raw IMU readings.

```
POST https://intent-schnauzer-31.convex.site/api/fall-detected
Content-Type: application/json

{"message": "Fall detected by hardware!", "accelDeviation": 2.4, "gyroMagnitude": 310.5, "freefallDetected": true}
```

| Field | Type | Meaning |
|---|---|---|
| `message` | text | Optional. Shown in the notifications list |
| `accelDeviation` | number | How far the total acceleration is from 1 g at impact, in g |
| `gyroMagnitude` | number | Total rotation speed, in degrees per second |
| `freefallDetected` | true / false | Was there a free-fall just before the impact |

Success is `200 {"success": true}`.

**Wait at least 30 seconds between fall alerts.** Every request creates a new alarm in the app.

### In the teddy firmware

`post_fall_alert()` is already in `teddy_integrated.ino` and sends this request for you, with retries. In the copy we have (`speaker-2.2.1`), **nothing calls it yet** and there is no IMU code. Read the IMU in its own task and call:

```cpp
post_fall_alert(accelDeviation, gyroMagnitude, freefallDetected);
```

Starting point for the rule, to be tuned with real drops: total acceleration below about 0.4 g (free-fall), then above about 2.5 g within half a second (impact).

## 3. GPS: location

```
POST https://intent-schnauzer-31.convex.site/api/location
Content-Type: application/json

{"lat": 12.971599, "lng": 77.594566, "accuracy": 8, "speed": 1.2, "satellites": 7}
```

| Field | Type | Needed | Meaning |
|---|---|---|---|
| `lat` | number | Yes | Latitude in decimal degrees, -90 to 90 |
| `lng` | number | Yes | Longitude in decimal degrees, -180 to 180 |
| `accuracy` | number | No | Estimated error in metres |
| `speed` | number | No | Speed in km/h |
| `satellites` | number | No | Satellites in use |
| `deviceId` | text | No | Default is `teddy-esp32` |

While the GPS has no position yet, send this instead, so the app shows "Searching for satellites":

```
{"fix": false, "satellites": 2}
```

| Reply | Meaning |
|---|---|
| `200 {"success": true, "fix": true}` | Position saved |
| `200 {"success": true, "fix": false}` | Received, no position yet |
| `400 {"success": false, "error": "..."}` | Wrong data. The error says what to fix |

Rules:

- Send **numbers, not text**: `12.97`, not `"12.97"`.
- Send **decimal degrees**, not the raw NMEA value (`1258.2959`). TinyGPSPlus already gives decimal degrees.
- Send every **30 seconds**. After 2 minutes of silence the app shows the GPS as offline.
- If a send fails, skip it and send the newest position next time.

### Code to add to `teddy_integrated.ino`

Install **TinyGPSPlus** (Mikal Hart) from the Library Manager. This code hasn't been compiled or run on a board, so treat it as a starting point.

At the top, with the other globals. Set your own pins:

```cpp
#include <TinyGPSPlus.h>
#define GPS_RX_PIN 16   // ESP32 pin wired to the GPS module's TX (ESP32-S3: use 18)
#define GPS_TX_PIN 17   // ESP32 pin wired to the GPS module's RX
struct GpsReport { bool fix; double lat, lng; float speedKmh; uint32_t satellites; };
static QueueHandle_t gpsReports = nullptr;   // holds only the newest report

static void gps_task(void *arg) {
  (void)arg;
  static TinyGPSPlus gps;
  uint32_t lastReport = 0;
  for (;;) {
    while (Serial2.available()) gps.encode(Serial2.read());
    if (millis() - lastReport >= 30000) {
      lastReport = millis();
      GpsReport r = {};
      r.fix = gps.location.isValid() && gps.location.age() < 5000;
      if (r.fix) { r.lat = gps.location.lat(); r.lng = gps.location.lng(); }
      r.speedKmh = gps.speed.isValid() ? gps.speed.kmph() : 0;
      r.satellites = gps.satellites.isValid() ? gps.satellites.value() : 0;
      xQueueOverwrite(gpsReports, &r);
    }
    vTaskDelay(pdMS_TO_TICKS(20));
  }
}
```

In `setup()`, **before** `net_task` is started:

```cpp
gpsReports = xQueueCreate(1, sizeof(GpsReport));
Serial2.setRxBufferSize(1024);
Serial2.begin(9600, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
xTaskCreate(gps_task, "gps", 4096, nullptr, 1, nullptr);
```

In `net_task()`, right after the `if (hasFall ...)` block. All network calls must stay in `net_task`:

```cpp
GpsReport g;
if (xQueueReceive(gpsReports, &g, 0) == pdTRUE) {
  JsonDocument doc;
  if (g.fix) { doc["lat"] = g.lat; doc["lng"] = g.lng; doc["speed"] = g.speedKmh; }
  else doc["fix"] = false;
  doc["satellites"] = g.satellites;
  String body; serializeJson(doc, body);
  postJson("/api/location", body);   // failed? the next report replaces it
}
```

## 4. Pins already used

| Board | Speaker | Microphone |
|---|---|---|
| ESP32 | 26, 25, **22** | 14, 27, 13 |
| ESP32-S3 | 15, 16, 6 | 4, 5, 7 |

- **ESP32:** pin 22 is the usual I2C SCL pin, but the speaker uses it. Put the IMU on other pins, for example `Wire.begin(21, 33)` for SDA 21, SCL 33.
- **ESP32:** pins 16 and 17 aren't free on boards with PSRAM (WROVER). Use two other pins for the GPS there.
- **ESP32-S3:** pin 16 is used by the speaker, so don't use it for the GPS.

## 5. Test without the board

```bash
curl -X POST https://intent-schnauzer-31.convex.site/api/location -H "Content-Type: application/json" -d '{"lat": 12.971599, "lng": 77.594566, "satellites": 7}'
```

```bash
curl -X POST https://intent-schnauzer-31.convex.site/api/fall-detected -H "Content-Type: application/json" -d '{"accelDeviation": 2.4, "gyroMagnitude": 310.5, "freefallDetected": true}'
```

The second one sets off a real fall alarm in the app.

## 6. Done when

- [ ] Dropping the teddy onto a cushion shows one fall alarm in the app within a few seconds.
- [ ] Normal play, hugging and carrying don't set off the alarm.
- [ ] Outdoors, "Teddy location" says **Live**, and the map link opens the right place.
- [ ] Indoors with no signal, it says **Searching for satellites**.
- [ ] Cry detection and the speaker still work with both sensors running.
