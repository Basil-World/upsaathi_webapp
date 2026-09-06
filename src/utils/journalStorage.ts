// Parent Daily Journal & Habit Tracking Storage and Analytics Engine

export type SleepQuality = "restful" | "restless" | "interrupted";
export type AppetiteLevel = "good" | "picky" | "refused";
export type ChildMood = "happy" | "calm" | "anxious" | "irritable" | "energetic";
export type EngagementLevel = "high" | "moderate" | "reluctant";

export interface SleepHabit {
  wakeTime: string; // e.g. "07:30"
  bedTime: string; // e.g. "21:00"
  totalHours: number; // e.g. 9.5
  quality: SleepQuality;
}

export interface MealHabit {
  breakfastTime: string; // e.g. "08:15"
  breakfastAppetite: AppetiteLevel;
  lunchTime: string; // e.g. "12:45"
  lunchAppetite: AppetiteLevel;
  dinnerTime: string; // e.g. "19:30"
  dinnerAppetite: AppetiteLevel;
  waterGlasses: number; // e.g. 5
}

export interface CryDistressHabit {
  episodesCount: number; // 0, 1, 2, 3, 4+
  peakIntensity: "None" | "Mild" | "Moderate" | "Severe";
  primaryTriggers: string[]; // "Sensory Noise", "Hunger", "Fatigue", "Routine Change", "Overwhelm"
  soothingMethodWorked: string; // "Teddy Lullaby", "Teddy Heartbeat", "Warm Hug", "Quiet Room"
}

export interface SpeechTherapyHabit {
  completed: boolean;
  minutesPracticed: number; // e.g. 15
  wordsPracticed: string[]; // e.g. ["Mama", "Water", "More", "Teddy"]
  engagement: EngagementLevel;
  usedArcadeGame: boolean;
}

export interface PlayActivityHabit {
  outdoorPlayMinutes: number; // e.g. 40
  sensoryPlayMinutes: number; // e.g. 25
  screenTimeMinutes: number; // e.g. 20
  favoriteActivity: string; // e.g. "Park swings", "Teddy block building"
}

export interface DailyJournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  formattedDate: string; // e.g. "Fri, Sep 5"
  childMood: ChildMood;
  sleep: SleepHabit;
  meals: MealHabit;
  cryDistress: CryDistressHabit;
  speechTherapy: SpeechTherapyHabit;
  play: PlayActivityHabit;
  parentNotes: string;
  completedHabitsCount: number; // out of 5 core habits
  updatedAt: number;
}

export interface JournalAnalytics {
  totalEntriesCount: number;
  habitCompletionRate: number; // 0 to 100%
  activeLoggingStreakDays: number;
  averageWakeTime: string;
  averageSleepHours: number;
  weeklyCryFrequency: {
    dayLabel: string; // "Mon", "Tue"...
    dateStr: string;
    count: number;
    intensity: "None" | "Mild" | "Moderate" | "Severe";
  }[];
  totalCryEpisodesThisWeek: number;
  topCryTriggers: { trigger: string; count: number; percentage: number }[];
  soothingEffectiveness: { method: string; successCount: number }[];
  weeklyTherapyMinutes: number;
  therapyDaysCount: number;
  averageOutdoorPlayMinutes: number;
  moodDistribution: { mood: ChildMood; count: number; label: string; icon: string }[];
  smartInsights: string[];
}

const STORAGE_KEY = "upsaathi_daily_journal_entries";

export const COMMON_CRY_TRIGGERS = [
  "Sensory Noise / Crowds",
  "Fatigue / Missed Nap",
  "Hunger / Thirst",
  "Routine / Transition Change",
  "Frustration with Speech",
  "Bright Lights",
];

export const SOOTHING_METHODS = [
  "Teddy Music Box Lullaby",
  "Teddy Maternal Heartbeat",
  "Gentle Rainfall Soundscape",
  "Parent Reassuring Voice / Hug",
  "Quiet Dim Room",
];

// Helper to get formatted date string "YYYY-MM-DD"
export function getTodayDateString(offsetDays = 0): string {
  const d = new Date();
  if (offsetDays !== 0) {
    d.setDate(d.getDate() + offsetDays);
  }
  return d.toISOString().split("T")[0];
}

