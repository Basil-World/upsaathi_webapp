import { Baloo_2 } from "next/font/google";
import { Contained, EmptyState } from "@/components/ui";

const baloo = Baloo_2({ subsets: ["latin"], weight: ["500", "600", "700", "800"] });

export default function PlayLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="en" className={baloo.className}>
      <Contained fallback={<div style={{ padding: "60px 20px" }}><EmptyState>Play isn&apos;t available right now. Try again in a few minutes.</EmptyState></div>}>{children}</Contained>
    </div>
  );
}
