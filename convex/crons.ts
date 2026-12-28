import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("delete old photos and speech files", { hours: 1 }, internal.cleanup.deleteOldFiles, {});

export default crons;
