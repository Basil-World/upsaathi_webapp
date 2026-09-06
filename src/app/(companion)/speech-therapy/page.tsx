"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Mic, MicOff, Volume2, ChevronLeft, ChevronRight, Star, Home, Map, Gift, Users,
  Clock, BarChart3, BookOpen, Settings, X, Trophy, Zap, Play,
} from "lucide-react";
import {
  BoboGameState, BoboReward, AdventureLevel,
  ADVENTURE_LEVELS, ALL_REWARDS, WORD_EMOJI_MAP,
  getBoboState, saveBoboState, addXPAndCoins, markGameCompleted,
  equipReward, getDailyQuests, getBoboLevel, getXPForNextLevel,
  getWordsNeedingPractice,
} from "@/utils/boboGameState";
import { analyzeSpeech, speakReference, playSoundFX } from "@/utils/speechAnalysis";

type Screen =
  | "home"
  | "adventure"
  | "target_word"
  | "listening"
  | "success"
  | "try_again"
  | "level_complete"
  | "reward_unlocked"
  | "daily_quest"
  | "parent_dashboard";

// ——— Color tokens ———
const C = {
  bg: "#FFF8F0",
  card: "#FFFFFF",
  blue: "#4A7CF7",
  blueDark: "#3A62D4",
  orange: "#FF6B2C",
  orangeLight: "#FFF0E8",
  green: "#4CAF50",
  greenLight: "#E8F5E9",
  gold: "#FFD700",
  purple: "#7C4DFF",
  purpleLight: "#F0ECFF",
  text: "#2D3748",
  textMuted: "#8E99A4",
  textLight: "#B0B8C1",
  border: "#EEF2F6",
  shadow: "0 4px 20px rgba(0,0,0,0.06)",
  shadowLg: "0 8px 30px rgba(0,0,0,0.1)",
};

// ——— Bobo Character Component ———
function Bobo({
  size = 120,
  expression = "happy",
  accessories = [] as string[],
}: {
  size?: number;
  expression?: string;
  accessories?: string[];
}) {
  const face: Record<string, { eyes: string; mouth: string }> = {
    happy: { eyes: "◕ ◕", mouth: "◡" },
    listening: { eyes: "◉ ◉", mouth: "○" },
    excited: { eyes: "★ ★", mouth: "▽" },
    thinking: { eyes: "◔ ◔", mouth: "~" },
    encouraging: { eyes: "◕ ◕", mouth: "‿" },
    surprised: { eyes: "⊙ ⊙", mouth: "○" },
    cheering: { eyes: "✦ ✦", mouth: "▽" },
  };
  const f = face[expression] || face.happy;
  const fontSize = size * 0.15;
  const equipped = ALL_REWARDS.filter((r) => accessories.includes(r.id));
  const hat = equipped.find((r) => r.type === "hat");

  return (
    <div style={{ position: "relative", width: size, height: size, margin: "0 auto" }}>
      {hat && (
        <div
          style={{
            position: "absolute",
            top: -size * 0.15,
            left: "50%",
            transform: "translateX(-50%)",
            fontSize: size * 0.3,
            zIndex: 3,
          }}
        >
          {hat.emoji}
        </div>
      )}
      <div
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          background: "linear-gradient(145deg, #D4A574, #C08B5C)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: `0 ${size * 0.06}px ${size * 0.15}px rgba(150,100,50,0.3)`,
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Ears */}
        <div
          style={{
            position: "absolute",
            top: size * 0.02,
            left: size * 0.05,
            width: size * 0.25,
            height: size * 0.25,
            borderRadius: "50%",
            background: "#C08B5C",
            border: `${size * 0.03}px solid #A67B4B`,
          }}
        />
        <div
          style={{
            position: "absolute",
            top: size * 0.02,
            right: size * 0.05,
            width: size * 0.25,
            height: size * 0.25,
            borderRadius: "50%",
            background: "#C08B5C",
            border: `${size * 0.03}px solid #A67B4B`,
          }}
        />
        {/* Inner face */}
        <div
          style={{
            width: size * 0.65,
            height: size * 0.5,
            borderRadius: "50%",
            background: "#E8C9A0",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            marginTop: size * 0.12,
            zIndex: 1,
          }}
        >
          <div
            style={{
              fontSize,
              letterSpacing: size * 0.05,
              fontWeight: 900,
              color: "#5D3A1A",
              marginBottom: size * 0.02,
            }}
          >
            {f.eyes}
          </div>
          {/* Nose */}
          <div
            style={{
              width: size * 0.08,
              height: size * 0.06,
              borderRadius: "50%",
              background: "#5D3A1A",
              marginBottom: size * 0.01,
            }}
          />
          <div style={{ fontSize: fontSize * 0.9, color: "#5D3A1A", fontWeight: 700 }}>
            {f.mouth}
          </div>
        </div>
        {/* Blue shirt */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            width: "100%",
            height: size * 0.22,
            background: C.blue,
            borderBottomLeftRadius: size * 0.5,
            borderBottomRightRadius: size * 0.5,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span style={{ color: "white", fontWeight: 900, fontSize: size * 0.12 }}>B</span>
        </div>
      </div>
    </div>
  );
}

