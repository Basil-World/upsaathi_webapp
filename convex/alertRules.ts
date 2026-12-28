// How long repeats of a detection count as the same event. Shared by the backend
// (recordDetection) and the app's banner, so both agree on what "again" means.
//
// Crying comes and goes, so it gets 5 minutes. The motion sensor fires several times
// within about 20 seconds of one fall; a minute covers that without hiding a second fall.
const REPEAT_WINDOW_MS: Record<string, number> = {
  cry_detection: 5 * 60 * 1000,
  fall_detection: 60 * 1000,
};

export const repeatWindowMs = (type: string) => REPEAT_WINDOW_MS[type] ?? 0;
