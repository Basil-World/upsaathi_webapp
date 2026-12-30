import Link from "next/link";
import type { ComponentProps } from "react";
import { IS_APP } from "@/utils/platform";

/** The privacy page has its own layout, so it loads afresh. Inside the phone app that needs the file's full name. */
export default function PrivacyLink(props: Omit<ComponentProps<"a">, "href">) {
  return IS_APP ? <a {...props} href="/privacy.html" /> : <Link {...props} href="/privacy" />;
}