// ——— Speech Bubble ———
function SpeechBubble({ text, style: s }: { text: string; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        background: "white",
        borderRadius: 20,
        padding: "12px 20px",
        boxShadow: C.shadow,
        position: "relative",
        fontSize: "0.95rem",
        fontWeight: 600,
        color: C.text,
        textAlign: "center",
        maxWidth: 260,
        margin: "0 auto",
        ...s,
      }}
    >
      {text}
      <div
        style={{
          position: "absolute",
          bottom: -8,
          left: "50%",
          transform: "translateX(-50%)",
          width: 0,
          height: 0,
          borderLeft: "8px solid transparent",
          borderRight: "8px solid transparent",
          borderTop: "8px solid white",
        }}
      />
    </div>
  );
}

// ——— Progress Bar ———
function ProgressBar({
  current,
  max,
  color = C.blue,
  height = 8,
  label,
}: {
  current: number;
  max: number;
  color?: string;
  height?: number;
  label?: string;
}) {
  const pct = Math.min(100, (current / max) * 100);
  return (
    <div>
      {label && (
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
          <span style={{ fontSize: "0.75rem", color: C.textMuted, fontWeight: 600 }}>{label}</span>
          <span style={{ fontSize: "0.75rem", color: C.textMuted, fontWeight: 700 }}>
            {current}/{max}
          </span>
        </div>
      )}
      <div
        style={{
          width: "100%",
          height,
          borderRadius: height,
          background: "#EEF2F6",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            borderRadius: height,
            background: color,
            transition: "width 0.5s ease",
          }}
        />
      </div>
    </div>
  );
}

