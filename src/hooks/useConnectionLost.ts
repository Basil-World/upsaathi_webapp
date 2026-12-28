"use client";

import { useEffect, useState } from "react";
import { useConvexConnectionState } from "convex/react";

const GRACE_MS = 5_000; // ignore short drops, e.g. while switching from Wi-Fi to mobile data

/** True when this phone has lost the server, so nothing on screen can be trusted as current. */
export function useConnectionLost() {
  const connected = useConvexConnectionState().isWebSocketConnected;
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (connected) return;
    const id = setTimeout(() => setLost(true), GRACE_MS);
    return () => {
      clearTimeout(id);
      setLost(false);
    };
  }, [connected]);
  return lost;
}
