import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  journals: defineTable({
    title: v.string(),
    content: v.string(),
    mood: v.string(), // e.g., 'Positive', 'Anxious'
    tags: v.optional(v.array(v.string())),
    timestamp: v.number(),
  }),
  reminders: defineTable({
    title: v.string(),
    description: v.optional(v.string()),
    time: v.string(), // e.g., '14:00' (display only)
    date: v.string(), // e.g., '13 Feb, Mon' (display only)
    isActive: v.boolean(),
    type: v.string(), // e.g., 'Important', 'General', 'Daily Task'
    icon: v.string(), // e.g., '🛒'
    // Absolute fire time in ms, computed in the caregiver's browser timezone.
    // Convex's scheduler fires the reminder at this time, no browser needed.
    fireAt: v.optional(v.number()),
    repeatDaily: v.optional(v.boolean()),
    scheduledJobId: v.optional(v.id("_scheduled_functions")),
    lastFiredAt: v.optional(v.number()),
    missedAt: v.optional(v.number()), // the last time, when the teddy could not say it
  }).index("by_isActive", ["isActive"]),
  alerts: defineTable({
    type: v.string(), // e.g., 'cry_detection'
    message: v.string(), // e.g., 'Baby is crying!'
    timestamp: v.number(),
    resolved: v.boolean(), // whether the alert has been acknowledged
    accelDeviation: v.optional(v.number()),
    gyroMagnitude: v.optional(v.number()),
    freefallDetected: v.optional(v.boolean()),
    // Repeated detections of one cry or fall update one alert (see alertRules.ts)
    // instead of creating a new one each time.
    count: v.optional(v.number()), // detections in this episode
    lastDetectedAt: v.optional(v.number()),
    confidence: v.optional(v.number()), // highest model score seen, 0..1
    resolvedAt: v.optional(v.number()),
    test: v.optional(v.boolean()), // simulated by the /status dashboard
    // What a caregiver found when they checked: a key of OUTCOMES in alertRules.ts
    outcome: v.optional(v.string()),
    outcomeAt: v.optional(v.number()), // when that was answered or last changed
    note: v.optional(v.string()),
    medicine: v.optional(v.string()), // set on a medicine reminder: what to give
  })
    .index("by_resolved", ["resolved"])
    .index("by_type", ["type"])
    .index("by_type_and_resolved", ["type", "resolved"]),
  hardware_commands: defineTable({
    action: v.string(), // 'play_voice'
    payload: v.string(), // text that is spoken, e.g. 'It is 13:30, time for food'
    audio_url: v.optional(v.string()), // Convex storage URL of the generated WAV
    audioStorageId: v.optional(v.id("_storage")),
    // 'generating' (TTS running) -> 'pending' (WAV stored, waiting for the teddy)
    // -> 'sent' (teddy fetched it) ; or 'failed' (see error) / 'expired' (never fetched)
    // / 'cancelled' (story paused or closed)
    status: v.string(),
    error: v.optional(v.string()),
    timestamp: v.number(),
    reminderId: v.optional(v.id("reminders")),
    test: v.optional(v.boolean()), // true for status-dashboard speaker tests
    sentAt: v.optional(v.number()), // when the teddy fetched it via /api/hardware-sync
    ackedAt: v.optional(v.number()), // when the ESP32 confirmed playback
    // Written by an older app build that was deployed here; kept so those rows still validate
    deviceId: v.optional(v.string()),
    messageId: v.optional(v.string()),
    filesDeletedAt: v.optional(v.number()), // set by cleanup.ts once the stored files are gone
  })
    .index("by_status", ["status"])
    .index("by_filesDeletedAt", ["filesDeletedAt"]),
  // ESP32-CAM sign reading: one row per photo sequence.
  // triggering -> waiting_photos -> collecting -> recognizing -> done | failed
  sign_captures: defineTable({
    deviceId: v.string(), // camera's x-device-id, e.g. 'teddy-001'
    source: v.string(), // 'app' (Read sign button) or 'camera' (photos arrived without an app request)
    status: v.string(),
    requestedFrames: v.number(),
    intervalMs: v.number(),
    frames: v.array(
      v.object({
        storageId: v.id("_storage"),
        index: v.number(),
        size: v.number(),
        receivedAt: v.number(),
      }),
    ),
    createdAt: v.number(),
    triggeredAt: v.optional(v.number()),
    pickedUpAt: v.optional(v.number()), // camera fetched the trigger via GET /api/camera-trigger
    triggerError: v.optional(v.string()), // MQTT publish failed (the poll can still deliver it)
    firstFrameAt: v.optional(v.number()),
    finishedAt: v.optional(v.number()),
    sign: v.optional(v.string()), // recognised sign, e.g. 'Hello'
    mlName: v.optional(v.string()),
    confidence: v.optional(v.number()),
    votes: v.optional(v.number()),
    framesWithHand: v.optional(v.number()),
    reason: v.optional(v.string()), // why nothing was recognised
    perFrame: v.optional(
      v.array(v.object({ handFound: v.boolean(), sign: v.optional(v.string()), confidence: v.number() })),
    ),
    error: v.optional(v.string()),
    speechCommandId: v.optional(v.id("hardware_commands")),
    spoken: v.optional(v.string()), // what the teddy was asked to say
    teachSignId: v.optional(v.id("sign_classes")), // set: these photos teach this sign instead
    taughtSamples: v.optional(v.number()),
    // Phone-first recognition: a phone with the app open claims the photos, finds the
    // hand points with MediaPipe and sends them back; otherwise the Python service reads them.
    phoneClaimedAt: v.optional(v.number()),
    phoneClaimedBy: v.optional(v.string()), // random id of the phone's browser tab
    phoneError: v.optional(v.string()), // why the phone gave up (the service then takes over)
    engine: v.optional(v.string()), // 'phone' or 'service': what read the photos
    filesDeletedAt: v.optional(v.number()), // set by cleanup.ts once the stored files are gone
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_deviceId_and_createdAt", ["deviceId", "createdAt"])
    .index("by_filesDeletedAt", ["filesDeletedAt"]),
  // Signs the teddy can recognise. Each has examples (sign_samples) taught from the
  // teddy camera or a phone; recognition compares photos with all examples.
  sign_classes: defineTable({
    name: v.string(), // shown in the app, e.g. 'Water'
    key: v.string(), // lower-cased name, unique
    speak: v.string(), // what the teddy says, e.g. 'I want water'
    sampleCount: v.number(),
    createdAt: v.number(),
  }).index("by_key", ["key"]),
  sign_samples: defineTable({
    signId: v.id("sign_classes"),
    landmarks: v.array(v.object({ x: v.number(), y: v.number() })), // 21 MediaPipe hand points, 0..1
    aspect: v.number(), // width / height of the photo the points come from
    source: v.string(), // 'teddy' | 'phone' | 'starter'
    captureId: v.optional(v.id("sign_captures")),
    createdAt: v.number(),
  }).index("by_signId", ["signId"]),
  // Speech clips for the on-device sign reader (GET /api/device-bundle): one WAV per
  // phrase and voice, generated once with Google TTS and reused on every download.
  device_audio: defineTable({
    text: v.string(),
    voice: v.string(), // language + voice name the clip was made with
    storageId: v.id("_storage"),
    createdAt: v.number(),
  }).index("by_text_and_voice", ["text", "voice"]),
  device_heartbeats: defineTable({
    deviceId: v.string(), // e.g., 'teddy-esp32'
    lastSeen: v.number(),
    source: v.string(), // 'hardware-sync' (poll) or 'heartbeat' (explicit ping)
    rssi: v.optional(v.number()),
    firmware: v.optional(v.string()),
    uptimeMs: v.optional(v.number()),
    offlineNotifiedAt: v.optional(v.number()), // phones were told it is offline (health.checkTeddy)
  }).index("by_deviceId", ["deviceId"]),
  // One row for each hour the teddy was connected (reports.ts)
  teddy_online_hours: defineTable({
    deviceId: v.string(),
    hour: v.number(), // start of the hour, ms
  }).index("by_deviceId_and_hour", ["deviceId", "hour"]),
  // One row: the child the app is about. There is no login yet, so anyone with the app's
  // link can read it: keep it to a name and an age.
  child_profile: defineTable({ name: v.string(), age: v.optional(v.number()) }),
  // Results of the games (play.ts). `item` is a move, "sound:word", or a story id.
  play_records: defineTable({
    game: v.union(v.literal("move"), v.literal("speech"), v.literal("story")),
    item: v.string(),
    result: v.union(v.literal("done"), v.literal("tried"), v.literal("skipped")), // the parent decides
    level: v.optional(v.number()),
    amount: v.optional(v.number()), // steps, pushes or seconds
    easier: v.optional(v.boolean()), // done the easier way
  }),
  // Latest GPS position per teddy (POST /api/location); no history is kept
  device_locations: defineTable({
    deviceId: v.string(), // e.g., 'teddy-esp32'
    lastSeen: v.number(), // last report, with or without a satellite fix
    hasFix: v.boolean(), // did the last report have a position
    satellites: v.optional(v.number()),
    fixAt: v.optional(v.number()), // when `position` was reported
    position: v.optional(
      v.object({
        lat: v.number(),
        lng: v.number(),
        accuracyM: v.optional(v.number()),
        speedKmh: v.optional(v.number()),
      }),
    ),
  })
    .index("by_deviceId", ["deviceId"])
    .index("by_lastSeen", ["lastSeen"]),
  // Phones that get a notification for cries and falls (push.ts)
  push_subscriptions: defineTable({
    endpoint: v.string(), // the phone's address at its browser's push service
    p256dh: v.string(), // the phone's keys: messages are encrypted for that phone only
    auth: v.string(),
    createdAt: v.number(),
  }).index("by_endpoint", ["endpoint"]),
  // One row: the keys this backend signs notifications with. Never returned to the app.
  // Deleting it turns notifications off on every phone until each reopens the app.
  push_keys: defineTable({ publicKey: v.string(), privateKey: v.string() }),
  users: defineTable({
    name: v.string(),
    email: v.string(),
    role: v.string(),
    location: v.string(),
  }),
  routines: defineTable({
    title: v.string(),
    streak: v.string(),
    time: v.string(),
    icon: v.string(),
    iconBg: v.string(),
    iconColor: v.string(),
    completed: v.boolean(),
  }),
});
