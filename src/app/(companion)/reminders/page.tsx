"use client";

import React, { useState } from "react";
import { Repeat, Trash2, X } from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// "2026-10-10" -> "10 Oct, Sat"
const displayDate = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  const d = new Date(year, month - 1, day, 12);
  return `${d.getDate()} ${d.toLocaleString("en-US", { month: "short" })}, ${d.toLocaleString("en-US", { weekday: "short" })}`;
};

// Absolute ms for the picked date + time in this browser's timezone
const toFireAt = (iso: string, time: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
};

const emptyReminder = () => ({ title: "", time: "09:00", rawDate: todayIso(), icon: "🛒", repeatDaily: false });

export default function RemindersPage() {
  const [activeTab, setActiveTab] = useState("Important");
  const [showAddModal, setShowAddModal] = useState(false);
  const [newReminder, setNewReminder] = useState(emptyReminder);
  const [saveError, setSaveError] = useState<string | null>(null);

  const reminders = useQuery(api.reminders.getReminders, { type: activeTab });
  const addReminder = useMutation(api.reminders.addReminder);
  const deleteReminder = useMutation(api.reminders.deleteReminder);

  // Group dynamic reminders by date
  const groupedReminders = React.useMemo(() => {
    if (!reminders) return [];
    const groups: { [key: string]: typeof reminders } = {};
    reminders.forEach((r) => {
      if (!groups[r.date]) groups[r.date] = [];
      groups[r.date].push(r);
    });
    // Convert to array format for rendering
    return Object.keys(groups).map((date) => ({
      date,
      items: groups[date].sort((a, b) => a.time.localeCompare(b.time)),
    }));
  }, [reminders]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReminder.title || !newReminder.rawDate) return;
    setSaveError(null);

    try {
      await addReminder({
        title: newReminder.title,
        time: newReminder.time,
        date: newReminder.repeatDaily ? "Every day" : displayDate(newReminder.rawDate),
        icon: newReminder.icon,
        type: activeTab, // Add to current category
        fireAt: toFireAt(newReminder.rawDate, newReminder.time),
        repeatDaily: newReminder.repeatDaily,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setSaveError(message.match(/Uncaught Error: (.*)/)?.[1] ?? message);
      return;
    }

    setShowAddModal(false);
    setNewReminder(emptyReminder());
  };

  return (
    <div style={{ backgroundColor: "#FFFFFF", minHeight: "100vh", padding: "20px", paddingBottom: "180px", fontFamily: "sans-serif" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "30px", marginTop: "10px" }}>
        <h1 style={{ margin: 0, fontSize: "1.75rem", fontWeight: 700, color: "#111" }}>{activeTab}</h1>
        <div style={{ display: "flex", gap: "12px" }}>
          <button style={{ backgroundColor: "#F3F4F6", border: "none", padding: "8px 16px", borderRadius: "20px", fontSize: "0.85rem", fontWeight: 600, color: "#333", cursor: "pointer" }}>
            Edit
          </button>
          <button 
            onClick={() => setShowAddModal(true)}
            style={{ backgroundColor: "#BEF264", border: "none", padding: "8px 16px", borderRadius: "20px", fontSize: "0.85rem", fontWeight: 600, color: "#111", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px" }}
          >
            Add
          </button>
        </div>
      </div>

      {/* Top Filter Tabs */}
      <div style={{ backgroundColor: "#F9FAFB", padding: "6px", borderRadius: "30px", display: "flex", gap: "4px", marginBottom: "32px", alignSelf: "flex-start", width: "fit-content", boxShadow: "0 4px 12px rgba(0,0,0,0.02)" }}>
        {["Important", "General", "Daily Task"].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              backgroundColor: activeTab === tab ? "#FFFFFF" : "transparent",
              color: activeTab === tab ? "#111" : "#6B7280",
              border: "none",
              padding: "10px 20px",
              borderRadius: "24px",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: activeTab === tab ? "0 2px 8px rgba(0,0,0,0.05)" : "none",
              transition: "all 0.2s ease"
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Reminders List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
        {reminders === undefined ? (
          <p style={{ color: "#6B7280" }}>Loading...</p>
        ) : groupedReminders.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 20px", backgroundColor: "#F9FAFB", borderRadius: "20px" }}>
            <p style={{ color: "#6B7280", margin: 0 }}>No reminders for {activeTab}</p>
          </div>
        ) : (
          groupedReminders.map((group, index) => (
            <div key={index}>
              <h2 style={{ fontSize: "0.95rem", fontWeight: 600, color: "#333", margin: "0 0 12px 0" }}>{group.date}</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {group.items.map(item => (
                  <div key={item._id} style={{ backgroundColor: "#F9FAFB", borderRadius: "20px", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", opacity: item.isActive ? 1 : 0.55 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                      <div style={{ fontSize: "1.5rem", width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", borderRadius: "12px", boxShadow: "0 2px 8px rgba(0,0,0,0.04)" }}>
                        {item.icon}
                      </div>
                      <div>
                        <h3 style={{ margin: "0 0 4px 0", fontSize: "1rem", fontWeight: 600, color: "#111" }}>{item.title}</h3>
                        <p style={{ margin: 0, fontSize: "0.85rem", color: "#9CA3AF", fontWeight: 500, display: "flex", alignItems: "center", gap: "4px" }}>
                          {item.time}
                          {item.repeatDaily && <Repeat size={12} aria-label="Repeats daily" />}
                          {!item.isActive && " · done"}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => void deleteReminder({ id: item._id })}
                      aria-label={`Delete ${item.title}`}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "#9CA3AF", padding: "4px" }}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Reminder Modal */}
      {showAddModal && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: "20px" }}>
          <div style={{ backgroundColor: "#FFF", borderRadius: "24px", padding: "24px", width: "100%", maxWidth: "400px", position: "relative" }}>
            <button onClick={() => { setShowAddModal(false); setSaveError(null); }} style={{ position: "absolute", top: "20px", right: "20px", background: "none", border: "none", cursor: "pointer", color: "#666" }}>
              <X size={24} />
            </button>
            <h2 style={{ margin: "0 0 20px 0", fontSize: "1.25rem", color: "#111" }}>New {activeTab} Reminder</h2>
            <form onSubmit={handleAddSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", color: "#666", marginBottom: "6px" }}>Title</label>
                <input 
                  type="text" 
                  value={newReminder.title}
                  onChange={(e) => setNewReminder({...newReminder, title: e.target.value})}
                  placeholder="e.g. Grocery"
                  style={{ width: "100%", padding: "12px", borderRadius: "12px", border: "1px solid #E5E7EB", fontSize: "1rem" }}
                  required
                />
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#666", marginBottom: "6px" }}>Time</label>
                  <input 
                    type="time" 
                    value={newReminder.time}
                    onChange={(e) => setNewReminder({...newReminder, time: e.target.value})}
                    style={{ width: "100%", padding: "12px", borderRadius: "12px", border: "1px solid #E5E7EB", fontSize: "1rem" }}
                    required
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#666", marginBottom: "6px" }}>Date</label>
                  <input 
                    type="date" 
                    value={newReminder.rawDate}
                    min={todayIso()}
                    disabled={newReminder.repeatDaily}
                    onChange={(e) => setNewReminder({ ...newReminder, rawDate: e.target.value })}
                    style={{ width: "100%", padding: "12px", borderRadius: "12px", border: "1px solid #E5E7EB", fontSize: "1rem", fontFamily: "sans-serif" }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.85rem", color: "#666", marginBottom: "6px" }}>Icon (Emoji)</label>
                <input 
                  type="text" 
                  value={newReminder.icon}
                  onChange={(e) => setNewReminder({...newReminder, icon: e.target.value})}
                  style={{ width: "100%", padding: "12px", borderRadius: "12px", border: "1px solid #E5E7EB", fontSize: "1.5rem", textAlign: "center" }}
                  maxLength={2}
                  required
                />
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.9rem", color: "#333" }}>
                <input
                  type="checkbox"
                  checked={newReminder.repeatDaily}
                  onChange={(e) => setNewReminder({ ...newReminder, repeatDaily: e.target.checked })}
                />
                Repeat every day
              </label>

              {saveError && <p style={{ margin: 0, color: "#DC2626", fontSize: "0.85rem" }}>{saveError}</p>}

              <button type="submit" style={{ width: "100%", padding: "14px", backgroundColor: "#BEF264", color: "#111", border: "none", borderRadius: "16px", fontSize: "1rem", fontWeight: 600, cursor: "pointer", marginTop: "8px" }}>
                Save Reminder
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