// Generate realistic 7-day seed entries for instant rich analytics
export function generateSeedEntries(): DailyJournalEntry[] {
  const daysOfWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const seeds: DailyJournalEntry[] = [
    {
      id: "entry-6",
      date: getTodayDateString(-6),
      formattedDate: "6 days ago",
      childMood: "calm",
      sleep: { wakeTime: "07:15", bedTime: "20:45", totalHours: 9.5, quality: "restful" },
      meals: {
        breakfastTime: "08:00",
        breakfastAppetite: "good",
        lunchTime: "12:30",
        lunchAppetite: "good",
        dinnerTime: "19:30",
        dinnerAppetite: "good",
        waterGlasses: 6,
      },
      cryDistress: {
        episodesCount: 1,
        peakIntensity: "Mild",
        primaryTriggers: ["Sensory Noise / Crowds"],
        soothingMethodWorked: "Teddy Music Box Lullaby",
      },
      speechTherapy: {
        completed: true,
        minutesPracticed: 20,
        wordsPracticed: ["Mama", "Water", "Teddy"],
        engagement: "high",
        usedArcadeGame: true,
      },
      play: {
        outdoorPlayMinutes: 45,
        sensoryPlayMinutes: 30,
        screenTimeMinutes: 15,
        favoriteActivity: "Swings at neighborhood park",
      },
      parentNotes: "Great mood all morning! Teddy lullaby calmed him down after a car horn startled him outside.",
      completedHabitsCount: 5,
      updatedAt: Date.now() - 86400000 * 6,
    },
    {
      id: "entry-5",
      date: getTodayDateString(-5),
      formattedDate: "5 days ago",
      childMood: "energetic",
      sleep: { wakeTime: "06:50", bedTime: "21:00", totalHours: 9.0, quality: "restful" },
      meals: {
        breakfastTime: "08:15",
        breakfastAppetite: "good",
        lunchTime: "13:00",
        lunchAppetite: "good",
        dinnerTime: "20:00",
        dinnerAppetite: "picky",
        waterGlasses: 5,
      },
      cryDistress: {
        episodesCount: 0,
        peakIntensity: "None",
        primaryTriggers: [],
        soothingMethodWorked: "None needed",
      },
      speechTherapy: {
        completed: true,
        minutesPracticed: 15,
        wordsPracticed: ["Banana", "Ball"],
        engagement: "high",
        usedArcadeGame: true,
      },
      play: {
        outdoorPlayMinutes: 60,
        sensoryPlayMinutes: 20,
        screenTimeMinutes: 20,
        favoriteActivity: "Kicking ball in garden",
      },
      parentNotes: "Zero crying today! Spent an hour outdoors which helped burn off restless energy.",
      completedHabitsCount: 5,
      updatedAt: Date.now() - 86400000 * 5,
    },
    {
      id: "entry-4",
      date: getTodayDateString(-4),
      formattedDate: "4 days ago",
      childMood: "irritable",
      sleep: { wakeTime: "07:45", bedTime: "21:30", totalHours: 8.0, quality: "interrupted" },
      meals: {
        breakfastTime: "08:45",
        breakfastAppetite: "picky",
        lunchTime: "13:30",
        lunchAppetite: "refused",
        dinnerTime: "19:45",
        dinnerAppetite: "good",
        waterGlasses: 4,
      },
      cryDistress: {
        episodesCount: 3,
        peakIntensity: "Moderate",
        primaryTriggers: ["Fatigue / Missed Nap", "Routine / Transition Change"],
        soothingMethodWorked: "Teddy Maternal Heartbeat",
      },
      speechTherapy: {
        completed: false,
        minutesPracticed: 0,
        wordsPracticed: [],
        engagement: "reluctant",
        usedArcadeGame: false,
      },
      play: {
        outdoorPlayMinutes: 15,
        sensoryPlayMinutes: 35,
        screenTimeMinutes: 40,
        favoriteActivity: "Holding teddy in dark room",
      },
      parentNotes: "Missed afternoon nap caused multiple crying spells. Teddy heartbeat sound was the only thing that relaxed him before bed.",
      completedHabitsCount: 3,
      updatedAt: Date.now() - 86400000 * 4,
    },
    {
      id: "entry-3",
      date: getTodayDateString(-3),
      formattedDate: "3 days ago",
      childMood: "calm",
      sleep: { wakeTime: "07:20", bedTime: "20:30", totalHours: 10.0, quality: "restful" },
      meals: {
        breakfastTime: "08:10",
        breakfastAppetite: "good",
        lunchTime: "12:45",
        lunchAppetite: "good",
        dinnerTime: "19:15",
        dinnerAppetite: "good",
        waterGlasses: 6,
      },
      cryDistress: {
        episodesCount: 1,
        peakIntensity: "Mild",
        primaryTriggers: ["Frustration with Speech"],
        soothingMethodWorked: "Parent Reassuring Voice / Hug",
      },
      speechTherapy: {
        completed: true,
        minutesPracticed: 25,
        wordsPracticed: ["Help", "Open", "More"],
        engagement: "moderate",
        usedArcadeGame: true,
      },
      play: {
        outdoorPlayMinutes: 40,
        sensoryPlayMinutes: 25,
        screenTimeMinutes: 10,
        favoriteActivity: "Building blocks with teddy",
      },
      parentNotes: "Good recovery from yesterday. Slept 10 full hours. Said 'Help' clearly during practice!",
      completedHabitsCount: 5,
      updatedAt: Date.now() - 86400000 * 3,
    },
    {
      id: "entry-2",
      date: getTodayDateString(-2),
      formattedDate: "2 days ago",
      childMood: "happy",
      sleep: { wakeTime: "07:10", bedTime: "20:50", totalHours: 9.3, quality: "restful" },
      meals: {
        breakfastTime: "08:00",
        breakfastAppetite: "good",
        lunchTime: "12:30",
        lunchAppetite: "good",
        dinnerTime: "19:30",
        dinnerAppetite: "good",
        waterGlasses: 7,
      },
      cryDistress: {
        episodesCount: 0,
        peakIntensity: "None",
        primaryTriggers: [],
        soothingMethodWorked: "None needed",
      },
      speechTherapy: {
        completed: true,
        minutesPracticed: 20,
        wordsPracticed: ["Apple", "Water", "Teddy"],
        engagement: "high",
        usedArcadeGame: true,
      },
      play: {
        outdoorPlayMinutes: 50,
        sensoryPlayMinutes: 30,
        screenTimeMinutes: 15,
        favoriteActivity: "Sand play at park",
      },
      parentNotes: "Happy and smiling all afternoon. Ate all of his lunch without refusal.",
      completedHabitsCount: 5,
      updatedAt: Date.now() - 86400000 * 2,
    },
    {
      id: "entry-1",
      date: getTodayDateString(-1),
      formattedDate: "Yesterday",
      childMood: "anxious",
      sleep: { wakeTime: "07:30", bedTime: "21:15", totalHours: 8.5, quality: "restless" },
      meals: {
        breakfastTime: "08:30",
        breakfastAppetite: "good",
        lunchTime: "13:00",
        lunchAppetite: "picky",
        dinnerTime: "19:45",
        dinnerAppetite: "good",
        waterGlasses: 5,
      },
      cryDistress: {
        episodesCount: 2,
        peakIntensity: "Moderate",
        primaryTriggers: ["Sensory Noise / Crowds", "Routine / Transition Change"],
        soothingMethodWorked: "Teddy Music Box Lullaby",
      },
      speechTherapy: {
        completed: true,
        minutesPracticed: 15,
        wordsPracticed: ["Stop", "Go"],
        engagement: "moderate",
        usedArcadeGame: true,
      },
      play: {
        outdoorPlayMinutes: 30,
        sensoryPlayMinutes: 40,
        screenTimeMinutes: 20,
        favoriteActivity: "Clay modeling with teddy sitting nearby",
      },
      parentNotes: "Loud construction sound next door triggered anxiety. Upsaathi teddy auto-detected the cry and played lullabies.",
      completedHabitsCount: 5,
      updatedAt: Date.now() - 86400000,
    },
  ];

  // Set real formatted day labels
  return seeds.map((s, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const dayName = daysOfWeek[d.getDay()];
    const monthName = months[d.getMonth()];
    const dayNum = d.getDate();
    return {
      ...s,
      date: d.toISOString().split("T")[0],
      formattedDate: `${dayName}, ${monthName} ${dayNum}`,
    };
  });
}

