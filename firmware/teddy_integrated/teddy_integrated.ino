/*
 * UP Saathi ESP32 integrated node -- speaker-2.2.1
 *
 * 2.2.1: demo mode: alert on the FIRST window with cry >= 0.70 (was 3 windows in a row >= 0.85),
 *        so the alert comes within one window of the cry. More false positives; raise
 *        CRY_THRESHOLD / CRY_CONSECUTIVE_WINDOWS again for real use.
 *
 * 2.2.0: cry detection needs 3 consecutive windows >= 0.85 (was one window >= 0.70)
 *        and sends {"message","confidence"} to /api/cry-detected.
 *
 * Changes vs 2.1.1 (from the app team, after reset_reason=6 "task watchdog"):
 *  A. The task watchdog no longer REBOOTS the board. It is reconfigured at boot
 *     (20 s, watches both idle tasks, trigger_panic = false), so if a task hogs a
 *     core the watchdog PRINTS which task it was and the board keeps running
 *     instead of resetting mid-playback. Look for "task_wdt:" in the Serial Monitor.
 *  B. The audio path yields the CPU on every network chunk and every I2S write
 *     (vTaskDelay(1)), so the idle task on core 0 always gets time while the WAV
 *     is downloaded and played. This removes the most likely watchdog trigger.
 *  C. net_task priority lowered 5 -> 3 (still above loop/idle, below Wi-Fi/lwIP).
 *  D. Every audio stage is logged with a millisecond timestamp ([t=...]), so one
 *     run shows exactly which stage was reached if anything still goes wrong.
 *  E. Wi-Fi credentials moved out of the sketch into secrets.h
 *     (WIFI_SSID / WIFI_PASSWORD). Do not share or commit secrets.h.
 *
 * Unchanged from 2.1.1: backend contract, cry detection, fall alerts, pins,
 * wav_pcm_player.h, buffer sizes.
 *
 * Backend check (2026-10-11): Convex serves the WAV with Content-Length,
 * Connection: close, ~0.2 s total; the server side is not the cause.
 */
#include <Arduino.h>
#include <cry_v2_inferencing.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include "driver/i2s.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "esp_heap_caps.h"
#include "esp_system.h"
#include "esp_task_wdt.h"
#include "esp_wifi.h"
#include <atomic>
#include <math.h>
#include <string.h>
#include "secrets.h"
#ifndef TEDDY_KEY  // secrets.h from before keys existed
#define TEDDY_KEY ""
#endif
#include "wav_pcm_player.h"

#if !defined(EI_CLASSIFIER_SENSOR) || EI_CLASSIFIER_SENSOR != EI_CLASSIFIER_SENSOR_MICROPHONE
#error "This sketch requires the cry_v2 microphone/audio model."
#endif
#if ARDUINOJSON_VERSION_MAJOR < 7
#error "Install ArduinoJson version 7 from Library Manager."
#endif
#if !defined(WIFI_SSID) || !defined(WIFI_PASSWORD)
#error "Define WIFI_SSID and WIFI_PASSWORD in secrets.h (see secrets.example.h)."
#endif

static const char *BASE_URL = "https://intent-schnauzer-31.convex.site";
static const char *DEVICE_ID = "teddy-esp32";
static const char *FW_VERSION = "speaker-2.2.1";
static const uint32_t POLL_INTERVAL_MS = 10000;
static const uint32_t RETRY_INTERVAL_MS = 5000;
static const uint32_t CRY_COOLDOWN_MS = 30000;
static const uint32_t MUTE_AFTER_MS = 1500;
static const uint32_t HTTP_TIMEOUT_MS = 15000;
static const uint32_t CAPTURE_STACK_BYTES = 8192;
static const uint32_t NET_STACK_BYTES = 32768;
static const UBaseType_t NET_TASK_PRIORITY = 3;               // C: was 5
static const uint32_t TASK_WDT_TIMEOUT_MS = 20000;            // A
static const size_t MAX_JSON_BYTES = 4096;
static const size_t MAX_COMMAND_ID = 128;
static const size_t MAX_AUDIO_URL = 2048;
static const uint32_t MAX_TRANSFER_MS = 60000;
static const float CRY_THRESHOLD = 0.70f;                     // demo: first window (2.2.0 used 0.85)
static const int CRY_CONSECUTIVE_WINDOWS = 1;                  // demo: alert on the first window (2.2.0 used 3 in a row)
static const char *CRY_LABEL = "cry";
static const uint32_t MIN_HEAP_FOR_AUDIO = 40000;

#if CONFIG_IDF_TARGET_ESP32S3
#define SPK_BCLK_PIN 15
#define SPK_LRC_PIN 16
#define SPK_DIN_PIN 6
#define MIC_SCK_PIN 4
#define MIC_WS_PIN 5
#define MIC_SD_PIN 7
#else
#define SPK_BCLK_PIN 26
#define SPK_LRC_PIN 25
#define SPK_DIN_PIN 22
#define MIC_SCK_PIN 14
#define MIC_WS_PIN 27
#define MIC_SD_PIN 13
#endif
#if CONFIG_FREERTOS_UNICORE
static const BaseType_t CAPTURE_CORE = 0;
#else
static const BaseType_t CAPTURE_CORE = 1;
#endif
#define MIC_PORT I2S_NUM_0
#define SPK_PORT I2S_NUM_1
#define MIC_SHIFT 14
static const uint32_t SPK_DMA_COUNT = 8, SPK_DMA_LENGTH = 256;

