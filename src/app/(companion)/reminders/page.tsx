"use client";

import React, { useState } from "react";
import { Plus, Repeat, Trash2, X } from "lucide-react";
import { EmptyState, PageHeader, Screen, buttonStyle, cardStyle, colors, inputStyle } from "@/components/ui";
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
    <Screen>
      <PageHeader
        title="Reminders"
        backHref="/"
        right={
          <button onClick={() => setShowAddModal(true)} style={buttonStyle("primary", { small: true })}>
            <Plus size={16} /> Add
          </button>
        }
      />
      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
        At the set time the teddy says the reminder out loud.
      </p>

      {/* Top Filter Tabs */}
      <div style={{ backgroundColor: "#EEF2F7", padding: "4px", borderRadius: "30px", display: "flex", gap: "4px", alignSelf: "flex-start" }}>
        {["Important", "General", "Daily Task"].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              backgroundColor: activeTab === tab ? "#FFFFFF" : "transparent",
              color: activeTab === tab ? colors.primary : colors.muted,
              border: "none",
              padding: "8px 16px",
              borderRadius: "24px",
              fontSize: "0.85rem",
              fontWeight: 600,
              fontFamily: "inherit",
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
      <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {reminders === undefined ? (
          <EmptyState>Loading…</EmptyState>
        ) : groupedReminders.length === 0 ? (
          <EmptyState>No {activeTab.toLowerCase()} reminders yet. Tap Add to create one.</EmptyState>
        ) : (
          groupedReminders.map((group, index) => (
            <div key={index}>
              <h2 style={{ fontSize: "0.95rem", fontWeight: 700, color: "var(--text-main)", margin: "0 0 10px 0" }}>{group.date}</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {group.items.map(item => (
                  <div key={item._id} style={{ ...cardStyle, padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", opacity: item.isActive ? 1 : 0.55 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                      <div style={{ fontSize: "1.5rem", width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft, borderRadius: "12px" }}>
                        {item.icon}
                      </div>
                      <div>
                        <h3 style={{ margin: "0 0 2px 0", fontSize: "1rem", fontWeight: 600, color: "var(--text-main)" }}>{item.title}</h3>
                        <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)", fontWeight: 500, display: "flex", alignItems: "center", gap: "4px" }}>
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
            <h2 style={{ margin: "0 0 20px 0", fontSize: "1.25rem", color: "var(--text-main)" }}>New {activeTab.toLowerCase()} reminder</h2>
            <form onSubmit={handleAddSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "6px" }}>Title</label>
                <input 
                  type="text" 
                  value={newReminder.title}
                  onChange={(e) => setNewReminder({...newReminder, title: e.target.value})}
                  placeholder="e.g. Grocery"
                  style={inputStyle}
                  required
                />
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "6px" }}>Time</label>
                  <input 
                    type="time" 
                    value={newReminder.time}
                    onChange={(e) => setNewReminder({...newReminder, time: e.target.value})}
                    style={inputStyle}
                    required
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "6px" }}>Date</label>
                  <input 
                    type="date" 
                    value={newReminder.rawDate}
                    min={todayIso()}
                    disabled={newReminder.repeatDaily}
                    onChange={(e) => setNewReminder({ ...newReminder, rawDate: e.target.value })}
                    style={inputStyle}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "6px" }}>Icon (Emoji)</label>
                <input 
                  type="text" 
                  value={newReminder.icon}
                  onChange={(e) => setNewReminder({...newReminder, icon: e.target.value})}
                  style={{ ...inputStyle, fontSize: "1.5rem", textAlign: "center" }}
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

              <button type="submit" style={{ ...buttonStyle("primary", { full: true }), marginTop: "8px" }}>
                Save Reminder
              </button>
            </form>
          </div>
        </div>
      )}
    </Screen>
  );
}
