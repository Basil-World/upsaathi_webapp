// ESP32-CAM (AI-Thinker) — Upsaathi teddy sign camera  v2.0.0
//
// The app's "Read sign" button asks for a photo sequence. The camera picks the
// request up by polling Convex over HTTPS (GET /api/camera-trigger, every ~1 s);
// the old MQTT trigger still works as a second path. Each photo is POSTed to
// /api/camera-snapshot with the sequence id, Convex recognises the sign and the
// teddy's speaker says it.
//
// Changes from the hardware team's MQTT-only sketch:
//   - Convex URL + Wi-Fi credentials moved to secrets.h (copy secrets.example.h)
//   - HTTPS polling trigger (Convex cannot reach the public HiveMQ broker)
//   - x-sequence-id / x-frame-index / x-frame-count headers on each upload
//   - sequence runs from loop(), not inside the MQTT callback
//   - VGA photos with 2 PSRAM frame buffers (QVGA is too small for hand landmarks)
//   - the same sequence is never run twice (poll + MQTT can both deliver it)
//
// Libraries: PubSubClient, ArduinoJson (v6 or v7). Board: AI Thinker ESP32-CAM.
// Flash with GPIO0 -> GND, then remove that jumper and reset to run.

#include "esp_camera.h"
#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"
#include "secrets.h"   // WIFI_SSID, WIFI_PASSWORD, CONVEX_SITE_URL, CAMERA_UPLOAD_TOKEN
#ifndef TEDDY_KEY  // secrets.h from before keys existed
#define TEDDY_KEY ""
#endif

#define FW_VERSION "cam-2.0.0"

const char* DEVICE_ID = "teddy-001";
const String TRIGGER_URL  = String(CONVEX_SITE_URL) + "/api/camera-trigger";
const String SNAPSHOT_URL = String(CONVEX_SITE_URL) + "/api/camera-snapshot";
const unsigned long POLL_INTERVAL_MS = 1000;

// ---------- MQTT (optional second trigger path) ----------
#define USE_MQTT 1
const char* MQTT_BROKER    = "broker.hivemq.com";
const int   MQTT_PORT      = 1883;
const char* MQTT_TRIGGER   = "upsaathi/devices/teddy-001/camera/trigger";
const char* MQTT_CLIENT_ID = "esp32cam-teddy-001";
// ---------------------------------------------------------

const int MAX_COUNT       = 10;
const int MIN_INTERVAL_MS = 200;
const int MAX_INTERVAL_MS = 10000;

// AI-Thinker ESP32-CAM pin map
#define PWDN_GPIO_NUM     32
#define RESET_GPIO_NUM    -1
#define XCLK_GPIO_NUM      0
#define SIOD_GPIO_NUM     26
#define SIOC_GPIO_NUM     27
#define Y9_GPIO_NUM       35
#define Y8_GPIO_NUM       34
#define Y7_GPIO_NUM       39
#define Y6_GPIO_NUM       36
#define Y5_GPIO_NUM       21
#define Y4_GPIO_NUM       19
#define Y3_GPIO_NUM       18
#define Y2_GPIO_NUM        5
#define VSYNC_GPIO_NUM    25
#define HREF_GPIO_NUM     23
#define PCLK_GPIO_NUM     22
#define LED_GPIO_NUM       4

WebServer server(80);
WiFiClient mqttWifiClient;
PubSubClient mqttClient(mqttWifiClient);
WiFiClientSecure tls;          // reused for polling and uploads (keep-alive)
bool cameraOK = false;

// A trigger waiting to run (set by the poll or the MQTT callback, run from loop())
struct Trigger { bool pending; int count; int intervalMs; String sequenceId; };
Trigger nextTrigger = { false, 0, 0, "" };
String lastSequenceId = "";
volatile bool sequenceRunning = false;
unsigned long lastPollAt = 0;

