import mqtt from 'mqtt';

// Shared with the /status dashboard so it checks the same broker the app uses
export const getMqttConfig = () => ({
  // Using 80 as requested by the hardware team
  url: process.env.NEXT_PUBLIC_MQTT_URL || "ws://10.242.1.157:80",
  username: process.env.NEXT_PUBLIC_MQTT_USERNAME,
  password: process.env.NEXT_PUBLIC_MQTT_PASSWORD,
});

// Uses env variables if provided, otherwise falls back to the requested local IP
export const publishReminderToTeddy = (reminder: {
  id: string | number;
  text: string;
  time: string;
  repeat: boolean;
}) => {
  const { url, username, password } = getMqttConfig();

  // Generate a random client ID for this web session
  const clientId = `web_app_${Math.random().toString(16).slice(3)}`;

  console.log(`Attempting to connect to MQTT broker at ${url}...`);

  const connectionOptions: mqtt.IClientOptions = {
    clientId,
    protocolVersion: 5,
    rejectUnauthorized: false
  };

  if (username && password) {
    connectionOptions.username = username;
    connectionOptions.password = password;
  }

  const client = mqtt.connect(url, connectionOptions);

  client.on('connect', () => {
    console.log("Successfully connected to HiveMQ!");

    // Construct the payload as requested
    const payload = JSON.stringify({
      id: reminder.id,
      text: reminder.text,
      time: reminder.time,
      repeat: reminder.repeat
    });

    const topic = 'upsaathi/teddy/reminders';

    client.publish(topic, payload, { qos: 1 }, (error) => {
      if (error) {
        console.error("Failed to publish MQTT message:", error);
      } else {
        console.log(`Reminder published successfully to ${topic}:`, payload);
      }
      
      // Close the connection immediately after publishing to save resources
      client.end();
    });
  });

  client.on('error', (err) => {
    console.error("MQTT Connection Error:", err);
    client.end();
  });
};