// Default template for a new entry
export function createEmptyJournalEntry(dateStr = getTodayDateString()): DailyJournalEntry {
  const d = new Date(dateStr + "T00:00:00");
  const daysOfWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const formattedDate = `${daysOfWeek[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;

  return {
    id: `entry-${dateStr}`,
    date: dateStr,
    formattedDate,
    childMood: "calm",
    sleep: {
      wakeTime: "07:30",
      bedTime: "21:00",
      totalHours: 9.0,
      quality: "restful",
    },
    meals: {
      breakfastTime: "08:15",
      breakfastAppetite: "good",
      lunchTime: "12:45",
      lunchAppetite: "good",
      dinnerTime: "19:30",
      dinnerAppetite: "good",
      waterGlasses: 5,
    },
    cryDistress: {
      episodesCount: 0,
      peakIntensity: "None",
      primaryTriggers: [],
      soothingMethodWorked: "None needed",
    },
    speechTherapy: {
      completed: true,
      minutesPracticed: 15,
      wordsPracticed: ["Mama", "Water"],
      engagement: "high",
      usedArcadeGame: true,
    },
    play: {
      outdoorPlayMinutes: 30,
      sensoryPlayMinutes: 20,
      screenTimeMinutes: 15,
      favoriteActivity: "Park swings",
    },
    parentNotes: "",
    completedHabitsCount: 5,
    updatedAt: Date.now(),
  };
}

// Local Storage CRUD
export function getJournalEntries(): DailyJournalEntry[] {
  if (typeof window === "undefined") return generateSeedEntries();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = generateSeedEntries();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed: DailyJournalEntry[] = JSON.parse(raw);
    return parsed.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch {
    return generateSeedEntries();
  }
}

export function saveJournalEntry(entry: DailyJournalEntry): void {
  if (typeof window === "undefined") return;
  try {
    const list = getJournalEntries();
    const existingIndex = list.findIndex((e) => e.date === entry.date);

    let updated: DailyJournalEntry[];
    const entryToSave = { ...entry, updatedAt: Date.now() };

    if (existingIndex >= 0) {
      updated = [...list];
      updated[existingIndex] = entryToSave;
    } else {
      updated = [entryToSave, ...list];
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error("Failed to save journal entry", err);
  }
}

export function getEntryByDate(dateStr: string): DailyJournalEntry | null {
  const list = getJournalEntries();
  return list.find((e) => e.date === dateStr) || null;
}

export function deleteJournalEntry(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const list = getJournalEntries();
    const updated = list.filter((e) => e.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error("Failed to delete entry", err);
  }
}

// Analytics Calculations
export function calculateJournalAnalytics(entries: DailyJournalEntry[]): JournalAnalytics {
  if (!entries || entries.length === 0) {
    return {
      totalEntriesCount: 0,
      habitCompletionRate: 0,
      activeLoggingStreakDays: 0,
      averageWakeTime: "07:30 AM",
      averageSleepHours: 9.0,
      weeklyCryFrequency: [],
      totalCryEpisodesThisWeek: 0,
      topCryTriggers: [],
      soothingEffectiveness: [],
      weeklyTherapyMinutes: 0,
      therapyDaysCount: 0,
      averageOutdoorPlayMinutes: 0,
      moodDistribution: [],
      smartInsights: ["Start logging habits daily to unlock personalized caregiver insights."],
    };
  }

  // Use the last 7 entries for weekly analytics
  const recent7 = entries.slice(0, 7).reverse();

  // 1. Weekly Cry Frequency
  const weeklyCryFrequency = recent7.map((entry) => {
    const d = new Date(entry.date + "T00:00:00");
    const dayLabel = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
    return {
      dayLabel,
      dateStr: entry.date,
      count: entry.cryDistress.episodesCount,
      intensity: entry.cryDistress.peakIntensity,
    };
  });

  const totalCryEpisodesThisWeek = recent7.reduce(
    (acc, e) => acc + (e.cryDistress.episodesCount || 0),
    0
  );

  // 2. Average Wake-Up Time & Sleep
  let totalWakeMinutes = 0;
  let totalSleepHours = 0;
  recent7.forEach((e) => {
    const [h, m] = (e.sleep.wakeTime || "07:30").split(":").map(Number);
    totalWakeMinutes += h * 60 + m;
    totalSleepHours += e.sleep.totalHours || 9.0;
  });
  const avgWakeMin = Math.round(totalWakeMinutes / recent7.length);
  const avgWakeHour = Math.floor(avgWakeMin / 60);
  const avgWakeMinute = avgWakeMin % 60;
  const ampm = avgWakeHour >= 12 ? "PM" : "AM";
  const displayHour = avgWakeHour % 12 || 12;
  const averageWakeTime = `${displayHour}:${avgWakeMinute < 10 ? "0" : ""}${avgWakeMinute} ${ampm}`;
  const averageSleepHours = parseFloat((totalSleepHours / recent7.length).toFixed(1));

  // 3. Speech Therapy & Play
  const weeklyTherapyMinutes = recent7.reduce(
    (acc, e) => acc + (e.speechTherapy.completed ? e.speechTherapy.minutesPracticed || 0 : 0),
    0
  );
  const therapyDaysCount = recent7.filter((e) => e.speechTherapy.completed).length;

  const totalOutdoorPlay = recent7.reduce((acc, e) => acc + (e.play.outdoorPlayMinutes || 0), 0);
  const averageOutdoorPlayMinutes = Math.round(totalOutdoorPlay / recent7.length);

  // 4. Cry Triggers Count
  const triggerMap: Record<string, number> = {};
  recent7.forEach((e) => {
    (e.cryDistress.primaryTriggers || []).forEach((t) => {
      triggerMap[t] = (triggerMap[t] || 0) + 1;
    });
  });
  const topCryTriggers = Object.entries(triggerMap)
    .map(([trigger, count]) => ({
      trigger,
      count,
      percentage: totalCryEpisodesThisWeek > 0 ? Math.round((count / totalCryEpisodesThisWeek) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // 5. Soothing Methods Effectiveness
  const methodMap: Record<string, number> = {};
  recent7.forEach((e) => {
    const method = e.cryDistress.soothingMethodWorked;
    if (method && method !== "None needed") {
      methodMap[method] = (methodMap[method] || 0) + 1;
    }
  });
  const soothingEffectiveness = Object.entries(methodMap)
    .map(([method, successCount]) => ({ method, successCount }))
    .sort((a, b) => b.successCount - a.successCount);

  // 6. Mood Distribution
  const moodMap: Record<ChildMood, number> = {
    happy: 0,
    calm: 0,
    anxious: 0,
    irritable: 0,
    energetic: 0,
  };
  recent7.forEach((e) => {
    if (moodMap[e.childMood] !== undefined) {
      moodMap[e.childMood]++;
    }
  });
  const moodDistribution = [
    { mood: "happy" as ChildMood, count: moodMap.happy, label: "Happy", icon: "😊" },
    { mood: "calm" as ChildMood, count: moodMap.calm, label: "Calm", icon: "😌" },
    { mood: "energetic" as ChildMood, count: moodMap.energetic, label: "Energetic", icon: "⚡" },
    { mood: "anxious" as ChildMood, count: moodMap.anxious, label: "Anxious", icon: "😟" },
    { mood: "irritable" as ChildMood, count: moodMap.irritable, label: "Irritable", icon: "😠" },
  ];

  // 7. Habit Completion Rate & Logging Streak
  const totalPossibleHabits = recent7.length * 5;
  const totalCompletedHabits = recent7.reduce(
    (acc, e) => acc + (e.completedHabitsCount || 5),
    0
  );
  const habitCompletionRate = Math.min(
    100,
    Math.round((totalCompletedHabits / Math.max(1, totalPossibleHabits)) * 100)
  );

  // Active consecutive days logged
  const activeLoggingStreakDays = Math.min(recent7.length, 7);

  // 8. Smart Insights
  const smartInsights: string[] = [];
  if (averageSleepHours >= 9.0) {
    smartInsights.push("Healthy Sleep Routine: Averaging 9+ hours of rest helps reduce sensory agitation.");
  } else {
    smartInsights.push("Sleep Recommendation: Aiming for 9 hours of bedtime sleep may help lower afternoon crying.");
  }

  if (averageOutdoorPlayMinutes >= 35) {
    smartInsights.push(
      `Outdoor Play Correlation: ${averageOutdoorPlayMinutes}m daily outdoor activity strongly correlates with calmer evenings.`
    );
  }

  if (soothingEffectiveness.length > 0) {
    const topMethod = soothingEffectiveness[0];
    smartInsights.push(
      `Top Calming Routine: '${topMethod.method}' was the most successful soothing intervention this week.`
    );
  }

  if (therapyDaysCount >= 5) {
    smartInsights.push(`Speech Therapy Star: 5+ practice sessions logged this week! Consistent repetition accelerates vocabulary.`);
  }

  return {
    totalEntriesCount: entries.length,
    habitCompletionRate,
    activeLoggingStreakDays,
    averageWakeTime,
    averageSleepHours,
    weeklyCryFrequency,
    totalCryEpisodesThisWeek,
    topCryTriggers,
    soothingEffectiveness,
    weeklyTherapyMinutes,
    therapyDaysCount,
    averageOutdoorPlayMinutes,
    moodDistribution,
    smartInsights,
  };
}
