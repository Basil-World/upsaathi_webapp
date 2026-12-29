import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { vLanguage } from "./language";

export default defineSchema({
  journals: defineTable({
    title: v.string(),
    content: v.string(),
    mood: v.string(), // e.g., 'Positive', 'Anxious'
    tags: v.optional(v.array(v.string())),
    timestamp: v.number(),
  }),
  reminders: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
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
    // The speech, made when the reminder was saved so it is ready in time (speech.ts)
    clip: v.optional(v.object({ text: v.string(), voice: v.string(), storageId: v.id("_storage") })),
  })
    .index("by_teddy", ["teddy"])
    .index("by_teddy_and_isActive", ["teddy", "isActive"]),
  alerts: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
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
    outcomeBy: v.optional(v.id("users")), // who answered
    note: v.optional(v.string()),
    medicine: v.optional(v.string()), // set on a medicine reminder: what to give
    said: v.optional(v.object({ time: v.string(), title: v.string() })), // a reminder's parts, so each phone shows it in its own language
  })
    .index("by_teddy", ["teddy"])
    .index("by_teddy_and_resolved", ["teddy", "resolved"])
    .index("by_teddy_and_type", ["teddy", "type"])
    .index("by_teddy_and_type_and_resolved", ["teddy", "type", "resolved"])
    .index("by_type_and_resolved", ["type", "resolved"]),
  hardware_commands: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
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
    keep: v.optional(v.boolean()), // save the speech for next time (clips.ts)
    sentAt: v.optional(v.number()), // when the teddy fetched it via /api/hardware-sync
    ackedAt: v.optional(v.number()), // when the ESP32 confirmed playback
    // Written by an older app build that was deployed here; kept so those rows still validate
    deviceId: v.optional(v.string()),
    messageId: v.optional(v.string()),
    filesDeletedAt: v.optional(v.number()), // set by cleanup.ts once the stored files are gone
  })
    .index("by_teddy", ["teddy"])
    .index("by_teddy_and_status", ["teddy", "status"])
    .index("by_filesDeletedAt", ["filesDeletedAt"]),
  // ESP32-CAM sign reading: one row per photo sequence.
  // triggering -> waiting_photos -> collecting -> recognizing -> done | failed
  sign_captures: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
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
    .index("by_teddy_and_createdAt", ["teddy", "createdAt"])
    .index("by_teddy_and_deviceId_and_createdAt", ["teddy", "deviceId", "createdAt"])
    .index("by_filesDeletedAt", ["filesDeletedAt"]),
  // Signs the teddy can recognise. Each has examples (sign_samples) taught from the
  // teddy camera or a phone; recognition compares photos with all examples.
  sign_classes: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
    name: v.string(), // shown in the app, e.g. 'Water'
    key: v.string(), // lower-cased name, unique
    speak: v.string(), // what the teddy says, e.g. 'I want water'
    sampleCount: v.number(),
    createdAt: v.number(),
  }).index("by_teddy_and_key", ["teddy", "key"]),
  sign_samples: defineTable({
    signId: v.id("sign_classes"),
    landmarks: v.array(v.object({ x: v.number(), y: v.number() })), // 21 MediaPipe hand points, 0..1
    aspect: v.number(), // width / height of the photo the points come from
    source: v.string(), // 'teddy' | 'phone' | 'starter'
    captureId: v.optional(v.id("sign_captures")),
    createdAt: v.number(),
  }).index("by_signId", ["signId"]),
  // Speech every family shares (speech.ts): one WAV per phrase and voice, made once with
  // Google TTS and then reused by the teddies and the on-device sign reader.
  device_audio: defineTable({
    text: v.string(),
    voice: v.string(), // language + voice name the clip was made with
    storageId: v.id("_storage"),
    createdAt: v.number(),
  }).index("by_text_and_voice", ["text", "voice"]),
  // The same for what one family wrote, e.g. for its own signs. Deleted with the family's data.
  family_audio: defineTable({
    teddy: v.optional(v.id("teddies")),
    text: v.string(),
    voice: v.string(),
    storageId: v.id("_storage"),
  }).index("by_teddy_and_text_and_voice", ["teddy", "text", "voice"]),
  device_heartbeats: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
    deviceId: v.string(), // e.g., 'teddy-esp32'
    lastSeen: v.number(),
    source: v.string(), // 'hardware-sync' (poll) or 'heartbeat' (explicit ping)
    rssi: v.optional(v.number()),
    firmware: v.optional(v.string()),
    uptimeMs: v.optional(v.number()),
    offlineNotifiedAt: v.optional(v.number()), // phones were told it is offline (health.checkTeddy)
  })
    .index("by_teddy_and_deviceId", ["teddy", "deviceId"])
    .index("by_deviceId_and_offlineNotifiedAt_and_lastSeen", ["deviceId", "offlineNotifiedAt", "lastSeen"]),
  // One row for each hour the teddy was connected (reports.ts)
  teddy_online_hours: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
    deviceId: v.string(),
    hour: v.number(), // start of the hour, ms
  }).index("by_teddy_and_deviceId_and_hour", ["teddy", "deviceId", "hour"]),
  // One row per teddy: the child it is for. Only a name and an age are kept.
  child_profile: defineTable({
    teddy: v.optional(v.id("teddies")),
    name: v.string(),
    age: v.optional(v.number()),
  }).index("by_teddy", ["teddy"]),
  // One row per teddy whose family changed something (teddyLanguage.ts)
  teddy_settings: defineTable({ teddy: v.optional(v.id("teddies")), language: vLanguage }).index("by_teddy", ["teddy"]),
  // Results of the games (play.ts). `item` is a move, "sound:word", or a story id.
  play_records: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
    game: v.union(v.literal("move"), v.literal("speech"), v.literal("story")),
    item: v.string(),
    result: v.union(v.literal("done"), v.literal("tried"), v.literal("skipped")), // the parent decides
    level: v.optional(v.number()),
    amount: v.optional(v.number()), // steps, pushes or seconds
    easier: v.optional(v.boolean()), // done the easier way
  }).index("by_teddy", ["teddy"]),
  // Latest GPS position per teddy (POST /api/location); no history is kept
  device_locations: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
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
    .index("by_teddy_and_deviceId", ["teddy", "deviceId"])
    .index("by_teddy_and_lastSeen", ["teddy", "lastSeen"]),
  // Phones that get a notification for cries and falls (push.ts)
  push_subscriptions: defineTable({
    teddy: v.optional(v.id("teddies")), // see access.ts
    endpoint: v.string(), // the phone's address at its browser's push service
    p256dh: v.string(), // the phone's keys: messages are encrypted for that phone only
    auth: v.string(),
    createdAt: v.number(),
    user: v.optional(v.id("users")), // whose phone it is
    language: v.optional(vLanguage), // of the notifications; English when missing
  })
    .index("by_endpoint", ["endpoint"])
    .index("by_teddy", ["teddy"])
    .index("by_user", ["user"]),
  // One row: the keys this backend signs notifications with. Never returned to the app.
  // Deleting it turns notifications off on every phone until each reopens the app.
  push_keys: defineTable({ publicKey: v.string(), privateKey: v.string() }),
  // People who signed in with Google (users.ts)
  users: defineTable({
    name: v.string(),
    email: v.string(),
    wrongCodes: v.optional(v.object({ count: v.number(), since: v.number() })), // see account.join
    // From an early version that never used them; kept so old rows still validate
    role: v.optional(v.string()),
    location: v.optional(v.string()),
  }),
  // Every teddy that was made (teddies.ts). Codes and keys are stored as fingerprints only.
  teddies: defineTable({
    label: v.string(), // for the team, e.g. 'Teddy 2'
    first: v.optional(v.boolean()), // the one whose rows carry no `teddy` (access.ts)
    codeHash: v.string(), // the code on its sticker
    keyHash: v.string(), // the key its firmware sends
    freed: v.optional(v.boolean()), // its family deleted everything: nothing is stored until someone takes it
    wiping: v.optional(v.boolean()), // that deletion is still running
  })
    .index("by_label", ["label"])
    .index("by_first", ["first"])
    .index("by_codeHash", ["codeHash"])
    .index("by_keyHash", ["keyHash"]),
  // Who belongs to which teddy (account.ts)
  members: defineTable({
    user: v.id("users"),
    teddy: v.id("teddies"),
    role: v.union(v.literal("first"), v.literal("member")),
    agreedAt: v.number(), // when they agreed to the privacy page, and to which version of it
    agreedTo: v.string(),
  })
    .index("by_user", ["user"])
    .index("by_teddy", ["teddy"]),
  invites: defineTable({ teddy: v.id("teddies"), codeHash: v.string(), expiresAt: v.number() })
    .index("by_teddy", ["teddy"])
    .index("by_codeHash", ["codeHash"]),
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