// ─────────────────────────────────────────
// Camera
// ─────────────────────────────────────────
esp_err_t initCamera(pixformat_t fmt) {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk  = XCLK_GPIO_NUM;
  config.pin_pclk  = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href  = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn  = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = fmt;
  if (psramFound()) {
    // VGA (640x480): enough detail for the hand landmark model, ~30-60 KB per JPEG
    config.frame_size   = FRAMESIZE_VGA;
    config.jpeg_quality = 12;
    config.fb_count     = 2;
    config.fb_location  = CAMERA_FB_IN_PSRAM;
    config.grab_mode    = CAMERA_GRAB_LATEST;   // always a fresh frame, never a stale one
  } else {
    config.frame_size   = FRAMESIZE_QVGA;
    config.jpeg_quality = 12;
    config.fb_count     = 1;
    config.fb_location  = CAMERA_FB_IN_DRAM;
    config.grab_mode    = CAMERA_GRAB_WHEN_EMPTY;
  }
  return esp_camera_init(&config);
}

void startCamera() {
  esp_err_t err = initCamera(PIXFORMAT_JPEG);
  if (err == ESP_ERR_NOT_SUPPORTED) {
    Serial.println("Sensor has no JPEG support - falling back to RGB565");
    esp_camera_deinit();
    err = initCamera(PIXFORMAT_RGB565);
  }
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x\n", err);
    return;
  }
  // Photos must be upright. If the camera is mounted upside down in the teddy,
  // set both of these to 1 (rotates 180 degrees).
  sensor_t* s = esp_camera_sensor_get();
  s->set_vflip(s, 0);
  s->set_hmirror(s, 0);
  cameraOK = true;
  Serial.printf("Camera initialized OK (%s)\n", psramFound() ? "VGA, PSRAM" : "QVGA, no PSRAM");
}

// ─────────────────────────────────────────
// HTTPS helpers
// ─────────────────────────────────────────
void addCommonHeaders(HTTPClient& http) {
  http.addHeader("x-device-id", DEVICE_ID);
  if (strlen(CAMERA_UPLOAD_TOKEN) > 0) http.addHeader("x-upload-token", CAMERA_UPLOAD_TOKEN);
  if (strlen(TEDDY_KEY) > 0) http.addHeader("x-teddy-key", TEDDY_KEY);
}

// Upload one frame. Returns true on HTTP 200.
bool uploadSnapshot(uint8_t* buf, size_t len, const String& sequenceId, int index, int count) {
  HTTPClient http;
  http.setReuse(true);
  http.begin(tls, SNAPSHOT_URL);
  http.setTimeout(15000);                       // TLS on a weak hotspot needs time
  http.addHeader("Content-Type", "image/jpeg");
  addCommonHeaders(http);
  if (sequenceId.length() > 0) http.addHeader("x-sequence-id", sequenceId);
  http.addHeader("x-frame-index", String(index));
  http.addHeader("x-frame-count", String(count));

  int httpCode = http.POST(buf, len);
  if (httpCode > 0) {
    Serial.printf("Upload %d/%d -> %d  %s\n", index, count, httpCode, http.getString().c_str());
  } else {
    Serial.printf("Upload %d/%d failed: %s\n", index, count, http.errorToString(httpCode).c_str());
  }
  http.end();
  return httpCode == 200;
}

// Parse a trigger payload (same JSON from the poll and from MQTT) into nextTrigger
void acceptTrigger(const char* json, size_t length, const char* via) {
  JsonDocument doc;   // ArduinoJson v7; on v6 use StaticJsonDocument<384>
  DeserializationError error = deserializeJson(doc, json, length);
  if (error) {
    Serial.printf("[%s] JSON parse failed: %s\n", via, error.c_str());
    return;
  }
  const char* type = doc["type"];
  if (!type || String(type) != "capture_image_sequence") return;

  String sequenceId = doc["sequence_id"] | "";
  if (sequenceId.length() > 0 && (sequenceId == lastSequenceId || sequenceId == nextTrigger.sequenceId)) {
    Serial.printf("[%s] sequence %s already handled - ignored\n", via, sequenceId.c_str());
    return;
  }
  if (sequenceRunning || nextTrigger.pending) {
    Serial.printf("[%s] busy - trigger ignored\n", via);
    return;
  }
  nextTrigger.count      = constrain((int)(doc["count"] | 5), 1, MAX_COUNT);
  nextTrigger.intervalMs = constrain((int)(doc["interval_ms"] | 1000), MIN_INTERVAL_MS, MAX_INTERVAL_MS);
  nextTrigger.sequenceId = sequenceId;
  nextTrigger.pending    = true;
  Serial.printf("[%s] trigger: %d frames, %d ms apart, sequence %s\n", via,
                nextTrigger.count, nextTrigger.intervalMs, sequenceId.c_str());
}

