import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("delete old photos and speech files", { hours: 1 }, internal.cleanup.deleteOldFiles, {});

crons.interval("clear old reminder notifications", { hours: 1 }, internal.cleanup.clearOldReminderAlerts, {});
crons.interval("notice an offline teddy", { minutes: 5 }, internal.health.checkTeddy, {});
crons.interval("remove the old starter sign Gun", { hours: 24 }, internal.signs.removeStarterGun, {});
crons.interval("make the common speech in advance", { hours: 24 }, internal.speech.prepare, {});

export default crons;