static void capture_samples(void *arg);
static void net_task(void *arg);
static std::atomic<bool> audioPlaying(false), networkBusy(false);
static std::atomic<bool> classifierResetPending(true), cryPending(false);
static std::atomic<float> cryConfidence(0.0f);                // highest score in the confirmed streak
static int cryStreak = 0;                                      // consecutive windows above threshold (loop task only)
static float cryStreakPeak = 0.0f;
static std::atomic<uint32_t> mutedUntil(0), captureDrops(0);
static std::atomic<float> volume_level(1.2f);   // max allowed; use 1.0f if it sounds distorted
static TaskHandle_t captureTaskHandle = nullptr, netTaskHandle = nullptr;
static SemaphoreHandle_t classifierMutex = nullptr;
static QueueHandle_t freeBuffers = nullptr, readyBuffers = nullptr;
static QueueHandle_t wifiEvents = nullptr, fallAlerts = nullptr;
static int16_t *micBuffers[2] = {nullptr, nullptr};
static int16_t *activeInferenceBuffer = nullptr;
static uint32_t current_sample_rate = 16000;

struct WifiEventMessage { bool gotIp; uint8_t reason; };
struct FallAlert { float accelDeviation; float gyroMagnitude; bool freefallDetected; };
struct Command { String id; String action; String audioUrl; };
static bool do_hardware_sync(Command &command);

static bool due(uint32_t now, uint32_t deadline) {
  return static_cast<int32_t>(now - deadline) >= 0;
}
static bool isMuted() {
  return audioPlaying.load() || !due(millis(), mutedUntil.load());
}
static bool capturePaused() { return networkBusy.load() || isMuted(); }

static const char *resetReasonName(esp_reset_reason_t reason) {
  switch (reason) {
    case ESP_RST_POWERON: return "power-on";
    case ESP_RST_EXT: return "external reset";
    case ESP_RST_SW: return "software reset";
    case ESP_RST_PANIC: return "panic; inspect the previous backtrace";
    case ESP_RST_INT_WDT: return "interrupt watchdog";
    case ESP_RST_TASK_WDT: return "task watchdog";
    case ESP_RST_WDT: return "watchdog";
    case ESP_RST_BROWNOUT: return "brownout / supply dip";
    default: return "other";
  }
}
static void logMemory(const char *phase) {
  Serial.printf("[MEM t=%lu] %s: free=%u largest=%u minimum=%u stack_free=%u\n",
    static_cast<unsigned long>(millis()), phase,
    static_cast<unsigned>(heap_caps_get_free_size(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT)),
    static_cast<unsigned>(heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT)),
    static_cast<unsigned>(heap_caps_get_minimum_free_size(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT)),
    static_cast<unsigned>(uxTaskGetStackHighWaterMark(nullptr)));
}
static void fatal(const char *message) {
  Serial.printf("[FATAL] %s\n", message);
  logMemory("startup failure");
  for (;;) delay(1000);
}

// A: report watchdog starvation instead of rebooting.
static void configureTaskWatchdog() {
  esp_task_wdt_config_t cfg = {};
  cfg.timeout_ms = TASK_WDT_TIMEOUT_MS;
  cfg.idle_core_mask = (1U << portNUM_PROCESSORS) - 1U;  // watch IDLE on every core
  cfg.trigger_panic = false;                             // log the culprit, don't reset
  esp_err_t err = esp_task_wdt_reconfigure(&cfg);
  if (err == ESP_ERR_INVALID_STATE) err = esp_task_wdt_init(&cfg);  // TWDT not running yet
  Serial.printf("[BOOT] task watchdog: %u ms, panic=off (%s)\n",
                static_cast<unsigned>(TASK_WDT_TIMEOUT_MS), esp_err_to_name(err));
}

// NetworkPause is used ONLY for sync/POST requests, NOT for audio playback.
class NetworkPause {
 public:
  NetworkPause() {
    networkBusy.store(true);
    classifierResetPending.store(true);
    locked_ = xSemaphoreTake(classifierMutex, pdMS_TO_TICKS(5000)) == pdTRUE;
    if (!locked_) Serial.println("[NET] classifier did not pause; request skipped");
  }
  ~NetworkPause() {
    if (locked_) xSemaphoreGive(classifierMutex);
    networkBusy.store(false);
  }
  bool ok() const { return locked_; }
 private:
  bool locked_ = false;
};