// GET /api/camera-trigger -> 200 {trigger JSON} or 204 (nothing to do)
void pollTrigger() {
  HTTPClient http;
  http.setReuse(true);
  http.begin(tls, TRIGGER_URL);
  http.setTimeout(8000);
  addCommonHeaders(http);
  int httpCode = http.GET();
  if (httpCode == 200) {
    String body = http.getString();
    acceptTrigger(body.c_str(), body.length(), "poll");
  } else if (httpCode != 204) {
    Serial.printf("Trigger poll -> %d %s\n", httpCode,
                  httpCode < 0 ? http.errorToString(httpCode).c_str() : "");
  }
  http.end();
}

// Wait for ms while keeping MQTT and the web server serviced
void waitServiced(unsigned long ms) {
  unsigned long t = millis();
  while (millis() - t < ms) {
#if USE_MQTT
    mqttClient.loop();
#endif
    delay(10);
  }
}

// ─────────────────────────────────────────
// Capture sequence
// ─────────────────────────────────────────
void runSequence(const Trigger& trig) {
  if (!cameraOK) {
    Serial.println("Camera not ready");
    return;
  }
  sequenceRunning = true;   // live viewer backs off from here
  lastSequenceId = trig.sequenceId;

  // Throw away one frame so the first photo is taken now, not before the trigger
  camera_fb_t* stale = esp_camera_fb_get();
  if (stale) esp_camera_fb_return(stale);

  for (int i = 1; i <= trig.count; i++) {
    unsigned long shotAt = millis();
    camera_fb_t* snap = esp_camera_fb_get();
    if (!snap) {
      Serial.println("Frame grab failed");
      waitServiced(trig.intervalMs);
      continue;
    }

    uint8_t* buf  = NULL;
    size_t   len  = 0;
    bool     conv = false;
    if (snap->format == PIXFORMAT_JPEG) {
      buf = snap->buf;
      len = snap->len;
    } else {
      conv = frame2jpg(snap, 60, &buf, &len);
      if (!conv) {
        esp_camera_fb_return(snap);
        Serial.println("JPEG conversion failed");
        waitServiced(trig.intervalMs);
        continue;
      }
    }

    Serial.printf("Snapshot %d/%d - %u bytes\n", i, trig.count, (unsigned)len);
    if (!uploadSnapshot(buf, len, trig.sequenceId, i, trig.count)) {
      // One retry: a dropped TLS connection is the usual cause
      uploadSnapshot(buf, len, trig.sequenceId, i, trig.count);
    }

    if (conv) free(buf);
    esp_camera_fb_return(snap);

    // interval_ms is the gap between shots; the upload time already counts toward it
    unsigned long spent = millis() - shotAt;
    if (i < trig.count && spent < (unsigned long)trig.intervalMs) waitServiced(trig.intervalMs - spent);
  }

  sequenceRunning = false;
  Serial.println("Sequence complete. Returning to standby.");
}

// ─────────────────────────────────────────
// MQTT (optional)
// ─────────────────────────────────────────
void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  if (String(topic) != MQTT_TRIGGER) return;
  acceptTrigger((const char*)payload, length, "mqtt");   // runs from loop(), not here
}

unsigned long lastMqttAttempt = 0;
void reconnectMQTT() {
  // One quick attempt every 15 s; never blocks the HTTPS poll for long
  if (millis() - lastMqttAttempt < 15000) return;
  lastMqttAttempt = millis();
  if (mqttClient.connect(MQTT_CLIENT_ID)) {
    mqttClient.subscribe(MQTT_TRIGGER);
    Serial.printf("MQTT connected, subscribed to %s\n", MQTT_TRIGGER);
  } else {
    Serial.printf("MQTT connect failed, rc=%d (HTTPS polling still works)\n", mqttClient.state());
  }
}

