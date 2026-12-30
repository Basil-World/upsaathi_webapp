import type { NextConfig } from "next";

// The phone app carries the screens as plain files, without a server (scripts/build-app.mjs)
const app: NextConfig = { output: "export", images: { unoptimized: true } };

const website: NextConfig = {
  // page.web.tsx files are pages only the website has, because they need a server
  pageExtensions: ["web.tsx", "tsx", "ts", "jsx", "js"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Other sites can't show the app in a hidden frame and trick someone into tapping it
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Teaching a sign uses the camera and speech practice the microphone; nothing uses the location
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default process.env.NEXT_PUBLIC_APP === "1" ? app : website;