// ══════════════════════════════════════════
// ═══  MAIN GAME COMPONENT  ══════════════
// ══════════════════════════════════════════
export default function SpeechTherapyPage() {
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>("home");
  const [gameState, setGameState] = useState<BoboGameState>(getBoboState());
  const [bottomTab, setBottomTab] = useState<"home" | "adventure" | "rewards" | "parent">("home");

  // Game session state
  const [currentLevelId, setCurrentLevelId] = useState(1);
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [wordsInLevel, setWordsInLevel] = useState<string[]>([]);
  const [wordsCompleted, setWordsCompleted] = useState(0);
  const [sessionXP, setSessionXP] = useState(0);
  const [sessionCoins, setSessionCoins] = useState(0);

  // Speech state
  const [isListening, setIsListening] = useState(false);
  const [lastScore, setLastScore] = useState(0);
  const [lastTranscript, setLastTranscript] = useState("");
  const recognitionRef = useRef<any>(null);

  // Reward popup
  const [pendingReward, setPendingReward] = useState<BoboReward | null>(null);

  // Practice timer
  const sessionStartRef = useRef<number>(Date.now());

  // Refresh game state from localStorage
  const refreshState = useCallback(() => {
    setGameState(getBoboState());
  }, []);

  useEffect(() => {
    refreshState();
    sessionStartRef.current = Date.now();
  }, [refreshState]);

  // Current word
  const currentWord = wordsInLevel[currentWordIndex] || "";
  const currentWordEmoji = WORD_EMOJI_MAP[currentWord.toLowerCase()] || "📝";

  // Level data
  const levelData = ADVENTURE_LEVELS.map((lvl) => ({
    ...lvl,
    unlocked: gameState.xp >= lvl.requiredXP,
    completed: gameState.xp >= (ADVENTURE_LEVELS[lvl.id] ? ADVENTURE_LEVELS[lvl.id].requiredXP : 99999),
  }));

  // Start a level
  const startLevel = (levelId: number) => {
    const level = ADVENTURE_LEVELS.find((l) => l.id === levelId);
    if (!level) return;
    setCurrentLevelId(levelId);
    setWordsInLevel(level.words);
    setCurrentWordIndex(0);
    setWordsCompleted(0);
    setSessionXP(0);
    setSessionCoins(0);
    setScreen("target_word");
  };

  // Speech Recognition
  const startListening = () => {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRec) {
      const manual = window.prompt(`Type what the child said (target: "${currentWord}"):`);
      if (manual) processResult(manual);
      return;
    }

    try {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }

      const recognition = new SpeechRec();
      recognitionRef.current = recognition;
      recognition.lang = "en-US";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      setIsListening(true);
      setScreen("listening");
      playSoundFX("pop");

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setIsListening(false);
        processResult(transcript);
      };

      recognition.onerror = () => {
        setIsListening(false);
        setScreen("try_again");
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
      setScreen("try_again");
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
    setIsListening(false);
    setScreen("target_word");
  };

  const processResult = (transcript: string) => {
    setLastTranscript(transcript);
    const result = analyzeSpeech(transcript, currentWord);
    setLastScore(result.score);

    if (result.isPassed) {
      // Success!
      const xpGained = result.stars === 3 ? 15 : result.stars === 2 ? 10 : 5;
      const coinsGained = result.stars === 3 ? 10 : result.stars === 2 ? 5 : 2;

      const { newState, leveledUp, newReward } = addXPAndCoins(
        gameState,
        xpGained,
        coinsGained,
        currentWord,
        result.score
      );
      setGameState(newState);
      setSessionXP((prev) => prev + xpGained);
      setSessionCoins((prev) => prev + coinsGained);
      setWordsCompleted((prev) => prev + 1);

      if (newReward) setPendingReward(newReward);

      playSoundFX("chime");
      setScreen("success");
    } else {
      playSoundFX("wrong");
      setScreen("try_again");
    }
  };

  const handleNextWord = () => {
    if (currentWordIndex < wordsInLevel.length - 1) {
      setCurrentWordIndex((prev) => prev + 1);
      setScreen("target_word");
    } else {
      // Level complete!
      const updatedState = markGameCompleted(gameState);
      setGameState(updatedState);
      playSoundFX("complete");
      setScreen("level_complete");
    }
  };

  const handleHearBobo = () => {
    speakReference(currentWord, undefined, 0.8);
  };

  // ═══════════════════════════════
  // ═══  SCREEN RENDERERS  ═══════
  // ═══════════════════════════════

  // --- Bottom Navigation ---
  const renderBottomNav = () => (
    <div
      style={{
        position: "fixed",
        bottom: "30px",
        left: "50%",
        transform: "translateX(-50%)",
        width: "90%",
        maxWidth: 400,
        background: "white",
        display: "flex",
        justifyContent: "space-around",
        padding: "10px 16px",
        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
        borderRadius: "32px",
        zIndex: 100,
      }}
    >
      {[
        { id: "home" as const, icon: Home, label: "Home" },
        { id: "adventure" as const, icon: Map, label: "Adventure" },
        { id: "rewards" as const, icon: Gift, label: "Rewards" },
        { id: "parent" as const, icon: Users, label: "Parent" },
      ].map((tab) => (
        <button
          key={tab.id}
          onClick={() => {
            setBottomTab(tab.id);
            if (tab.id === "home") setScreen("home");
            else if (tab.id === "adventure") setScreen("adventure");
            else if (tab.id === "rewards") setScreen("daily_quest");
            else if (tab.id === "parent") setScreen("parent_dashboard");
          }}
          style={{
            background: "none",
            border: "none",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 4,
            cursor: "pointer",
            color: bottomTab === tab.id ? C.blue : C.textMuted,
            fontWeight: bottomTab === tab.id ? 700 : 500,
            fontSize: "0.65rem",
            transition: "all 0.2s",
          }}
        >
          <tab.icon size={22} />
          {tab.label}
        </button>
      ))}
    </div>
  );

  // ══════════════════════════
  // SCREEN 1: HOME
  // ══════════════════════════
  const renderHome = () => {
    const quests = getDailyQuests(gameState);
    const questDone = quests.filter((q) => q.current >= q.target).length;
    const xpForNext = getXPForNextLevel(gameState.level);
    const xpProgress = gameState.xp % 50;

    return (
      <div style={{ background: C.bg, minHeight: "100dvh", paddingBottom: 100 }}>
        {/* Top Bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "16px 20px 0",
          }}
        >
          <button
            onClick={() => router.back()}
            style={{
              background: "#F1F5F9",
              border: "none",
              borderRadius: "50%",
              width: 36,
              height: 36,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <ChevronLeft size={20} color={C.textMuted} />
          </button>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <div
              style={{
                background: "#FFF3CD",
                borderRadius: 20,
                padding: "6px 14px",
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontWeight: 800,
                fontSize: "0.85rem",
                color: "#B8860B",
              }}
            >
              🪙 {gameState.coins}
            </div>
            <div
              style={{
                background: "#E8F5E9",
                borderRadius: 20,
                padding: "6px 14px",
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontWeight: 800,
                fontSize: "0.85rem",
                color: "#2E7D32",
              }}
            >
              ⭐ {gameState.stars + gameState.totalSuccessful}
            </div>
          </div>
        </div>

        {/* Bobo + Speech Bubble */}
        <div style={{ padding: "30px 20px 10px", textAlign: "center" }}>
          <SpeechBubble
            text={
              gameState.totalWordsPracticed === 0
                ? "Hi there! I'm Bobo! Ready to practice today?"
                : `Welcome back! You've practiced ${gameState.totalWordsPracticed} words!`
            }
            style={{ marginBottom: 20 }}
          />
          <Bobo size={140} expression="happy" accessories={gameState.equippedRewards} />
        </div>

        {/* Level indicator */}
        <div style={{ padding: "0 30px", marginBottom: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: C.text }}>
              Level {gameState.level}
            </span>
            <span style={{ fontSize: "0.75rem", fontWeight: 600, color: C.textMuted }}>
              {xpProgress}/{50} XP
            </span>
          </div>
          <ProgressBar current={xpProgress} max={50} color={C.blue} />
        </div>

        {/* START PRACTICE */}
        <div style={{ padding: "0 20px", marginBottom: 24 }}>
          <button
            onClick={() => {
              setBottomTab("adventure");
              setScreen("adventure");
            }}
            style={{
              width: "100%",
              padding: "18px 24px",
              background: `linear-gradient(135deg, ${C.orange}, #FF8F5C)`,
              color: "white",
              border: "none",
              borderRadius: 20,
              fontSize: "1.15rem",
              fontWeight: 800,
              cursor: "pointer",
              boxShadow: "0 6px 20px rgba(255,107,44,0.35)",
              transition: "transform 0.15s",
              letterSpacing: 0.5,
            }}
            onMouseDown={(e) => ((e.target as HTMLElement).style.transform = "scale(0.97)")}
            onMouseUp={(e) => ((e.target as HTMLElement).style.transform = "scale(1)")}
          >
            🚀 START PRACTICE
          </button>
        </div>

        {/* Today's Quest Mini-card */}
        <div style={{ padding: "0 20px" }}>
          <div
            onClick={() => setScreen("daily_quest")}
            style={{
              background: "white",
              borderRadius: 20,
              padding: "16px 20px",
              boxShadow: C.shadow,
              cursor: "pointer",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <span style={{ fontWeight: 800, fontSize: "0.85rem", color: C.text }}>
                📋 TODAY&apos;S QUEST
              </span>
              <span
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  color: C.blue,
                  background: C.purpleLight,
                  padding: "3px 10px",
                  borderRadius: 12,
                }}
              >
                {questDone}/{quests.length}
              </span>
            </div>
            {quests.map((q) => (
              <div key={q.id} style={{ marginBottom: 8 }}>
                <ProgressBar
                  current={q.current}
                  max={q.target}
                  color={q.current >= q.target ? C.green : C.blue}
                  height={6}
                  label={`${q.icon} ${q.label}`}
                />
              </div>
            ))}
          </div>
        </div>

        {renderBottomNav()}
      </div>
    );
  };

  // ══════════════════════════
  // SCREEN 2: ADVENTURE MAP
  // ══════════════════════════
  const renderAdventure = () => {
    return (
      <div style={{ background: C.bg, minHeight: "100dvh", paddingBottom: 100 }}>
        {/* Header */}
        <div
          style={{
            background: `linear-gradient(135deg, ${C.blue}, ${C.purple})`,
            borderBottomLeftRadius: 30,
            borderBottomRightRadius: 30,
            padding: "20px 20px 30px",
            textAlign: "center",
            color: "white",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <button
              onClick={() => { setScreen("home"); setBottomTab("home"); }}
              style={{ background: "rgba(255,255,255,0.2)", border: "none", borderRadius: "50%", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
            >
              <ChevronLeft size={20} color="white" />
            </button>
            <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800, color: "white" }}>
              Bobo&apos;s Speech Adventure
            </h2>
            <div
              style={{
                background: "rgba(255,255,255,0.2)",
                borderRadius: 16,
                padding: "4px 12px",
                fontSize: "0.8rem",
                fontWeight: 700,
              }}
            >
              {gameState.xp} XP
            </div>
          </div>
        </div>

        {/* Map Path */}
        <div style={{ padding: "30px 20px", position: "relative" }}>
          {/* Vertical line connector */}
          <div
            style={{
              position: "absolute",
              left: 50,
              top: 60,
              bottom: 60,
              width: 4,
              background: `repeating-linear-gradient(to bottom, ${C.border} 0px, ${C.border} 10px, transparent 10px, transparent 20px)`,
              borderRadius: 2,
            }}
          />

          {[...levelData].reverse().map((level, idx) => (
            <div
              key={level.id}
              onClick={() => level.unlocked && startLevel(level.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 20,
                marginBottom: 24,
                cursor: level.unlocked ? "pointer" : "default",
                opacity: level.unlocked ? 1 : 0.45,
              }}
            >
              {/* Circle Node */}
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: "50%",
                  background: level.unlocked
                    ? level.completed
                      ? C.green
                      : `linear-gradient(135deg, ${C.blue}, ${C.purple})`
                    : "#D4D8DD",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.6rem",
                  boxShadow: level.unlocked ? C.shadowLg : "none",
                  position: "relative",
                  zIndex: 2,
                  flexShrink: 0,
                  transition: "transform 0.2s",
                }}
              >
                {level.completed ? "✅" : level.emoji}
                {/* Level number badge */}
                <div
                  style={{
                    position: "absolute",
                    top: -6,
                    right: -6,
                    background: level.unlocked ? C.orange : "#B0B8C1",
                    color: "white",
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "0.7rem",
                    fontWeight: 900,
                    border: "2px solid white",
                  }}
                >
                  {level.id}
                </div>
              </div>

              {/* Level Card */}
              <div
                style={{
                  flex: 1,
                  background: "white",
                  borderRadius: 18,
                  padding: "14px 18px",
                  boxShadow: level.unlocked ? C.shadow : "none",
                }}
              >
                <div style={{ fontWeight: 800, fontSize: "0.95rem", color: C.text, marginBottom: 4 }}>
                  {level.name}
                </div>
                <div style={{ fontSize: "0.75rem", color: C.textMuted, fontWeight: 600 }}>
                  {level.unlocked
                    ? `${level.words.length} words • Tap to play!`
                    : `🔒 Need ${level.requiredXP} XP to unlock`}
                </div>
              </div>
            </div>
          ))}
        </div>

        {renderBottomNav()}
      </div>
    );
  };

  // ══════════════════════════
  // SCREEN 3: TARGET WORD
  // ══════════════════════════
  const renderTargetWord = () => {
    const progressNum = currentWordIndex + 1;
    const total = wordsInLevel.length;

    return (
      <div
        style={{
          background: C.bg,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Top bar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px" }}>
          <button
            onClick={() => setScreen("adventure")}
            style={{ background: "#F1F5F9", border: "none", borderRadius: "50%", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
          >
            <ChevronLeft size={20} color={C.textMuted} />
          </button>
          <ProgressBar current={progressNum} max={total} color={C.blue} height={10} />
          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: C.orange, minWidth: 60, textAlign: "right" }}>
            {gameState.xp} XP
          </div>
        </div>

        {/* Bobo */}
        <div style={{ textAlign: "center", padding: "10px 20px" }}>
          <SpeechBubble text="Can you say this word?" style={{ marginBottom: 16 }} />
          <Bobo size={100} expression="encouraging" accessories={gameState.equippedRewards} />
        </div>

        {/* Word display */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 20px",
          }}
        >
          <div style={{ fontSize: "4rem", marginBottom: 10 }}>{currentWordEmoji}</div>
          <h1
            style={{
              fontSize: "2.2rem",
              fontWeight: 900,
              color: C.text,
              textTransform: "uppercase",
              letterSpacing: 2,
              marginBottom: 8,
              textAlign: "center",
            }}
          >
            {currentWord}
          </h1>
          <p style={{ fontSize: "0.9rem", color: C.textMuted, fontWeight: 600, margin: 0 }}>
            Bobo wants to hear you say it!
          </p>
        </div>

        {/* Hear Bobo + Mic Button */}
        <div style={{ padding: "20px 20px 40px", textAlign: "center" }}>
          <button
            onClick={handleHearBobo}
            style={{
              background: C.purpleLight,
              color: C.purple,
              border: "none",
              borderRadius: 16,
              padding: "10px 20px",
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: "pointer",
              marginBottom: 20,
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Volume2 size={18} /> Hear Bobo Say It
          </button>

          <button
            onClick={startListening}
            style={{
              width: 80,
              height: 80,
              borderRadius: "50%",
              background: `linear-gradient(135deg, ${C.purple}, ${C.blue})`,
              border: "none",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              boxShadow: `0 6px 25px rgba(124,77,255,0.4)`,
              margin: "0 auto",
              transition: "transform 0.15s",
            }}
            onMouseDown={(e) => ((e.target as HTMLElement).style.transform = "scale(0.92)")}
            onMouseUp={(e) => ((e.target as HTMLElement).style.transform = "scale(1)")}
          >
            <Mic size={32} />
          </button>
          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: C.textMuted, marginTop: 10 }}>
            TAP TO SPEAK
          </div>
        </div>
      </div>
    );
  };

  // ══════════════════════════
  // SCREEN 4: LISTENING
  // ══════════════════════════
  const renderListening = () => (
    <div
      style={{
        background: C.bg,
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: 20,
      }}
    >
      {/* Progress */}
      <div style={{ width: "100%", maxWidth: 300, marginBottom: 40 }}>
        <ProgressBar current={currentWordIndex + 1} max={wordsInLevel.length} color={C.blue} height={10} />
      </div>

      <Bobo size={130} expression="listening" accessories={gameState.equippedRewards} />
      <h2 style={{ fontSize: "1.6rem", fontWeight: 800, color: C.text, margin: "24px 0 12px" }}>
        Bobo is listening...
      </h2>

      {/* Sound wave animation */}
      <div style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "center", height: 50, marginBottom: 30 }}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="wave-bar"
            style={{
              animationDelay: `${i * 0.12}s`,
              backgroundColor: C.purple,
              width: 6,
              borderRadius: 4,
            }}
          />
        ))}
      </div>

      {/* Mic button with pulse */}
      <button
        onClick={stopListening}
        className="pulse-anim"
        style={{
          width: 80,
          height: 80,
          borderRadius: "50%",
          background: `linear-gradient(135deg, ${C.orange}, #FF8F5C)`,
          border: "none",
          color: "white",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          boxShadow: `0 6px 25px rgba(255,107,44,0.4)`,
        }}
      >
        <Mic size={32} />
      </button>
      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: C.textMuted, marginTop: 12 }}>
        Stop
      </div>
    </div>
  );

  // ══════════════════════════
  // SCREEN 5: SUCCESS
  // ══════════════════════════
  const renderSuccess = () => {
    const xpGained = lastScore >= 88 ? 15 : lastScore >= 68 ? 10 : 5;
    const coinsGained = lastScore >= 88 ? 10 : lastScore >= 68 ? 5 : 2;

    return (
      <div
        style={{
          background: `linear-gradient(180deg, #E8F5E9 0%, ${C.bg} 50%)`,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          padding: 20,
        }}
      >
        {/* Progress */}
        <div style={{ width: "100%", maxWidth: 300, marginBottom: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <ProgressBar current={currentWordIndex + 1} max={wordsInLevel.length} color={C.green} height={10} />
            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: C.green, marginLeft: 10 }}>
              +{xpGained} XP
            </span>
          </div>
        </div>

        {/* Stars */}
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          {[1, 2, 3].map((s) => (
            <span
              key={s}
              style={{
                fontSize: "2rem",
                filter: s <= (lastScore >= 88 ? 3 : lastScore >= 68 ? 2 : 1) ? "none" : "grayscale(1) opacity(0.3)",
                transform: `rotate(${(s - 2) * 15}deg)`,
              }}
            >
              ⭐
            </span>
          ))}
        </div>

        {/* AMAZING */}
        <h1
          style={{
            fontSize: "3rem",
            fontWeight: 900,
            background: `linear-gradient(135deg, ${C.orange}, ${C.gold})`,
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            marginBottom: 16,
          }}
        >
          AMAZING!
        </h1>

        <Bobo size={120} expression="cheering" accessories={gameState.equippedRewards} />

        {/* Rewards */}
        <div
          style={{
            display: "flex",
            gap: 16,
            marginTop: 24,
            marginBottom: 30,
          }}
        >
          <div
            style={{
              background: "#FFF3CD",
              borderRadius: 16,
              padding: "10px 20px",
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontWeight: 800,
              fontSize: "1rem",
              color: "#B8860B",
            }}
          >
            ⭐ +{xpGained}
            <span style={{ fontSize: "0.7rem", fontWeight: 600, color: "#C9A826" }}>XP</span>
          </div>
          <div
            style={{
              background: "#E8F5E9",
              borderRadius: 16,
              padding: "10px 20px",
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontWeight: 800,
              fontSize: "1rem",
              color: "#2E7D32",
            }}
          >
            🪙 +{coinsGained}
          </div>
        </div>

        {/* Next Word Button */}
        <button
          onClick={handleNextWord}
          style={{
            width: "100%",
            maxWidth: 300,
            padding: "16px 24px",
            background: `linear-gradient(135deg, ${C.orange}, #FF8F5C)`,
            color: "white",
            border: "none",
            borderRadius: 20,
            fontSize: "1.1rem",
            fontWeight: 800,
            cursor: "pointer",
            boxShadow: "0 6px 20px rgba(255,107,44,0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
          }}
        >
          NEXT WORD <ChevronRight size={22} />
        </button>
      </div>
    );
  };

  // ══════════════════════════
  // SCREEN 6: TRY AGAIN
  // ══════════════════════════
  const renderTryAgain = () => (
    <div
      style={{
        background: C.bg,
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: 20,
      }}
    >
      {/* Progress */}
      <div style={{ width: "100%", maxWidth: 300, marginBottom: 30 }}>
        <ProgressBar current={currentWordIndex + 1} max={wordsInLevel.length} color={C.blue} height={10} />
      </div>

      <Bobo size={130} expression="encouraging" accessories={gameState.equippedRewards} />

      <h2 style={{ fontSize: "1.4rem", fontWeight: 800, color: C.text, margin: "24px 0 8px" }}>
        Nice try! Almost there!
      </h2>
      <p style={{ fontSize: "0.95rem", color: C.textMuted, fontWeight: 600, marginBottom: 30, maxWidth: 280 }}>
        Let&apos;s try that one more time!
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%", maxWidth: 300 }}>
        <button
          onClick={() => {
            setScreen("target_word");
            setTimeout(() => startListening(), 300);
          }}
          style={{
            width: "100%",
            padding: "16px 24px",
            background: `linear-gradient(135deg, ${C.orange}, #FF8F5C)`,
            color: "white",
            border: "none",
            borderRadius: 20,
            fontSize: "1.05rem",
            fontWeight: 800,
            cursor: "pointer",
            boxShadow: "0 6px 20px rgba(255,107,44,0.35)",
          }}
        >
          🔄 TRY AGAIN
        </button>

        <button
          onClick={handleHearBobo}
          style={{
            width: "100%",
            padding: "14px 24px",
            background: "white",
            color: C.text,
            border: `2px solid ${C.border}`,
            borderRadius: 20,
            fontSize: "1rem",
            fontWeight: 700,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
          }}
        >
          <Volume2 size={20} /> HEAR BOBO
        </button>
      </div>
    </div>
  );

  // ══════════════════════════
  // SCREEN 7: LEVEL COMPLETE
  // ══════════════════════════
  const renderLevelComplete = () => (
    <div
      style={{
        background: `linear-gradient(180deg, #E8F0FF 0%, ${C.bg} 50%)`,
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: 20,
      }}
    >
      {/* Banner */}
      <div
        style={{
          background: `linear-gradient(135deg, ${C.blue}, ${C.purple})`,
          color: "white",
          padding: "16px 40px",
          borderRadius: 24,
          fontSize: "1.3rem",
          fontWeight: 900,
          marginBottom: 24,
          boxShadow: "0 8px 30px rgba(74,124,247,0.35)",
          letterSpacing: 1,
        }}
      >
        🎉 LEVEL COMPLETE!
      </div>

      <Bobo size={130} expression="cheering" accessories={gameState.equippedRewards} />

      {/* Rewards */}
      <div style={{ display: "flex", gap: 16, marginTop: 24, marginBottom: 30 }}>
        <div
          style={{
            background: "#FFF3CD",
            borderRadius: 16,
            padding: "12px 24px",
            fontWeight: 800,
            fontSize: "1.1rem",
            color: "#B8860B",
          }}
        >
          ⭐ +{sessionXP} XP
        </div>
        <div
          style={{
            background: "#E8F5E9",
            borderRadius: 16,
            padding: "12px 24px",
            fontWeight: 800,
            fontSize: "1.1rem",
            color: "#2E7D32",
          }}
        >
          🪙 +{sessionCoins}
        </div>
      </div>

      <button
        onClick={() => {
          if (pendingReward) {
            setScreen("reward_unlocked");
          } else {
            setScreen("adventure");
          }
        }}
        style={{
          width: "100%",
          maxWidth: 300,
          padding: "16px 24px",
          background: `linear-gradient(135deg, ${C.green}, #66BB6A)`,
          color: "white",
          border: "none",
          borderRadius: 20,
          fontSize: "1.1rem",
          fontWeight: 800,
          cursor: "pointer",
          boxShadow: "0 6px 20px rgba(76,175,80,0.35)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
        }}
      >
        CONTINUE ADVENTURE <ChevronRight size={22} />
      </button>
    </div>
  );

  // ══════════════════════════
  // SCREEN 8: REWARD UNLOCKED
  // ══════════════════════════
  const renderRewardUnlocked = () => {
    const reward = pendingReward || ALL_REWARDS[0];

    return (
      <div
        style={{
          background: `linear-gradient(180deg, #FFF3E0 0%, ${C.bg} 50%)`,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          padding: 20,
        }}
      >
        <h1
          style={{
            fontSize: "1.8rem",
            fontWeight: 900,
            color: C.orange,
            marginBottom: 16,
          }}
        >
          🎁 NEW REWARD!
        </h1>

        {/* Reward display */}
        <div
          style={{
            width: 140,
            height: 140,
            borderRadius: "50%",
            background: `linear-gradient(135deg, ${C.orangeLight}, #FFF3CD)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "4rem",
            boxShadow: `0 8px 30px rgba(255,107,44,0.2)`,
            marginBottom: 24,
          }}
        >
          {reward.emoji}
        </div>

        <h2 style={{ fontSize: "1.3rem", fontWeight: 800, color: C.text, marginBottom: 8 }}>
          {reward.name}
        </h2>
        <p style={{ fontSize: "0.9rem", color: C.textMuted, fontWeight: 600, marginBottom: 30 }}>
          You unlocked a new {reward.type} for Bobo!
        </p>

        <button
          onClick={() => {
            const updated = equipReward(gameState, reward.id);
            setGameState(updated);
            setPendingReward(null);
            setScreen("adventure");
          }}
          style={{
            width: "100%",
            maxWidth: 300,
            padding: "16px 24px",
            background: `linear-gradient(135deg, ${C.orange}, #FF8F5C)`,
            color: "white",
            border: "none",
            borderRadius: 20,
            fontSize: "1.1rem",
            fontWeight: 800,
            cursor: "pointer",
            boxShadow: "0 6px 20px rgba(255,107,44,0.35)",
          }}
        >
          🎩 EQUIP
        </button>
      </div>
    );
  };

  // ══════════════════════════
  // SCREEN 9: DAILY QUEST
  // ══════════════════════════
  const renderDailyQuest = () => {
    const quests = getDailyQuests(gameState);
    const allDone = quests.every((q) => q.current >= q.target);

    return (
      <div style={{ background: C.bg, minHeight: "100dvh", paddingBottom: 100 }}>
        <div style={{ padding: "20px 20px 0" }}>
          <button
            onClick={() => { setScreen("home"); setBottomTab("home"); }}
            style={{ background: "#F1F5F9", border: "none", borderRadius: "50%", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", marginBottom: 16 }}
          >
            <ChevronLeft size={20} color={C.textMuted} />
          </button>
        </div>

        {/* Quest Card */}
        <div style={{ padding: "0 20px" }}>
          <div
            style={{
              background: "white",
              borderRadius: 24,
              padding: "24px",
              boxShadow: C.shadow,
              border: `2px solid ${C.orangeLight}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
              <Bobo size={50} expression="excited" />
              <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800, color: C.text }}>
                TODAY&apos;S QUEST
              </h2>
            </div>

            {quests.map((quest) => (
              <div key={quest.id} style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: "1.2rem" }}>{quest.icon}</span>
                  <span style={{ fontWeight: 700, fontSize: "0.95rem", color: C.text, flex: 1 }}>
                    {quest.label}
                  </span>
                  <span
                    style={{
                      fontWeight: 800,
                      fontSize: "0.85rem",
                      color: quest.current >= quest.target ? C.green : C.blue,
                    }}
                  >
                    {quest.current}/{quest.target}
                  </span>
                </div>
                <ProgressBar
                  current={quest.current}
                  max={quest.target}
                  color={quest.current >= quest.target ? C.green : C.blue}
                  height={10}
                />
              </div>
            ))}

            {/* Quest Reward */}
            <div
              style={{
                background: allDone ? C.greenLight : C.orangeLight,
                borderRadius: 16,
                padding: "14px 18px",
                marginTop: 16,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span style={{ fontWeight: 800, fontSize: "0.9rem", color: C.text }}>
                🎁 QUEST REWARD
              </span>
              <div style={{ display: "flex", gap: 12 }}>
                <span style={{ fontWeight: 800, fontSize: "0.85rem", color: "#B8860B" }}>
                  ⭐ +20
                </span>
                <span style={{ fontWeight: 800, fontSize: "0.85rem", color: "#2E7D32" }}>
                  🪙 +10
                </span>
              </div>
            </div>
          </div>
        </div>

        {renderBottomNav()}
      </div>
    );
  };

  // ══════════════════════════
  // SCREEN 10: PARENT DASHBOARD
  // ══════════════════════════
  const renderParentDashboard = () => {
    const practiceMinutes = Math.round(
      (Date.now() - sessionStartRef.current) / 60000
    );
    const needsPractice = getWordsNeedingPractice(gameState);

    // Compute skill percentages from word accuracy map
    const accuracies = Object.values(gameState.wordAccuracyMap);
    const avgAccuracy = accuracies.length > 0
      ? Math.round(accuracies.reduce((a, b) => a + b, 0) / accuracies.length)
      : 0;
    const wordsPct = Math.min(100, Math.round((gameState.totalWordsPracticed / 20) * 100));
    const phrasesPct = Math.min(100, Math.round(avgAccuracy * 0.75));
    const convPct = Math.min(100, Math.round(avgAccuracy * 0.5));

    return (
      <div style={{ background: C.bg, minHeight: "100dvh", paddingBottom: 100 }}>
        {/* Header */}
        <div style={{ padding: "20px 20px 16px" }}>
          <h2 style={{ margin: "0 0 4px", fontSize: "1.3rem", fontWeight: 800, color: C.text }}>
            Good job, Parent! 👋
          </h2>
          <p style={{ margin: 0, fontSize: "0.85rem", color: C.textMuted, fontWeight: 600 }}>
            Here&apos;s Bobo&apos;s progress
          </p>
        </div>

        {/* Stats Row */}
        <div style={{ display: "flex", gap: 12, padding: "0 20px", marginBottom: 20 }}>
          {[
            { label: "Words Practiced", value: gameState.totalWordsPracticed, icon: "📝" },
            { label: "Successful", value: gameState.totalSuccessful, icon: "✅" },
            { label: "Practice Time", value: `${practiceMinutes}m`, icon: "⏰" },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                flex: 1,
                background: "white",
                borderRadius: 18,
                padding: "14px 10px",
                textAlign: "center",
                boxShadow: C.shadow,
              }}
            >
              <div style={{ fontSize: "1.4rem", marginBottom: 4 }}>{stat.icon}</div>
              <div style={{ fontWeight: 900, fontSize: "1.3rem", color: C.text }}>
                {stat.value}
              </div>
              <div style={{ fontSize: "0.65rem", color: C.textMuted, fontWeight: 600 }}>
                {stat.label}
              </div>
            </div>
          ))}
        </div>

        {/* Progress by Skills */}
        <div style={{ padding: "0 20px", marginBottom: 20 }}>
          <div
            style={{
              background: "white",
              borderRadius: 20,
              padding: "20px",
              boxShadow: C.shadow,
            }}
          >
            <h3 style={{ margin: "0 0 16px", fontSize: "1rem", fontWeight: 800, color: C.text }}>
              Progress by Skills
            </h3>
            <div style={{ marginBottom: 14 }}>
              <ProgressBar current={wordsPct} max={100} color={C.blue} height={10} label="Words" />
            </div>
            <div style={{ marginBottom: 14 }}>
              <ProgressBar current={phrasesPct} max={100} color={C.green} height={10} label="Phrases" />
            </div>
            <div>
              <ProgressBar current={convPct} max={100} color={C.orange} height={10} label="Conversation" />
            </div>
          </div>
        </div>

        {/* Needs More Practice */}
        <div style={{ padding: "0 20px" }}>
          <div style={{ background: "white", borderRadius: 20, padding: "20px", boxShadow: C.shadow }}>
            <h3 style={{ margin: "0 0 12px", fontSize: "1rem", fontWeight: 800, color: C.text }}>
              Needs More Practice
            </h3>
            {needsPractice.length === 0 ? (
              <p style={{ fontSize: "0.85rem", color: C.textMuted, fontWeight: 600, margin: 0 }}>
                No words need extra practice yet. Keep going! 🎉
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {needsPractice.map((word) => (
                  <div
                    key={word}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 12px",
                      background: "#FFF8F0",
                      borderRadius: 12,
                    }}
                  >
                    <span style={{ fontSize: "1rem" }}>
                      {WORD_EMOJI_MAP[word] || "📝"}
                    </span>
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: "0.9rem",
                        color: C.text,
                        textTransform: "capitalize",
                      }}
                    >
                      {word}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {renderBottomNav()}
      </div>
    );
  };

  // ══════════════════════════
  // SCREEN ROUTER
  // ══════════════════════════
  const renderScreen = () => {
    switch (screen) {
      case "home": return renderHome();
      case "adventure": return renderAdventure();
      case "target_word": return renderTargetWord();
      case "listening": return renderListening();
      case "success": return renderSuccess();
      case "try_again": return renderTryAgain();
      case "level_complete": return renderLevelComplete();
      case "reward_unlocked": return renderRewardUnlocked();
      case "daily_quest": return renderDailyQuest();
      case "parent_dashboard": return renderParentDashboard();
      default: return renderHome();
    }
  };

  return (
    <div
      style={{
        maxWidth: 480,
        margin: "0 auto",
        position: "relative",
        fontFamily: "'Inter', 'Nunito', sans-serif",
      }}
    >
      {renderScreen()}
    </div>
  );
}
