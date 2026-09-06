// Bobo Game State — Adventure map, rewards, daily quests, coins/XP/level tracking

export interface BoboReward {
  id: string;
  name: string;
  type: "hat" | "glasses" | "outfit" | "backpack" | "badge";
  emoji: string;
  requiredLevel: number;
  equipped: boolean;
  unlocked: boolean;
}

export interface DailyQuest {
  id: string;
  label: string;
  target: number;
  current: number;
  icon: string;
}

export interface AdventureLevel {
  id: number;
  name: string;
  emoji: string;
  words: string[];
  unlocked: boolean;
  completed: boolean;
  requiredXP: number;
}

export interface BoboGameState {
  coins: number;
  xp: number;
  level: number;
  stars: number;
  currentAdventureLevel: number;
  wordsCompletedToday: number;
  gamesCompletedToday: number;
  xpEarnedToday: number;
  lastQuestDate: string;
  totalWordsPracticed: number;
  totalSuccessful: number;
  totalPracticeSeconds: number;
  practiceStartTime: number | null;
  wordAccuracyMap: Record<string, number>; // wordText -> best accuracy
  equippedRewards: string[]; // reward ids
  unlockedRewards: string[]; // reward ids
}

const BOBO_STATE_KEY = "upsaathi_bobo_state";

export const ADVENTURE_LEVELS: AdventureLevel[] = [
  {
    id: 1,
    name: "Bobo's Home",
    emoji: "🏠",
    words: ["Hello", "Water", "Apple", "Yes", "No"],
    unlocked: true,
    completed: false,
    requiredXP: 0,
  },
  {
    id: 2,
    name: "Word Garden",
    emoji: "🌻",
    words: ["Thank you", "Family", "Good morning", "Blue Sky", "Happy"],
    unlocked: false,
    completed: false,
    requiredXP: 100,
  },
  {
    id: 3,
    name: "Word Forest",
    emoji: "🌲",
    words: ["I am happy", "Please help me", "Bright Star", "Fresh River", "Butterfly"],
    unlocked: false,
    completed: false,
    requiredXP: 300,
  },
  {
    id: 4,
    name: "Talking Mountain",
    emoji: "⛰️",
    words: ["Big blue bubble", "Red lorry yellow lorry", "She sells seashells", "Sunshine", "Rainbow"],
    unlocked: false,
    completed: false,
    requiredXP: 600,
  },
  {
    id: 5,
    name: "Bobo's Castle",
    emoji: "🏰",
    words: ["Unique New York", "Toy boat", "Irish wristwatch", "Peter Piper", "Supercalifragilistic"],
    unlocked: false,
    completed: false,
    requiredXP: 1000,
  },
];

export const ALL_REWARDS: BoboReward[] = [
  { id: "r-hat-explorer", name: "Explorer Hat", type: "hat", emoji: "🎩", requiredLevel: 3, equipped: false, unlocked: false },
  { id: "r-hat-crown", name: "Golden Crown", type: "hat", emoji: "👑", requiredLevel: 8, equipped: false, unlocked: false },
  { id: "r-hat-party", name: "Party Hat", type: "hat", emoji: "🥳", requiredLevel: 5, equipped: false, unlocked: false },
  { id: "r-glasses-star", name: "Star Glasses", type: "glasses", emoji: "⭐", requiredLevel: 4, equipped: false, unlocked: false },
  { id: "r-glasses-cool", name: "Cool Shades", type: "glasses", emoji: "😎", requiredLevel: 6, equipped: false, unlocked: false },
  { id: "r-outfit-cape", name: "Super Cape", type: "outfit", emoji: "🦸", requiredLevel: 10, equipped: false, unlocked: false },
  { id: "r-backpack-star", name: "Star Backpack", type: "backpack", emoji: "🎒", requiredLevel: 7, equipped: false, unlocked: false },
  { id: "r-badge-first", name: "First Word Badge", type: "badge", emoji: "🏅", requiredLevel: 1, equipped: false, unlocked: false },
  { id: "r-badge-streak", name: "Streak Master", type: "badge", emoji: "🔥", requiredLevel: 2, equipped: false, unlocked: false },
];

// Word-to-emoji mapping for target word illustrations
export const WORD_EMOJI_MAP: Record<string, string> = {
  "hello": "👋",
  "water": "💧",
  "apple": "🍎",
  "yes": "✅",
  "no": "❌",
  "thank you": "🙏",
  "family": "👨‍👩‍👧‍👦",
  "good morning": "🌅",
  "blue sky": "🌤️",
  "happy": "😊",
  "i am happy": "😄",
  "please help me": "🆘",
  "bright star": "⭐",
  "fresh river": "🏞️",
  "butterfly": "🦋",
  "big blue bubble": "🫧",
  "red lorry yellow lorry": "🚛",
  "she sells seashells": "🐚",
  "sunshine": "☀️",
  "rainbow": "🌈",
  "unique new york": "🗽",
  "toy boat": "🚤",
  "irish wristwatch": "⌚",
  "peter piper": "🌶️",
  "supercalifragilistic": "✨",
};

export function getBoboLevel(xp: number): number {
  // Every 50 XP = 1 level
  return Math.max(1, Math.floor(xp / 50) + 1);
}

