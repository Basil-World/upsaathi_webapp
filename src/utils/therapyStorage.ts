// Speech Therapy Data Store, Prebuilt Decks, and Analytics Persistence

export interface TherapyWord {
  id: string;
  text: string;
  category: "Everyday" | "Feelings" | "Articulation" | "Twisters" | "Custom";
  difficulty: "Easy" | "Medium" | "Challenging";
  phoneticHint?: string;
  targetRepetitions: number;
  isCustom?: boolean;
  createdAt?: number;
}

export interface PracticeSession {
  id: string;
  timestamp: number;
  wordId: string;
  wordText: string;
  repetitionCount: number;
  averageScore: number;
  stars: number;
  xpEarned: number;
}

export interface TherapyBadge {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlockedAt?: number;
}

export interface TherapyUserStats {
  totalXP: number;
  streakDays: number;
  lastPracticeDate: string;
  totalRepetitions: number;
  averageAccuracy: number;
  sessions: PracticeSession[];
  badges: TherapyBadge[];
}

export const PREBUILT_WORDS: TherapyWord[] = [
  // Everyday Essentials
  {
    id: "pre-1",
    text: "Water",
    category: "Everyday",
    difficulty: "Easy",
    phoneticHint: "WAH - ter",
    targetRepetitions: 3,
  },
  {
    id: "pre-2",
    text: "Hello",
    category: "Everyday",
    difficulty: "Easy",
    phoneticHint: "heh - LOH",
    targetRepetitions: 3,
  },
  {
    id: "pre-3",
    text: "Thank you",
    category: "Everyday",
    difficulty: "Easy",
    phoneticHint: "THANK - yoo",
    targetRepetitions: 3,
  },
  {
    id: "pre-4",
    text: "Family",
    category: "Everyday",
    difficulty: "Medium",
    phoneticHint: "FAM - uh - lee",
    targetRepetitions: 3,
  },
  {
    id: "pre-5",
    text: "Apple",
    category: "Everyday",
    difficulty: "Easy",
    phoneticHint: "AP - uhl",
    targetRepetitions: 3,
  },

  // Feelings & Expressions
  {
    id: "pre-6",
    text: "I am happy",
    category: "Feelings",
    difficulty: "Medium",
    phoneticHint: "eye am HAP - ee",
    targetRepetitions: 3,
  },
  {
    id: "pre-7",
    text: "Please help me",
    category: "Feelings",
    difficulty: "Medium",
    phoneticHint: "pleez help mee",
    targetRepetitions: 3,
  },
  {
    id: "pre-8",
    text: "Good morning",
    category: "Feelings",
    difficulty: "Easy",
    phoneticHint: "good MOR - ning",
    targetRepetitions: 3,
  },

  // Articulation & Phonetic Blends
  {
    id: "pre-9",
    text: "Bright Star",
    category: "Articulation",
    difficulty: "Medium",
    phoneticHint: "bryt stahr",
    targetRepetitions: 5,
  },
  {
    id: "pre-10",
    text: "Blue Sky",
    category: "Articulation",
    difficulty: "Easy",
    phoneticHint: "bloo sky",
    targetRepetitions: 3,
  },
  {
    id: "pre-11",
    text: "Fresh River",
    category: "Articulation",
    difficulty: "Medium",
    phoneticHint: "fresh RIV - er",
    targetRepetitions: 5,
  },

  // Speech Twisters & Advanced Articulation
  {
    id: "pre-12",
    text: "Red lorry yellow lorry",
    category: "Twisters",
    difficulty: "Challenging",
    phoneticHint: "red LOR-ee YEL-oh LOR-ee",
    targetRepetitions: 5,
  },
  {
    id: "pre-13",
    text: "She sells seashells",
    category: "Twisters",
    difficulty: "Challenging",
    phoneticHint: "shee selz SEE - shelz",
    targetRepetitions: 5,
  },
  {
    id: "pre-14",
    text: "Big blue bubble",
    category: "Twisters",
    difficulty: "Medium",
    phoneticHint: "big bloo BUB - uhl",
    targetRepetitions: 3,
  },
];

const INITIAL_BADGES: TherapyBadge[] = [
  { id: "b-first", name: "Voice Awakens", description: "Completed your first speech practice round", icon: "🌱" },
  { id: "b-streak3", name: "Rhythm Keeper", description: "Maintained a 3-day practice streak", icon: "🔥" },
  { id: "b-10rep", name: "Tenacity Master", description: "Completed 10 speech repetitions", icon: "⭐" },
  { id: "b-star3", name: "Crystal Clarity", description: "Scored a perfect 3-star rating on a word", icon: "👑" },
  { id: "b-custom", name: "Personal Pathway", description: "Created your first custom therapy word", icon: "🎯" },
];

const CUSTOM_WORDS_KEY = "upsaathi_custom_words";
const USER_STATS_KEY = "upsaathi_therapy_stats";

export function getCustomWords(): TherapyWord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CUSTOM_WORDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomWord(item: Omit<TherapyWord, "id" | "isCustom" | "createdAt">): TherapyWord {
  const customWords = getCustomWords();
  const newWord: TherapyWord = {
    ...item,
    id: "custom-" + Date.now(),
    isCustom: true,
    createdAt: Date.now(),
  };
  customWords.unshift(newWord);
  if (typeof window !== "undefined") {
    localStorage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(customWords));
  }
  return newWord;
}

export function deleteCustomWord(id: string): void {
  const customWords = getCustomWords().filter((w) => w.id !== id);
  if (typeof window !== "undefined") {
    localStorage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(customWords));
  }
}

export function getAllTherapyWords(): TherapyWord[] {
  const custom = getCustomWords();
  return [...custom, ...PREBUILT_WORDS];
}

