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

// What a caregiver can answer to "What happened?". `counts: false` keeps an alert out of the
// report, because nothing happened to the child.
type Outcome = { label: string; icon: string; counts: boolean };
const FALSE_ALARM = (label: string): Outcome => ({ label, icon: "🔕", counts: false });
export const OUTCOMES: Record<string, Record<string, Outcome>> = {
  fall_detection: {
    child_fell: { label: "My child fell", icon: "🧒", counts: true },
    teddy_dropped: { label: "Only the teddy fell", icon: "🧸", counts: false },
    false_alarm: FALSE_ALARM("Nothing happened"),
  },
  cry_detection: {
    hungry: { label: "Hungry or thirsty", icon: "🍽️", counts: true },
    tired: { label: "Tired", icon: "😴", counts: true },
    unwell: { label: "Pain or unwell", icon: "🤒", counts: true },
    upset: { label: "Upset or scared", icon: "🫂", counts: true },
    other: { label: "Something else", icon: "💬", counts: true },
    false_alarm: FALSE_ALARM("Was not crying"),
  },
  // Only medicine reminders are answered. A record of what was tapped, never advice.
  reminder: {
    given: { label: "Given", icon: "✅", counts: true },
    not_given: { label: "Not given", icon: "✖️", counts: true },
  },
};

const MEDICINE = /\b(medicines?|medication|tablets?|pills?|syrup|capsules?|drops|dose|inhaler|insulin|antibiotics?)\b|മരുന്ന/i;

/** Reminders for medicine ask whether it was given. */
export const isMedicine = ({ icon, title }: { icon: string; title: string }) => icon === "💊" || MEDICINE.test(title);

export const outcomeOf = (type: string, outcome?: string): Outcome | undefined =>
  outcome === undefined ? undefined : OUTCOMES[type]?.[outcome];