// ─────────────────────────────────────────
// Web server (live viewer for aiming the camera)
// ─────────────────────────────────────────
void handleCapture() {
  if (sequenceRunning) { server.send(503, "text/plain", "Busy"); return; }
  if (!cameraOK) { server.send(500, "text/plain", "Camera not initialized"); return; }
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) { server.send(500, "text/plain", "Camera capture failed"); return; }

  uint8_t* jpgBuf = NULL;
  size_t   jpgLen = 0;
  bool converted  = false;
  if (fb->format == PIXFORMAT_JPEG) {
    jpgBuf = fb->buf;
    jpgLen = fb->len;
  } else {
    converted = frame2jpg(fb, 60, &jpgBuf, &jpgLen);
    if (!converted) {
      esp_camera_fb_return(fb);
      server.send(500, "text/plain", "JPEG conversion failed");
      return;
    }
  }

  server.sendHeader("Cache-Control", "no-store");
  WiFiClient client = server.client();
  server.setContentLength(jpgLen);
  server.send(200, "image/jpeg", "");
  client.write(jpgBuf, jpgLen);

  if (converted) free(jpgBuf);
  esp_camera_fb_return(fb);
}

void handleRoot() {
  server.send(200, "text/html",
    "<html><head><meta charset='UTF-8'><title>ESP32-CAM Live</title></head>"
    "<body style='text-align:center;font-family:sans-serif'>"
    "<h2>ESP32-CAM live</h2>"
    "<img id='snap' style='max-width:90%'>"
    "<p id='fps'></p>"
    "<script>"
    "var img=document.getElementById('snap');"
    "var fps=document.getElementById('fps');"
    "var n=0,t0=Date.now();"
    "function next(){img.src='/capture?t='+Date.now();}"
    "img.onload=function(){"
    "  n++;"
    "  if(n%10==0){fps.textContent=(10000/(Date.now()-t0)).toFixed(1)+' fps';t0=Date.now();}"
    "  next();"
    "};"
    "img.onerror=function(){setTimeout(next,500);};"
    "next();"
    "</script>"
    "</body></html>");
}

// ─────────────────────────────────────────
// Setup / loop
// ─────────────────────────────────────────
void connectWiFi() {
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to WiFi");
  int retries = 0;
  while (WiFi.status() != WL_CONNECTED && retries < 40) {
    delay(500);
    Serial.print(".");
    retries++;
  }
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("\nWiFi failed - check credentials/signal.");
  } else {
    Serial.printf("\nOpen: http://%s   (RSSI %d dBm)\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
  }
}

void setup() {
  // Brownout detector off: the ESP32-CAM's camera + Wi-Fi current spikes trip it on
  // marginal supplies. Use a solid 5 V / 2 A supply; random resets mean power, not code.
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);

  pinMode(LED_GPIO_NUM, OUTPUT);
  digitalWrite(LED_GPIO_NUM, LOW);

  Serial.begin(115200);
  Serial.printf("\nUpsaathi teddy camera %s\n", FW_VERSION);

  startCamera();

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  connectWiFi();

  tls.setInsecure();   // same as the speaker firmware; pin the CA later for production

#if USE_MQTT
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setCallback(onMqttMessage);
  mqttClient.setKeepAlive(60);
  mqttClient.setBufferSize(512);
  mqttClient.setSocketTimeout(3);
  reconnectMQTT();
#endif

  server.on("/", handleRoot);
  server.on("/capture", handleCapture);
  server.begin();
}

void loop() {
  server.handleClient();

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi lost - reconnecting");
    WiFi.disconnect();
    connectWiFi();
    return;
  }

#if USE_MQTT
  if (!mqttClient.connected()) reconnectMQTT();
  mqttClient.loop();
#endif

  if (nextTrigger.pending) {
    Trigger trig = nextTrigger;
    nextTrigger.pending = false;
    nextTrigger.sequenceId = "";
    runSequence(trig);
    lastPollAt = millis();
    return;
  }

  if (millis() - lastPollAt >= POLL_INTERVAL_MS) {
    lastPollAt = millis();
    pollTrigger();
  }
}