export function getTherapyStats(): TherapyUserStats {
  if (typeof window === "undefined") {
    return {
      totalXP: 140,
      streakDays: 3,
      lastPracticeDate: new Date().toISOString().split("T")[0],
      totalRepetitions: 12,
      averageAccuracy: 88,
      sessions: [
        {
          id: "demo-1",
          timestamp: Date.now() - 86400000 * 2,
          wordId: "pre-1",
          wordText: "Water",
          repetitionCount: 3,
          averageScore: 92,
          stars: 3,
          xpEarned: 50,
        },
        {
          id: "demo-2",
          timestamp: Date.now() - 86400000,
          wordId: "pre-2",
          wordText: "Hello",
          repetitionCount: 3,
          averageScore: 86,
          stars: 2,
          xpEarned: 35,
        },
        {
          id: "demo-3",
          timestamp: Date.now() - 3600000 * 4,
          wordId: "pre-10",
          wordText: "Blue Sky",
          repetitionCount: 3,
          averageScore: 94,
          stars: 3,
          xpEarned: 55,
        },
      ],
      badges: INITIAL_BADGES.map((b, idx) => (idx < 2 ? { ...b, unlockedAt: Date.now() - 86400000 } : b)),
    };
  }

  try {
    const raw = localStorage.getItem(USER_STATS_KEY);
    if (!raw) {
      // Default initial stats with realistic baseline data
      const defaultStats: TherapyUserStats = {
        totalXP: 140,
        streakDays: 3,
        lastPracticeDate: new Date().toISOString().split("T")[0],
        totalRepetitions: 12,
        averageAccuracy: 88,
        sessions: [
          {
            id: "demo-1",
            timestamp: Date.now() - 86400000 * 2,
            wordId: "pre-1",
            wordText: "Water",
            repetitionCount: 3,
            averageScore: 92,
            stars: 3,
            xpEarned: 50,
          },
          {
            id: "demo-2",
            timestamp: Date.now() - 86400000,
            wordId: "pre-2",
            wordText: "Hello",
            repetitionCount: 3,
            averageScore: 86,
            stars: 2,
            xpEarned: 35,
          },
          {
            id: "demo-3",
            timestamp: Date.now() - 3600000 * 4,
            wordId: "pre-10",
            wordText: "Blue Sky",
            repetitionCount: 3,
            averageScore: 94,
            stars: 3,
            xpEarned: 55,
          },
        ],
        badges: INITIAL_BADGES.map((b, idx) => (idx < 2 ? { ...b, unlockedAt: Date.now() - 86400000 } : b)),
      };
      localStorage.setItem(USER_STATS_KEY, JSON.stringify(defaultStats));
      return defaultStats;
    }
    return JSON.parse(raw);
  } catch {
    return {
      totalXP: 0,
      streakDays: 1,
      lastPracticeDate: new Date().toISOString().split("T")[0],
      totalRepetitions: 0,
      averageAccuracy: 0,
      sessions: [],
      badges: INITIAL_BADGES,
    };
  }
}

export function recordCompletedWordSession(sessionData: {
  wordId: string;
  wordText: string;
  repetitionCount: number;
  averageScore: number;
  stars: number;
  xpEarned: number;
}): { updatedStats: TherapyUserStats; newUnlockedBadge: TherapyBadge | null } {
  const current = getTherapyStats();
  const todayStr = new Date().toISOString().split("T")[0];

  let streak = current.streakDays;
  if (current.lastPracticeDate !== todayStr) {
    // Check if yesterday or gap
    const lastDate = new Date(current.lastPracticeDate);
    const diffDays = Math.round((new Date(todayStr).getTime() - lastDate.getTime()) / (1000 * 3600 * 24));
    if (diffDays === 1) {
      streak += 1;
    } else if (diffDays > 1) {
      streak = 1;
    }
  }

  const newSession: PracticeSession = {
    ...sessionData,
    id: "sess-" + Date.now(),
    timestamp: Date.now(),
  };

  const newSessions = [newSession, ...current.sessions];
  const newTotalRepetitions = current.totalRepetitions + sessionData.repetitionCount;
  const newTotalXP = current.totalXP + sessionData.xpEarned;

  // Calculate new average accuracy
  const totalScoreSum = newSessions.reduce((acc, s) => acc + s.averageScore, 0);
  const newAvgAccuracy = Math.round(totalScoreSum / newSessions.length);

  // Check badges unlock
  let newlyUnlocked: TherapyBadge | null = null;
  const updatedBadges = current.badges.map((b) => {
    if (!b.unlockedAt) {
      let shouldUnlock = false;
      if (b.id === "b-first") shouldUnlock = true;
      if (b.id === "b-streak3" && streak >= 3) shouldUnlock = true;
      if (b.id === "b-10rep" && newTotalRepetitions >= 10) shouldUnlock = true;
      if (b.id === "b-star3" && sessionData.stars === 3) shouldUnlock = true;
      if (b.id === "b-custom" && sessionData.wordId.startsWith("custom-")) shouldUnlock = true;

      if (shouldUnlock) {
        newlyUnlocked = { ...b, unlockedAt: Date.now() };
        return newlyUnlocked;
      }
    }
    return b;
  });

  const updatedStats: TherapyUserStats = {
    totalXP: newTotalXP,
    streakDays: streak,
    lastPracticeDate: todayStr,
    totalRepetitions: newTotalRepetitions,
    averageAccuracy: newAvgAccuracy,
    sessions: newSessions,
    badges: updatedBadges,
  };

  if (typeof window !== "undefined") {
    localStorage.setItem(USER_STATS_KEY, JSON.stringify(updatedStats));
  }

  return { updatedStats, newUnlockedBadge: newlyUnlocked };
}
