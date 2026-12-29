import { useSyncExternalStore } from "react";

/** An on/off setting remembered on this phone. Off until turned on. */
export function phoneSetting(key: string) {
  const listeners = new Set<() => void>();
  let value: boolean | null = null;
  const get = () => {
    if (value === null) {
      try {
        value = localStorage.getItem(key) === "1";
      } catch {
        value = false;
      }
    }
    return value;
  };
  const set = (on: boolean) => {
    value = on;
    try {
      localStorage.setItem(key, on ? "1" : "0");
    } catch {
      // storage blocked: lasts until the page is reloaded
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  const useValue = () => useSyncExternalStore(subscribe, get, () => false);
  return { get, set, useValue };
}
