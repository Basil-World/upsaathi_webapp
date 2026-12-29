// Runs in the background on the phone, also while the app is closed, and shows the
// notifications sent by convex/pushNode.ts.

const APP_ALERTS = ["cry_detection", "fall_detection"];
// Safari takes the permission away from apps that receive a message without showing it
const MUST_ALWAYS_SHOW = /safari/i.test(navigator.userAgent) && !/chrome|android/i.test(navigator.userAgent);

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(show(data));
});

async function show({ title = "Upsaathi", body = "", url = "/", tag, timestamp = Date.now(), language }) {
  if (APP_ALERTS.includes(tag) && !MUST_ALWAYS_SHOW) {
    // The open app already shows and speaks the alert, so don't alert twice
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (windows.some((w) => w.visibilityState === "visible" && w.focused)) return;
  }
  const time = new Date(timestamp).toLocaleTimeString(language === "ml" ? "ml-IN" : [], { hour: "numeric", minute: "2-digit" });
  await self.registration.showNotification(title, {
    body: tag === "test" ? body : `${time}. ${body}`,
    icon: "/icons/icon-192.png",
    tag, // a newer alert of the same kind replaces the old one...
    renotify: Boolean(tag), // ...and still makes a sound
    requireInteraction: APP_ALERTS.includes(tag), // stays until someone reacts, where supported
    vibrate: [300, 100, 300, 100, 300],
    timestamp,
    lang: language,
    data: { url },
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.data?.url ?? "/"));
});

async function open(path) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const w of windows) {
    try {
      await w.focus();
      await w.navigate(path);
      return;
    } catch {
      // that window can't be reused: try the next one, or open a new one
    }
  }
  await self.clients.openWindow(path);
}
