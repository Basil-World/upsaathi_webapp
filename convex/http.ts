import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

const http = httpRouter();

http.route({
  path: "/api/cry-detected",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    // Log the raw incoming request so we can see if it reached Convex
    const rawBody = await request.clone().text();
    console.log("🔥 INCOMING HARDWARE REQUEST 🔥:", rawBody);
    
    let message = "Cry detected via Edge Impulse!";
    try {
      const body = await request.json();
      if (body.message) {
        message = body.message;
      }
    } catch (e) {
      // Ignored if they don't send valid JSON
    }

    await ctx.runMutation(api.alerts.addAlert, {
      type: "cry_detection",
      message: message,
    });

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
      },
    });
  }),
});

http.route({
  path: "/api/fall-detected",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.clone().text();
    console.log("💥 INCOMING FALL DETECTION REQUEST 💥:", rawBody);
    
    let payload: any = {
      type: "fall_detection",
      message: "Fall detected by hardware!",
    };
    try {
      const body = await request.json();
      if (body.message) {
        payload.message = body.message;
      }
      if (typeof body.accelDeviation === "number") payload.accelDeviation = body.accelDeviation;
      if (typeof body.gyroMagnitude === "number") payload.gyroMagnitude = body.gyroMagnitude;
      if (typeof body.freefallDetected === "boolean") payload.freefallDetected = body.freefallDetected;
    } catch (e) {}

    await ctx.runMutation(api.alerts.addAlert, payload);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
      },
    });
  }),
});

http.route({
  path: "/api/hardware-sync",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    // Get pending commands
    const pendingCommands = await ctx.runQuery(api.hardware.getPendingCommands, {});
    
    if (pendingCommands.length > 0) {
      const command = pendingCommands[0];
      
      // Mark as sent
      await ctx.runMutation(api.hardware.markCommandSent, { id: command._id });
      
      return new Response(JSON.stringify({ 
        hasCommand: true, 
        action: command.action,
        payload: command.payload,
        audio_url: command.audio_url 
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ hasCommand: false }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;