export function getXPForNextLevel(level: number): number {
  return level * 50;
}

export function getDefaultBoboState(): BoboGameState {
  return {
    coins: 0,
    xp: 0,
    level: 1,
    stars: 0,
    currentAdventureLevel: 1,
    wordsCompletedToday: 0,
    gamesCompletedToday: 0,
    xpEarnedToday: 0,
    lastQuestDate: new Date().toISOString().split("T")[0],
    totalWordsPracticed: 0,
    totalSuccessful: 0,
    totalPracticeSeconds: 0,
    practiceStartTime: null,
    wordAccuracyMap: {},
    equippedRewards: [],
    unlockedRewards: ["r-badge-first"],
  };
}

export function getBoboState(): BoboGameState {
  if (typeof window === "undefined") return getDefaultBoboState();
  try {
    const raw = localStorage.getItem(BOBO_STATE_KEY);
    if (!raw) {
      const def = getDefaultBoboState();
      localStorage.setItem(BOBO_STATE_KEY, JSON.stringify(def));
      return def;
    }
    const state = JSON.parse(raw);
    // Reset daily quests if new day
    const today = new Date().toISOString().split("T")[0];
    if (state.lastQuestDate !== today) {
      state.wordsCompletedToday = 0;
      state.gamesCompletedToday = 0;
      state.xpEarnedToday = 0;
      state.lastQuestDate = today;
      localStorage.setItem(BOBO_STATE_KEY, JSON.stringify(state));
    }
    return state;
  } catch {
    return getDefaultBoboState();
  }
}

export function saveBoboState(state: BoboGameState): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(BOBO_STATE_KEY, JSON.stringify(state));
}

export function addXPAndCoins(
  state: BoboGameState,
  xp: number,
  coins: number,
  wordText?: string,
  accuracy?: number
): { newState: BoboGameState; leveledUp: boolean; newReward: BoboReward | null } {
  const newState = { ...state };
  newState.xp += xp;
  newState.coins += coins;
  newState.xpEarnedToday += xp;
  newState.wordsCompletedToday += 1;
  newState.totalWordsPracticed += 1;
  newState.totalSuccessful += 1;

  if (wordText && accuracy !== undefined) {
    const key = wordText.toLowerCase();
    if (!newState.wordAccuracyMap[key] || accuracy > newState.wordAccuracyMap[key]) {
      newState.wordAccuracyMap[key] = accuracy;
    }
  }

  const newLevel = getBoboLevel(newState.xp);
  const leveledUp = newLevel > newState.level;
  newState.level = newLevel;

  // Check for new reward unlocks
  let newReward: BoboReward | null = null;
  for (const reward of ALL_REWARDS) {
    if (newLevel >= reward.requiredLevel && !newState.unlockedRewards.includes(reward.id)) {
      newState.unlockedRewards.push(reward.id);
      newReward = reward;
      break; // Only one reward notification at a time
    }
  }

  // Update adventure level unlocks
  newState.currentAdventureLevel = 1;
  for (const lvl of ADVENTURE_LEVELS) {
    if (newState.xp >= lvl.requiredXP) {
      newState.currentAdventureLevel = Math.max(newState.currentAdventureLevel, lvl.id);
    }
  }

  saveBoboState(newState);
  return { newState, leveledUp, newReward };
}

export function markGameCompleted(state: BoboGameState): BoboGameState {
  const newState = { ...state };
  newState.gamesCompletedToday += 1;
  saveBoboState(newState);
  return newState;
}

export function equipReward(state: BoboGameState, rewardId: string): BoboGameState {
  const newState = { ...state };
  const reward = ALL_REWARDS.find(r => r.id === rewardId);
  if (!reward || !newState.unlockedRewards.includes(rewardId)) return state;

  // Unequip same type
  const sameTypeEquipped = ALL_REWARDS
    .filter(r => r.type === reward.type && newState.equippedRewards.includes(r.id));
  for (const eq of sameTypeEquipped) {
    newState.equippedRewards = newState.equippedRewards.filter(id => id !== eq.id);
  }

  newState.equippedRewards.push(rewardId);
  saveBoboState(newState);
  return newState;
}

export function getDailyQuests(state: BoboGameState): DailyQuest[] {
  return [
    { id: "dq-words", label: "Say 5 words", target: 5, current: Math.min(state.wordsCompletedToday, 5), icon: "🗣️" },
    { id: "dq-games", label: "Complete 2 games", target: 2, current: Math.min(state.gamesCompletedToday, 2), icon: "🎮" },
    { id: "dq-xp", label: "Earn 30 XP", target: 30, current: Math.min(state.xpEarnedToday, 30), icon: "⭐" },
  ];
}

export function isDailyQuestComplete(state: BoboGameState): boolean {
  return state.wordsCompletedToday >= 5 && state.gamesCompletedToday >= 2 && state.xpEarnedToday >= 30;
}

export function getWordsNeedingPractice(state: BoboGameState): string[] {
  const entries = Object.entries(state.wordAccuracyMap);
  return entries
    .filter(([_, acc]) => acc < 80)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 5)
    .map(([word]) => word);
}
