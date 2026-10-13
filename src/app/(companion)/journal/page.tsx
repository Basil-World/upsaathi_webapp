"use client";

import React, { useState } from "react";
import { ChevronLeft, Plus, X, Bell, Droplet, Bike, Activity, Footprints } from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { useLanguage } from "@/context/LanguageContext";
import { api } from "../../../../convex/_generated/api";
import * as Icons from "lucide-react";
import { useRouter } from "next/navigation";

const STATS = [
  { label: "Walking", percentage: 48, color: "#5c3a21" },
  { label: "Running", percentage: 33, color: "#a85c1c" },
  { label: "Mediation", percentage: 27, color: "#7a9b3e" },
  { label: "Drink", percentage: 40, color: "#e080c5" },
];

export default function JournalPage() {
  const router = useRouter();
  const [showInsights, setShowInsights] = useState(false);

  const user = useQuery(api.users.getUser);
  const routines = useQuery(api.routines.getRoutines);
  const addRoutine = useMutation(api.routines.addRoutine);
  const toggleRoutine = useMutation(api.routines.toggleRoutine);
  const { t } = useLanguage();

  const currentHour = new Date().getHours();
  const greeting = currentHour < 12 ? t('journal.morning') : currentHour < 18 ? t('journal.afternoon') : t('journal.evening');
  const userName = user?.name ? user.name.split(" ")[0] : "";

  const today = new Date();
  const dateOptions: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  const dateString = today.toLocaleDateString('en-US', dateOptions);

  const weekDays = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(today);
    const currentDay = today.getDay();
    const diff = today.getDate() - currentDay + (currentDay === 0 ? -6 : 1) + i; // Monday to Sunday
    d.setDate(diff);
    return {
      day: d.toLocaleDateString('en-US', { weekday: 'short' }),
      date: d.getDate(),
      active: d.getDate() === today.getDate() && d.getMonth() === today.getMonth()
    };
  });

  const handleAddRoutine = async () => {
    const title = window.prompt(t('journal.enterRoutine'));
    if (!title) return;
    const time = window.prompt(t('journal.enterDuration'), "15 min");
    if (!time) return;
    
    const options = [
      { icon: "BookOpen", bg: "#e2e8f0", color: "#3b82f6" },
      { icon: "Heart", bg: "#fce7f3", color: "#ec4899" },
      { icon: "Star", bg: "#fef9c3", color: "#eab308" },
      { icon: "Coffee", bg: "#fef3c7", color: "#d97706" }
    ];
    const picked = options[Math.floor(Math.random() * options.length)];
    
    await addRoutine({
      title,
      time,
      icon: picked.icon,
      iconBg: picked.bg,
      iconColor: picked.color,
    });
  };

  return (
    <div style={{ position: "relative", minHeight: "100dvh", backgroundColor: "#fcf9f5", overflowX: "hidden", fontFamily: "sans-serif" }}>
      
      {/* ---------------- MAIN SCREEN ---------------- */}
      <div style={{ padding: "60px 24px 100px 24px", opacity: showInsights ? 0.3 : 1, transition: "opacity 0.3s" }}>
        
        {/* Back Button (since it's a sub-page, though mockup doesn't explicitly show one, it's good UX) */}
        <div style={{ marginBottom: "20px" }}>
            <button onClick={() => router.back()} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", color: "#333" }}>
                <ChevronLeft size={24} />
            </button>
        </div>

        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "30px" }}>
          <div>
            <h1 style={{ margin: "0 0 4px 0", fontSize: "1.8rem", fontWeight: 800, color: "#222" }}>{greeting}{userName ? `, ${userName}` : ""}</h1>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "#666", fontWeight: 500 }}>{dateString}</p>
          </div>
          <div style={{ width: "48px", height: "48px", borderRadius: "50%", backgroundColor: "#e2e8f0", overflow: "hidden", border: "2px solid white", boxShadow: "0 4px 10px rgba(0,0,0,0.1)" }}>
            <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${userName}&backgroundColor=ffdfbf`} alt="Avatar" style={{ width: "100%", height: "100%" }} />
          </div>
        </div>

        {/* Calendar Strip */}
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "30px" }}>
          {weekDays.map((d, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
              <span style={{ fontSize: "0.7rem", color: d.active ? "#222" : "#999", fontWeight: d.active ? 700 : 500 }}>{d.day}</span>
              <div style={{ 
                width: "36px", height: "36px", 
                borderRadius: "50%", 
                backgroundColor: d.active ? "#2b303a" : "white",
                color: d.active ? "white" : "#444",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontWeight: 700, fontSize: "0.9rem",
                boxShadow: d.active ? "0 4px 12px rgba(0,0,0,0.2)" : "0 2px 5px rgba(0,0,0,0.03)"
              }}>
                {d.date}
              </div>
            </div>
          ))}
        </div>


        {/* Daily Routine Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800, color: "#222" }}>{t('journal.dailyRoutine')}</h2>
          <button onClick={() => setShowInsights(true)} style={{ background: "none", border: "none", fontSize: "0.8rem", color: "#a85c1c", fontWeight: 700, cursor: "pointer" }}>
            {t('journal.seeAll')}
          </button>
        </div>

        {/* Routine Timeline */}
        <div style={{ position: "relative", paddingLeft: "30px" }}>
          {/* Vertical Dashed Line */}
          <div style={{ position: "absolute", left: "9px", top: "20px", bottom: "30px", width: "2px", backgroundImage: "linear-gradient(to bottom, #e5e7eb 50%, transparent 50%)", backgroundSize: "100% 12px" }}></div>

          {routines?.map((routine, idx) => {
            const IconComponent = (Icons as any)[routine.icon] || Icons.Activity;
            return (
            <div key={routine._id} style={{ position: "relative", marginBottom: "16px" }}>
              {/* Timeline Check circle */}
              <div style={{ 
                position: "absolute", left: "-30px", top: "50%", transform: "translateY(-50%)",
                width: "18px", height: "18px", borderRadius: "50%",
                backgroundColor: routine.completed ? "#ff6b00" : "white",
                border: routine.completed ? "none" : "2px solid #ccc",
                display: "flex", alignItems: "center", justifyContent: "center",
                zIndex: 2
              }}>
                {routine.completed && <div style={{ width: "6px", height: "6px", backgroundColor: "white", borderRadius: "50%" }} />}
              </div>

              {/* Routine Card */}
              <div style={{ backgroundColor: "white", borderRadius: "24px", padding: "16px", display: "flex", alignItems: "center", boxShadow: "0 4px 15px rgba(0,0,0,0.03)" }}>
                <div style={{ width: "48px", height: "48px", borderRadius: "16px", backgroundColor: routine.iconBg, display: "flex", alignItems: "center", justifyContent: "center", marginRight: "16px" }}>
                  <IconComponent size={24} color={routine.iconColor} />
                </div>
                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: "0 0 4px 0", fontSize: "0.95rem", fontWeight: 700, color: "#333" }}>{routine.title}</h3>
                  <p style={{ margin: 0, fontSize: "0.75rem", color: "#999", fontWeight: 500 }}>{routine.streak}</p>
                </div>
                <div 
                  onClick={() => toggleRoutine({ id: routine._id })}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                >
                  <div style={{ 
                    width: "28px", height: "28px", borderRadius: "50%", 
                    backgroundColor: routine.completed ? "#ff6b00" : "#f3f4f6", 
                    display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "4px",
                    transition: "all 0.2s"
                  }}>
                    {routine.completed ? (
                      <Icons.Check size={16} color="white" strokeWidth={3} />
                    ) : (
                      <div style={{ width: "12px", height: "12px", borderRadius: "50%", border: "2px solid #888", borderTopColor: "transparent", transform: "rotate(45deg)" }} />
                    )}
                  </div>
                  <span style={{ fontSize: "0.65rem", color: "#999", fontWeight: 600 }}>{routine.time}</span>
                </div>
              </div>
            </div>
          )})}
        </div>

        {/* Floating FAB */}
        <button 
          onClick={handleAddRoutine}
          style={{ 
          position: "fixed", bottom: "90px", right: "24px", zIndex: 10,
          width: "56px", height: "56px", borderRadius: "50%",
          backgroundColor: "#5c3a21", color: "white",
          border: "none", boxShadow: "0 8px 20px rgba(92, 58, 33, 0.4)",
          display: "flex", alignItems: "center", justifyContent: "center",
          cursor: "pointer"
        }}>
          <Plus size={28} />
        </button>
      </div>

      {/* ---------------- INSIGHTS OVERLAY ---------------- */}
      <div style={{ 
        position: "fixed", top: showInsights ? "0" : "100%", left: 0, right: 0, bottom: 0,
        backgroundColor: "#fcf9f5", zIndex: 50, transition: "top 0.4s cubic-bezier(0.16, 1, 0.3, 1)",
        padding: "60px 24px 30px 24px", overflowY: "auto", display: "flex", flexDirection: "column"
      }}>
        
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "40px" }}>
          <h1 style={{ margin: 0, fontSize: "2rem", fontWeight: 800, color: "#222", lineHeight: 1.1, maxWidth: "200px" }}>
            Your progress<br/>and insights
          </h1>
          <button onClick={() => setShowInsights(false)} style={{ 
            width: "44px", height: "44px", borderRadius: "50%", backgroundColor: "white", 
            border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
            display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer"
          }}>
            <X size={24} color="#333" />
          </button>
        </div>

        {/* Bar Charts */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", height: "240px", marginBottom: "16px" }}>
          {STATS.map((stat, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", height: "100%", width: "22%" }}>
              
              {/* Bar Container */}
              <div style={{ 
                flex: 1, width: "100%", borderRadius: "100px", overflow: "hidden", 
                backgroundColor: "white", position: "relative", marginBottom: "12px",
                // Striped background
                backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 5px, rgba(0,0,0,0.04) 5px, rgba(0,0,0,0.04) 10px)"
              }}>
                {/* Filled portion */}
                <div style={{ 
                  position: "absolute", bottom: 0, left: 0, right: 0, 
                  height: `${stat.percentage}%`, 
                  backgroundColor: stat.color,
                  borderRadius: "100px",
                  display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: "16px"
                }}>
                  <span style={{ color: "white", fontSize: "0.85rem", fontWeight: 700 }}>{stat.percentage}%</span>
                </div>
              </div>

              {/* Label */}
              <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "#555" }}>{stat.label}</span>
            </div>
          ))}
        </div>

        {/* Points Card */}
        <div style={{ backgroundColor: "white", borderRadius: "24px", padding: "24px", boxShadow: "0 4px 15px rgba(0,0,0,0.03)", marginTop: "20px" }}>
          
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px" }}>
            <div>
              <h3 style={{ margin: "0 0 4px 0", fontSize: "1.1rem", fontWeight: 800, color: "#222" }}>Points Earned</h3>
              <p style={{ margin: 0, fontSize: "0.75rem", color: "#999", fontWeight: 500 }}>For this week</p>
            </div>
            <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#a85c1c" }}>
              842 <span style={{ fontSize: "1rem", color: "#666", fontWeight: 500 }}>Points</span>
            </div>
          </div>

          {/* Stats Row */}
          <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #f0f0f0", paddingTop: "20px" }}>
            <div style={{ textAlign: "center", flex: 1, borderRight: "1px solid #f0f0f0" }}>
              <p style={{ margin: "0 0 6px 0", fontSize: "0.7rem", color: "#999", fontWeight: 500 }}>Post</p>
              <p style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#222" }}>440 lb</p>
            </div>
            <div style={{ textAlign: "center", flex: 1, borderRight: "1px solid #f0f0f0" }}>
              <p style={{ margin: "0 0 6px 0", fontSize: "0.7rem", color: "#999", fontWeight: 500 }}>Forest area</p>
              <p style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#222" }}>200 ft²</p>
            </div>
            <div style={{ textAlign: "center", flex: 1 }}>
              <p style={{ margin: "0 0 6px 0", fontSize: "0.7rem", color: "#999", fontWeight: 500 }}>Time</p>
              <p style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#222" }}>7h 30m</p>
            </div>
          </div>

        </div>

        <div style={{ flex: 1 }} />

        {/* Share Button */}
        <button style={{ 
          width: "100%", padding: "20px", borderRadius: "100px", 
          backgroundColor: "#ff6b00", color: "white", 
          border: "none", fontSize: "1rem", fontWeight: 700, 
          boxShadow: "0 10px 25px rgba(255, 107, 0, 0.3)",
          cursor: "pointer", marginTop: "30px",
          marginBottom: "20px"
        }}>
          Share Progress
        </button>

      </div>

    </div>
  );
}
