// Optional browser MQTT broker (not used: the teddy talks to Convex over HTTPS).
export const getMqttConfig = () => ({
  url: process.env.NEXT_PUBLIC_MQTT_URL || "",
  username: process.env.NEXT_PUBLIC_MQTT_USERNAME,
  password: process.env.NEXT_PUBLIC_MQTT_PASSWORD,
});