static bool writeSpeaker(const int16_t *samples, size_t frames) {
  const uint8_t *data = reinterpret_cast<const uint8_t *>(samples);
  const size_t bytes = frames * 2U * sizeof(int16_t);
  size_t offset = 0;
  while (offset < bytes) {
    size_t written = 0;
    const esp_err_t err = i2s_write(SPK_PORT, data + offset, bytes - offset,
                                  &written, pdMS_TO_TICKS(2000));
    if (err != ESP_OK || !written || written > bytes - offset) {
      Serial.printf("[I2S] TX failed: err=%d bytes=%u/%u\n", static_cast<int>(err),
                    static_cast<unsigned>(offset), static_cast<unsigned>(bytes));
      return false;
    }
    offset += written;
    vTaskDelay(1);  // B: let IDLE run between DMA writes
  }
  return true;
}
static bool set_speaker_rate(uint32_t rate) {
  if (rate == current_sample_rate) return true;
  const esp_err_t err = i2s_set_sample_rates(SPK_PORT, rate);
  if (err != ESP_OK) {
    Serial.printf("[I2S] rate change failed: %d\n", static_cast<int>(err));
    return false;
  }
  current_sample_rate = rate;
  return true;
}
static bool drainSpeaker() {
  static const int16_t silence[SPK_DMA_LENGTH * 2] = {};
  for (uint32_t i = 0; i < SPK_DMA_COUNT; ++i)
    if (!writeSpeaker(silence, SPK_DMA_LENGTH)) return false;
  delay((SPK_DMA_LENGTH * 1000U + current_sample_rate - 1) / current_sample_rate + 10);
  return i2s_zero_dma_buffer(SPK_PORT) == ESP_OK;
}
static bool init_speaker() {
  i2s_config_t cfg = {};
  cfg.mode = static_cast<i2s_mode_t>(I2S_MODE_MASTER | I2S_MODE_TX);
  cfg.sample_rate = 16000;
  cfg.bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT;
  cfg.channel_format = I2S_CHANNEL_FMT_RIGHT_LEFT;
  cfg.communication_format = I2S_COMM_FORMAT_STAND_I2S;
  cfg.dma_buf_count = SPK_DMA_COUNT;
  cfg.dma_buf_len = SPK_DMA_LENGTH;
  cfg.tx_desc_auto_clear = true;
  i2s_pin_config_t pins = {};
  pins.mck_io_num = I2S_PIN_NO_CHANGE;
  pins.bck_io_num = SPK_BCLK_PIN;
  pins.ws_io_num = SPK_LRC_PIN;
  pins.data_out_num = SPK_DIN_PIN;
  pins.data_in_num = I2S_PIN_NO_CHANGE;
  esp_err_t err = i2s_driver_install(SPK_PORT, &cfg, 0, nullptr);
  if (err != ESP_OK) return false;
  if (i2s_set_pin(SPK_PORT, &pins) != ESP_OK) {
    i2s_driver_uninstall(SPK_PORT);
    return false;
  }
  i2s_zero_dma_buffer(SPK_PORT);
  Serial.println("[I2S] Speaker initialized");
  return true;
}
static void play_beep() {
  int16_t buf[256];
  const int totalSamples = 2400;
  for (int i = 0; i < totalSamples; i += 128) {
    const int count = (totalSamples - i < 128) ? totalSamples - i : 128;
    for (int j = 0; j < count; ++j) {
      const float phase = 2.0f * 3.14159265f * 880.0f * (i + j) / 16000.0f;
      const int16_t sample = static_cast<int16_t>(20000.0f * volume_level.load() * sinf(phase));
      buf[2 * j] = buf[2 * j + 1] = sample;
    }
    if (!writeSpeaker(buf, count)) break;
  }
  drainSpeaker();
}
static void check_live_tuning() {
  static char command[32] = {};
  static size_t count = 0;
  while (Serial.available()) {
    const char c = static_cast<char>(Serial.read());
    if (c == '\r') continue;
    if (c == '\n') {
      command[count] = '\0';
      float value = 0;
      if ((command[0] == 'v' || command[0] == 'V') &&
          sscanf(command + 1, "%f", &value) == 1 && isfinite(value)) {
        value = fmaxf(0.0f, fminf(1.2f, value));
        volume_level.store(value);
        Serial.printf("[AUDIO] Volume %.0f%%\n", value * 100.0f);
      }
      count = 0;
    } else if (count < sizeof(command) - 1) {
      command[count++] = c;
    }
  }
}

