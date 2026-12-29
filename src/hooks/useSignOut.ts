"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../convex/_generated/api";
import { forgetNotifications } from "@/hooks/usePhoneNotifications";
import { currentSubscription, pushSupport } from "@/utils/pushSubscription";

type Ending = { deleteAccount?: boolean; deleteEverything?: boolean };

/** Signs out, so this phone gets no more alerts. Can delete the account, or everything, first. */
export function useSignOut() {
  const { signOut } = useAuthActions();
  const unsubscribe = useMutation(api.push.unsubscribe);
  const leave = useMutation(api.account.leave);
  const deleteAll = useMutation(api.account.deleteEverything);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  const run = async ({ deleteAccount, deleteEverything }: Ending = {}) => {
    setState("busy");
    try {
      if (pushSupport() === "ok") {
        const subscription = await currentSubscription();
        if (subscription) {
          await unsubscribe({ endpoint: subscription.endpoint });
          await subscription.unsubscribe();
        }
      }
      forgetNotifications();
      if (deleteEverything) await deleteAll({});
      else if (deleteAccount) await leave({});
      await signOut();
      setState("idle");
    } catch (e) {
      console.error(e);
      setState("failed");
    }
  };
  return { run, busy: state === "busy", failed: state === "failed" };
}
