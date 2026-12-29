"use client";

import { useEffect, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { currentLanguage, t } from "@/i18n";
import { useDemo } from "@/demo/demoMode";
import { currentSubscription, pushSupport, subscribeWith, subscriptionDetails, type PushSupport } from "@/utils/pushSubscription";

// Remembers that the caregiver turned notifications on, so they can be repaired if the
// browser or the backend drops the subscription, without asking again.
const WANTED_KEY = "upsaathi_notifications_on";
const isWanted = () => {
  try {
    return localStorage.getItem(WANTED_KEY) === "1";
  } catch {
    return false;
  }
};
const setWanted = (on: boolean) => {
  try {
    if (on) localStorage.setItem(WANTED_KEY, "1");
    else localStorage.removeItem(WANTED_KEY);
  } catch {
    // storage blocked: notifications still work, they just can't repair themselves
  }
};

/** When signing out: the next person on this phone decides for themselves. */
export const forgetNotifications = () => setWanted(false);

export type NotificationStatus = "checking" | "on" | "off" | Exclude<PushSupport, "ok">;

export function usePhoneNotifications() {
  const demo = useDemo(); // stays "checking": the demo must not touch this phone's real notifications
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getPublicKey = useAction(api.pushNode.publicKey);
  const subscribe = useMutation(api.push.subscribe);
  const unsubscribe = useMutation(api.push.unsubscribe);
  const sendTest = useMutation(api.push.sendTest);
  // "On" only when the backend has this phone too, otherwise nothing would arrive
  const registered = useQuery(api.push.isSubscribed, endpoint ? { endpoint } : "skip");

  const connect = async () => {
    const details = subscriptionDetails(await subscribeWith(await getPublicKey({})));
    // Only when it isn't English, so this also works with a backend that doesn't know languages yet
    await subscribe(currentLanguage() === "en" ? details : { ...details, language: currentLanguage() });
    return details.endpoint;
  };

  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    void (async () => {
      const found = pushSupport();
      let current: string | null = null;
      if (found === "ok") {
        try {
          current = isWanted() && Notification.permission === "granted" ? await connect() : ((await currentSubscription())?.endpoint ?? null);
        } catch (e) {
          console.error(e); // shown as off, so the caregiver can turn it on again
        }
      }
      if (cancelled) return;
      setEndpoint(current);
      setSupport(found);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page: check and repair
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      console.error(e);
      setError(t("That didn't work. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () =>
    run(async () => {
      // First, while the tap still counts: iPhones refuse to ask later
      const permission = await Notification.requestPermission();
      if (permission === "denied") return setSupport("blocked");
      if (permission !== "granted") return;
      setEndpoint(await connect());
      setWanted(true);
    });

  const turnOff = () =>
    run(async () => {
      setWanted(false);
      const subscription = await currentSubscription();
      if (subscription) {
        await unsubscribe({ endpoint: subscription.endpoint });
        await subscription.unsubscribe();
      }
      setEndpoint(null);
    });

  const test = () => run(async () => void (endpoint && (await sendTest({ endpoint }))));

  const status: NotificationStatus =
    support === null || (endpoint !== null && registered === undefined) ? "checking" : support !== "ok" ? support : endpoint && registered ? "on" : "off";
  return { status, busy, error, turnOn, turnOff, test };
}