static bool init_microphone() {
  i2s_config_t cfg = {};
  cfg.mode = static_cast<i2s_mode_t>(I2S_MODE_MASTER | I2S_MODE_RX);
  cfg.sample_rate = EI_CLASSIFIER_FREQUENCY;
  cfg.bits_per_sample = I2S_BITS_PER_SAMPLE_32BIT;
  cfg.channel_format = I2S_CHANNEL_FMT_ONLY_LEFT;
  cfg.communication_format = I2S_COMM_FORMAT_STAND_I2S;
  cfg.intr_alloc_flags = ESP_INTR_FLAG_LEVEL1;
  cfg.dma_buf_count = 4;
  cfg.dma_buf_len = 256;
  i2s_pin_config_t pins = {};
  pins.mck_io_num = I2S_PIN_NO_CHANGE;
  pins.bck_io_num = MIC_SCK_PIN;
  pins.ws_io_num = MIC_WS_PIN;
  pins.data_out_num = I2S_PIN_NO_CHANGE;
  pins.data_in_num = MIC_SD_PIN;
  if (i2s_driver_install(MIC_PORT, &cfg, 0, nullptr) != ESP_OK) return false;
  if (i2s_set_pin(MIC_PORT, &pins) != ESP_OK) {
    i2s_driver_uninstall(MIC_PORT);
    return false;
  }
  i2s_zero_dma_buffer(MIC_PORT);
  return true;
}
static bool microphone_inference_start() {
  if (captureTaskHandle) return false;
  freeBuffers = xQueueCreate(2, sizeof(uint8_t));
  readyBuffers = xQueueCreate(2, sizeof(uint8_t));
  for (uint8_t i = 0; i < 2; ++i)
    micBuffers[i] = static_cast<int16_t *>(malloc(EI_CLASSIFIER_SLICE_SIZE * sizeof(int16_t)));
  if (!freeBuffers || !readyBuffers || !micBuffers[0] || !micBuffers[1]) return false;
  for (uint8_t i = 0; i < 2; ++i) xQueueSend(freeBuffers, &i, 0);
  if (!init_microphone()) return false;
  const BaseType_t created = xTaskCreatePinnedToCore(capture_samples, "capture",
    CAPTURE_STACK_BYTES, nullptr, 10, &captureTaskHandle, CAPTURE_CORE);
  if (created != pdPASS) return false;
  Serial.printf("[TASK] capture started once: core=%d stack=%u\n", CAPTURE_CORE,
                static_cast<unsigned>(CAPTURE_STACK_BYTES));
  return true;
}
static void capture_samples(void *arg) {
  (void)arg;
  static int32_t raw[256];
  uint8_t index = 0;
  bool ownsBuffer = false;
  size_t count = 0;
  uint32_t lastReadError = 0;
  for (;;) {
    size_t bytesRead = 0;
    const esp_err_t err = i2s_read(MIC_PORT, raw, sizeof(raw), &bytesRead, pdMS_TO_TICKS(250));
    if (err != ESP_OK || !bytesRead) {
      if (millis() - lastReadError > 5000) {
        Serial.printf("[MIC] read stalled: err=%d\n", static_cast<int>(err));
        lastReadError = millis();
      }
      if (ownsBuffer) { xQueueSend(freeBuffers, &index, 0); ownsBuffer = false; count = 0; }
      captureDrops.fetch_add(1);
      vTaskDelay(pdMS_TO_TICKS(10));
      continue;
    }
    if (capturePaused()) {
      if (ownsBuffer) { xQueueSend(freeBuffers, &index, 0); ownsBuffer = false; count = 0; }
      continue;
    }
    const size_t samples = bytesRead / sizeof(int32_t);
    for (size_t i = 0; i < samples; ++i) {
      if (!ownsBuffer) {
        if (xQueueReceive(freeBuffers, &index, 0) != pdTRUE) {
          captureDrops.fetch_add(1);
          break;
        }
        ownsBuffer = true;
        count = 0;
      }
      int32_t sample = raw[i] >> MIC_SHIFT;
      if (sample > 32767) sample = 32767;
      if (sample < -32768) sample = -32768;
      micBuffers[index][count++] = static_cast<int16_t>(sample);
      if (count == EI_CLASSIFIER_SLICE_SIZE) {
        if (xQueueSend(readyBuffers, &index, 0) != pdTRUE) {
          xQueueSend(freeBuffers, &index, 0);
          captureDrops.fetch_add(1);
        }
        ownsBuffer = false;
        count = 0;
      }
    }
  }
}
static int microphone_audio_signal_get_data(size_t offset, size_t length, float *out) {
  if (!activeInferenceBuffer || offset > EI_CLASSIFIER_SLICE_SIZE ||
      length > EI_CLASSIFIER_SLICE_SIZE - offset) return -1;
  numpy::int16_to_float(activeInferenceBuffer + offset, out, length);
  return 0;
}

class BoundedBodyStream : public Stream {
 public:
  BoundedBodyStream(char *destination, size_t capacity) : data_(destination), capacity_(capacity) {
    data_[0] = '\0';
  }
  size_t write(uint8_t b) override { return write(&b, 1); }
  size_t write(const uint8_t *bytes, size_t length) override {
    if (length > capacity_ - count_) { overflow_ = true; return 0; }
    memcpy(data_ + count_, bytes, length);
    count_ += length;
    data_[count_] = '\0';
    return length;
  }
  int available() override { return 0; }
  int read() override { return -1; }
  int peek() override { return -1; }
  void flush() override {}
  bool overflow() const { return overflow_; }
  size_t size() const { return count_; }
 private:
  char *data_;
  size_t capacity_, count_ = 0;
  bool overflow_ = false;
};

