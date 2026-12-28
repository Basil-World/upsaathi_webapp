// This phone's notification subscription, kept by the browser.

export type PushSupport = "ok" | "needs-install" | "unsupported" | "blocked";

export function pushSupport(): PushSupport {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (supported) return Notification.permission === "denied" ? "blocked" : "ok";
  // iPhone and iPad only offer notifications to apps opened from the Home Screen.
  // Newer iPads call themselves a Mac, but no Mac has a touch screen.
  const isApple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const installed = window.matchMedia("(display-mode: standalone)").matches;
  return isApple && !installed ? "needs-install" : "unsupported";
}

async function registration() {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  return await navigator.serviceWorker.ready;
}

export async function currentSubscription() {
  const existing = await navigator.serviceWorker.getRegistration("/");
  return (await existing?.pushManager.getSubscription()) ?? null;
}

const toBytes = (base64Url: string) =>
  Uint8Array.from(atob(base64Url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) =>
  a !== null && a !== undefined && a.byteLength === b.length && new Uint8Array(a).every((byte, i) => byte === b[i]);

/** The subscription for this backend's key, replacing one made for another key. */
export async function subscribeWith(publicKey: string) {
  const key = toBytes(publicKey);
  const { pushManager } = await registration();
  const existing = await pushManager.getSubscription();
  if (existing) {
    if (sameKey(existing.options.applicationServerKey, key)) return existing;
    await existing.unsubscribe();
  }
  return await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

export function subscriptionDetails(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error("This browser gave an incomplete subscription");
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
}
