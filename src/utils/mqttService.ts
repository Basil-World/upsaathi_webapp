// Reminders are published to the teddy by Convex (convex/speakerNode.ts), not the browser.
// Shared with the /status dashboard so it checks the same broker the app uses
export const getMqttConfig = () => ({
  // Using 80 as requested by the hardware team
  url: process.env.NEXT_PUBLIC_MQTT_URL || "ws://10.242.1.157:80",
  username: process.env.NEXT_PUBLIC_MQTT_USERNAME,
  password: process.env.NEXT_PUBLIC_MQTT_PASSWORD,
});