static WiFiClientSecure httpsClient, audioHttpsClient;
static char jsonBody[MAX_JSON_BYTES + 1];
static void configureHttp(HTTPClient &http, WiFiClientSecure &client) {
  client.stop();
  client.setInsecure();
  client.setHandshakeTimeout(15);
  http.setReuse(false);
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.setUserAgent("UP-Saathi/2.2.0 ESP32");
}
static void logHttpFailure(const char *operation, int code, HTTPClient &http, WiFiClientSecure &client) {
  Serial.printf("[NET t=%lu] %s failed: %d (%s), wifi=%d RSSI=%d\n",
                static_cast<unsigned long>(millis()), operation, code,
                http.errorToString(code).c_str(), static_cast<int>(WiFi.status()), WiFi.RSSI());
  if (code < 0) {
    char tlsError[160] = {};
    const int tlsCode = client.lastError(tlsError, sizeof(tlsError));
    Serial.printf("[TLS] code=%d detail=%s\n", tlsCode, tlsError);
  }
  logMemory(operation);
}
// Tells Convex which teddy this is. Only for Convex's own addresses, never for audio_url.
static void addTeddyKey(HTTPClient &http) {
  if (strlen(TEDDY_KEY) > 0) http.addHeader("x-teddy-key", TEDDY_KEY);
}
static bool postJson(const char *path, const String &body) {
  NetworkPause pause;
  if (!pause.ok() || WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  configureHttp(http, httpsClient);
  if (!http.begin(httpsClient, String(BASE_URL) + path)) return false;
  http.addHeader("Content-Type", "application/json");
  addTeddyKey(http);
  const int code = http.POST(body);
  const bool ok = code >= 200 && code < 300;
  if (ok) Serial.printf("[NET] POST %s -> %d\n", path, code);
  else logHttpFailure(path, code, http, httpsClient);
  http.end();
  httpsClient.stop();
  return ok;
}
static bool ackCommand(const String &id) {
  JsonDocument doc;
  doc["id"] = id;
  String body;
  serializeJson(doc, body);
  return postJson("/api/hardware-ack", body);
}
static bool do_hardware_sync(Command &command) {
  NetworkPause pause;
  if (!pause.ok() || WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  configureHttp(http, httpsClient);
  char url[384];
  snprintf(url, sizeof(url), "%s/api/hardware-sync?device=%s&rssi=%d&fw=%s&uptime=%lu",
           BASE_URL, DEVICE_ID, WiFi.RSSI(), FW_VERSION, static_cast<unsigned long>(millis()));
  if (!http.begin(httpsClient, url)) { Serial.println("[SYNC] http.begin failed"); return false; }
  addTeddyKey(http);
  const int code = http.GET();
  if (code != HTTP_CODE_OK) {
    logHttpFailure("hardware-sync", code, http, httpsClient);
    http.end(); httpsClient.stop();
    return false;
  }
  BoundedBodyStream body(jsonBody, MAX_JSON_BYTES);
  const int expected = http.getSize();
  const int received = expected > static_cast<int>(MAX_JSON_BYTES) ? -1 : http.writeToStream(&body);
  http.end(); httpsClient.stop();
  if (received < 0 || body.overflow() || (expected >= 0 && received != expected)) {
    Serial.printf("[SYNC] JSON response incomplete/too large: bytes=%d expected=%d\n", received, expected);
    return false;
  }
  JsonDocument doc;
  const DeserializationError error = deserializeJson(doc, jsonBody, body.size(),
                                                     DeserializationOption::NestingLimit(6));
  if (error || !doc["hasCommand"].is<bool>()) {
    Serial.printf("[SYNC] invalid JSON/hasCommand: %s\n", error.c_str());
    return false;
  }
  if (!doc["hasCommand"].as<bool>()) return false;
  const char *id = doc["id"] | "";
  const char *action = doc["action"] | "";
  const char *audioUrl = doc["audio_url"] | "";
  if (!*id || strlen(id) > MAX_COMMAND_ID || !*action || strlen(action) > 64 ||
      strlen(audioUrl) > MAX_AUDIO_URL) {
    Serial.println("[SYNC] invalid/oversized command fields; not acking");
    return false;
  }
  command.id = id;
  command.action = action;
  command.audioUrl = audioUrl;
  Serial.printf("[SYNC t=%lu] command id=%s action=%s URL_length=%u\n",
                static_cast<unsigned long>(millis()), id, action,
                static_cast<unsigned>(command.audioUrl.length()));
  return true;
}

static bool wavFormat(void *, uint32_t rate, uint16_t channels) {
  if (!set_speaker_rate(rate)) return false;
  Serial.printf("[AUDIO t=%lu] Playing %u Hz %u ch\n", static_cast<unsigned long>(millis()),
                static_cast<unsigned>(rate), channels);
  return true;
}
static bool wavPcm(void *, int16_t *stereo, size_t frames) {
  const float volume = volume_level.load();
  for (size_t i = 0; i < frames * 2U; ++i) {
    const float scaled = fmaxf(-32768.0f, fminf(32767.0f, stereo[i] * volume));
    stereo[i] = static_cast<int16_t>(scaled);
  }
  return writeSpeaker(stereo, frames);
}
class WavBodyStream : public Stream {
 public:
  WavBodyStream() : player(nullptr, wavFormat, wavPcm), started_(millis()) {}
  size_t write(uint8_t b) override { return write(&b, 1); }
  size_t write(const uint8_t *bytes, size_t length) override {
    if (millis() - started_ > MAX_TRANSFER_MS) { timedOut_ = true; return 0; }
    const bool ok = player.feed(bytes, length);
    vTaskDelay(1);  // B: yield on every network chunk so IDLE0 is never starved
    return ok ? length : 0;
  }
  int available() override { return 0; }
  int read() override { return -1; }
  int peek() override { return -1; }
  void flush() override {}
  bool timedOut() const { return timedOut_; }
  WavPcmPlayer player;
 private:
  uint32_t started_;
  bool timedOut_ = false;
};

static bool play_remote_wav_inner(const String &url) {
  if (!url.startsWith("https://")) {
    Serial.println("[AUDIO] invalid audio_url; expected HTTPS");
    return false;
  }

  httpsClient.stop();
  audioHttpsClient.stop();
  delay(100);

  const uint32_t freeHeap = heap_caps_get_free_size(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT);
  logMemory("before audio download");
  if (freeHeap < MIN_HEAP_FOR_AUDIO) {
    Serial.printf("[AUDIO] not enough heap (%u < %u); skipping download\n",
                  static_cast<unsigned>(freeHeap), static_cast<unsigned>(MIN_HEAP_FOR_AUDIO));
    return false;
  }

  Serial.printf("[AUDIO t=%lu] Download starting\n", static_cast<unsigned long>(millis()));
  HTTPClient http;
  configureHttp(http, audioHttpsClient);
  http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
  if (!http.begin(audioHttpsClient, url)) { Serial.println("[AUDIO] http.begin failed"); return false; }
  const int code = http.GET();
  if (code != HTTP_CODE_OK) {
    logHttpFailure("audio-download", code, http, audioHttpsClient);
    http.end(); audioHttpsClient.stop();
    return false;
  }
  const int expectedHttpBytes = http.getSize();
  Serial.printf("[AUDIO t=%lu] HTTP headers received: Content-Length=%d\n",
                static_cast<unsigned long>(millis()), expectedHttpBytes);
  logMemory("after audio TLS handshake");
  WavBodyStream stream;
  const int transferred = http.writeToStream(&stream);
  Serial.printf("[AUDIO t=%lu] body transferred: %d bytes\n",
                static_cast<unsigned long>(millis()), transferred);
  if (transferred < 0) logHttpFailure("audio-stream", transferred, http, audioHttpsClient);
  http.end(); audioHttpsClient.stop();
  const bool transportOk = transferred >= 0 && !stream.timedOut() &&
    (expectedHttpBytes < 0 || transferred == expectedHttpBytes);
  const bool pcmOk = transportOk && stream.player.finish();
  const bool ok = pcmOk && drainSpeaker();
  if (!ok) {
    Serial.printf("[AUDIO] incomplete: HTTP=%d expected=%d PCM=%u/%u timeout=%d detail=%s\n",
      transferred, expectedHttpBytes, static_cast<unsigned>(stream.player.receivedBytes()),
      static_cast<unsigned>(stream.player.expectedBytes()), stream.timedOut(), stream.player.error());
    i2s_zero_dma_buffer(SPK_PORT);
  } else {
    Serial.printf("[AUDIO t=%lu] Done (%u frames)\n", static_cast<unsigned long>(millis()),
                  static_cast<unsigned>(stream.player.frames()));
  }
  logMemory("after audio playback");
  return ok;
}

static bool play_remote_wav(const String &url) {
  if (WiFi.status() != WL_CONNECTED) return false;
  audioPlaying.store(true);
  classifierResetPending.store(true);
  const bool ok = play_remote_wav_inner(url);
  mutedUntil.store(millis() + MUTE_AFTER_MS);
  audioPlaying.store(false);
  classifierResetPending.store(true);
  return ok;
}

void post_fall_alert(float accelDeviation, float gyroMagnitude, bool freefallDetected) {
  if (!fallAlerts || !isfinite(accelDeviation) || !isfinite(gyroMagnitude)) return;
  const FallAlert event = {accelDeviation, gyroMagnitude, freefallDetected};
  if (xQueueSend(fallAlerts, &event, 0) != pdTRUE)
    Serial.println("[FALL] queue full; event dropped");
}
static void onWifiEvent(WiFiEvent_t event, WiFiEventInfo_t info) {
  WifiEventMessage message = {};
  if (event == ARDUINO_EVENT_WIFI_STA_GOT_IP) message.gotIp = true;
  else if (event == ARDUINO_EVENT_WIFI_STA_DISCONNECTED)
    message.reason = info.wifi_sta_disconnected.reason;
  else return;
  if (wifiEvents) xQueueSend(wifiEvents, &message, 0);
}
static char completedIds[8][MAX_COMMAND_ID + 1] = {};
static uint8_t nextCompletedId = 0;
static bool alreadyCompleted(const String &id) {
  for (size_t i = 0; i < 8; ++i) if (id == completedIds[i]) return true;
  return false;
}
static void rememberCompleted(const String &id) {
  if (alreadyCompleted(id)) return;
  memcpy(completedIds[nextCompletedId], id.c_str(), id.length() + 1);
  nextCompletedId = (nextCompletedId + 1) % 8;
}
static void net_task(void *arg) {
  (void)arg;
  Serial.printf("[TASK] net started once: core=0 stack=%u prio=%u\n",
                static_cast<unsigned>(NET_STACK_BYTES), static_cast<unsigned>(NET_TASK_PRIORITY));
  bool connecting = true, cancelling = false, pollImmediately = true;
  uint32_t attemptStarted = millis(), reconnectAt = millis() + RETRY_INTERVAL_MS;
  uint32_t lastPoll = 0, cryRetryAt = 0, ackRetryAt = 0, fallRetryAt = 0;
  int cryFails = 0, fallFails = 0;
  String pendingAck;
  FallAlert pendingFall = {};
  bool hasFall = false;
  for (;;) {
    const uint32_t now = millis();
    WifiEventMessage event;
    while (xQueueReceive(wifiEvents, &event, 0) == pdTRUE) {
      connecting = false; cancelling = false;
      if (event.gotIp) {
        Serial.printf("[WIFI] Connected IP=%s RSSI=%d\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
        pollImmediately = true;
      } else {
        Serial.printf("[WIFI] Disconnected reason=%u; retry after 5 s\n", event.reason);
        reconnectAt = now + RETRY_INTERVAL_MS;
      }
    }
    if (WiFi.status() != WL_CONNECTED) {
      if (connecting && !cancelling && now - attemptStarted >= 30000) {
        Serial.println("[WIFI] attempt timed out; cancelling before retry");
        cancelling = true;
        if (!WiFi.disconnect(false, false))
          Serial.println("[WIFI] cancel failed; waiting for disconnect event");
      } else if (!connecting && due(now, reconnectAt)) {
        connecting = true; cancelling = false; attemptStarted = now;
        Serial.println("[WIFI] reconnecting...");
        const esp_err_t connectError = esp_wifi_connect();
        if (connectError != ESP_OK) {
          connecting = connectError == ESP_ERR_WIFI_CONN;
          reconnectAt = now + RETRY_INTERVAL_MS;
          Serial.printf("[WIFI] connect request: %s; retry deferred\n", esp_err_to_name(connectError));
        }
      }
      vTaskDelay(pdMS_TO_TICKS(100));
      continue;
    }
    if (cryPending.load() && due(now, cryRetryAt)) {
      JsonDocument cryDoc;
      cryDoc["message"] = "Cry detected";
      cryDoc["confidence"] = cryConfidence.load();
      String cryBody;
      serializeJson(cryDoc, cryBody);
      if (postJson("/api/cry-detected", cryBody)) {
        Serial.println("[NET] cry alert sent");
        cryPending.store(false); cryFails = 0;
      } else {
        cryRetryAt = millis() + RETRY_INTERVAL_MS;
        if (++cryFails >= 3) { Serial.println("[NET] cry alert failed 3x, dropping"); cryPending.store(false); cryFails = 0; }
      }
    }
    if (!hasFall) hasFall = xQueueReceive(fallAlerts, &pendingFall, 0) == pdTRUE;
    if (hasFall && due(millis(), fallRetryAt)) {
      JsonDocument doc;
      doc["message"] = "Fall detected by hardware!";
      doc["accelDeviation"] = pendingFall.accelDeviation;
      doc["gyroMagnitude"] = pendingFall.gyroMagnitude;
      doc["freefallDetected"] = pendingFall.freefallDetected;
      String body; serializeJson(doc, body);
      if (postJson("/api/fall-detected", body)) { hasFall = false; fallFails = 0; }
      else {
        fallRetryAt = millis() + RETRY_INTERVAL_MS;
        if (++fallFails >= 3) { Serial.println("[FALL] alert failed 3x, dropping"); hasFall = false; fallFails = 0; }
      }
    }
    if (pendingAck.length()) {
      if (due(millis(), ackRetryAt)) {
        if (ackCommand(pendingAck)) { pendingAck = ""; pollImmediately = true; }
        else ackRetryAt = millis() + RETRY_INTERVAL_MS;
      }
    } else if (pollImmediately || millis() - lastPoll >= POLL_INTERVAL_MS) {
      pollImmediately = false;
      lastPoll = millis();
      Command command;
      if (do_hardware_sync(command)) {
        bool completed = alreadyCompleted(command.id);
        if (completed) Serial.println("[SYNC] duplicate completed command; retrying ack only");
        else if (command.action != "play_voice") {
          Serial.printf("[SYNC] unknown action '%s'; acking per existing contract\n", command.action.c_str());
          completed = true;
        } else if (!command.audioUrl.length()) {
          Serial.println("[SYNC] missing audio_url; not acking");
        } else {
          completed = play_remote_wav(command.audioUrl);
          if (!completed) Serial.println("[NET] playback failed; skipping ack");
        }
        if (completed) {
          rememberCompleted(command.id);
          pendingAck = command.id;
          ackRetryAt = 0;
        }
      }
    }
    vTaskDelay(pdMS_TO_TICKS(100));
  }
}

void setup() {
  Serial.begin(115200);
  delay(1500);
  const esp_reset_reason_t reason = esp_reset_reason();
  Serial.printf("UP Saathi ESP32: %s\n[BOOT] reset_reason=%d (%s)\n", FW_VERSION,
                static_cast<int>(reason), resetReasonName(reason));
  configureTaskWatchdog();
  classifierMutex = xSemaphoreCreateMutex();
  wifiEvents = xQueueCreate(16, sizeof(WifiEventMessage));
  fallAlerts = xQueueCreate(4, sizeof(FallAlert));
  if (!classifierMutex || !wifiEvents || !fallAlerts) fatal("queue/mutex allocation failed");
  if (!init_speaker()) fatal("speaker I2S initialization failed");
  play_beep();
  run_classifier_init();
  if (!microphone_inference_start()) fatal("mic buffer/I2S/capture task initialization failed");
  Serial.println("Recording...");
  WiFi.onEvent(onWifiEvent);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  if (netTaskHandle || xTaskCreatePinnedToCore(net_task, "net", NET_STACK_BYTES,
      nullptr, NET_TASK_PRIORITY, &netTaskHandle, 0) != pdPASS) fatal("network task creation failed");
  Serial.printf("[NET] Polling %s/api/hardware-sync\n", BASE_URL);
  logMemory("after setup");
}

void loop() {
  check_live_tuning();
  uint8_t index;
  if (xQueueReceive(readyBuffers, &index, pdMS_TO_TICKS(20)) != pdTRUE) { delay(1); return; }
  if (capturePaused()) {
    classifierResetPending.store(true);
    xQueueSend(freeBuffers, &index, 0);
    return;
  }
  if (xSemaphoreTake(classifierMutex, pdMS_TO_TICKS(20)) != pdTRUE) {
    classifierResetPending.store(true);
    xQueueSend(freeBuffers, &index, 0);
    return;
  }
  if (capturePaused()) {
    classifierResetPending.store(true);
    xSemaphoreGive(classifierMutex);
    xQueueSend(freeBuffers, &index, 0);
    return;
  }
  static uint32_t seenDrops = 0;
  static int warmupSlices = EI_CLASSIFIER_SLICES_PER_MODEL_WINDOW, printSlices = 0;
  const uint32_t drops = captureDrops.load();
  if (classifierResetPending.exchange(false) || drops != seenDrops) {
    run_classifier_init();
    cryStreak = 0;                 // a gap in audio breaks the streak
    cryStreakPeak = 0.0f;
    warmupSlices = EI_CLASSIFIER_SLICES_PER_MODEL_WINDOW;
    printSlices = 0;
    seenDrops = drops;
  }
  activeInferenceBuffer = micBuffers[index];
  signal_t signal;
  signal.total_length = EI_CLASSIFIER_SLICE_SIZE;
  signal.get_data = microphone_audio_signal_get_data;
  ei_impulse_result_t result = {};
  const EI_IMPULSE_ERROR error = run_classifier_continuous(&signal, &result, false);
  activeInferenceBuffer = nullptr;
  xSemaphoreGive(classifierMutex);
  xQueueSend(freeBuffers, &index, 0);
  if (error != EI_IMPULSE_OK) {
    Serial.printf("ERR: Failed to run classifier (%d)\n", static_cast<int>(error));
    classifierResetPending.store(true);
    return;
  }
  if (warmupSlices > 0) {
    if (--warmupSlices > 0) return;
    printSlices = EI_CLASSIFIER_SLICES_PER_MODEL_WINDOW - 1;
  }
  if (++printSlices < EI_CLASSIFIER_SLICES_PER_MODEL_WINDOW) return;
  printSlices = 0;
  Serial.printf("Predictions (DSP %u ms, NN %u ms):\n",
                static_cast<unsigned>(result.timing.dsp), static_cast<unsigned>(result.timing.classification));
  static bool everAlerted = false;
  static uint32_t lastAlert = 0;
  float cryScore = 0.0f;
  for (size_t i = 0; i < EI_CLASSIFIER_LABEL_COUNT; ++i) {
    const auto &prediction = result.classification[i];
    Serial.printf("  %s: %.5f\n", prediction.label, prediction.value);
    if (!strcmp(prediction.label, CRY_LABEL)) cryScore = prediction.value;
  }
  // Reports once crying is heard in CRY_CONSECUTIVE_WINDOWS windows in a row (1 = first window)
  if (cryScore >= CRY_THRESHOLD && !capturePaused()) {
    ++cryStreak;
    cryStreakPeak = fmaxf(cryStreakPeak, cryScore);
    Serial.printf("  cry streak %d/%d (%.2f)\n", cryStreak, CRY_CONSECUTIVE_WINDOWS, cryScore);
  } else {
    cryStreak = 0;
    cryStreakPeak = 0.0f;
  }
  if (cryStreak >= CRY_CONSECUTIVE_WINDOWS && !cryPending.load() &&
      (!everAlerted || millis() - lastAlert >= CRY_COOLDOWN_MS)) {
    everAlerted = true;
    lastAlert = millis();
    cryConfidence.store(cryStreakPeak);
    cryPending.store(true);
    Serial.printf(">>> CRY DETECTED (%.2f) - alert queued <<<\n", cryStreakPeak);
    cryStreak = 0;
    cryStreakPeak = 0.0f;
  }
#if EI_CLASSIFIER_HAS_ANOMALY == 1
  Serial.printf("  anomaly: %.3f\n", result.anomaly);
#endif
}
