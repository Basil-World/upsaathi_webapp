"use client";

import React, { useState, useEffect, useRef } from "react";

interface ClockTimePickerProps {
  value: string; // HH:mm format in 24h
  onChange: (value: string) => void;
}

export default function ClockTimePicker({ value, onChange }: ClockTimePickerProps) {
  // Parse initial value
  let initialH24 = 12;
  let initialM = 0;
  if (value && value.includes(":")) {
    const parts = value.split(":");
    initialH24 = parseInt(parts[0], 10) || 0;
    initialM = parseInt(parts[1], 10) || 0;
  }

  const [mode, setMode] = useState<"hours" | "minutes">("hours");
  const [isAm, setIsAm] = useState<boolean>(initialH24 < 12);
  const [hour12, setHour12] = useState<number>(initialH24 % 12 === 0 ? 12 : initialH24 % 12);
  const [minute, setMinute] = useState<number>(initialM);
  
  const clockRef = useRef<HTMLDivElement>(null);

  // Sync internal state to external value when internal changes
  useEffect(() => {
    let h24 = hour12;
    if (!isAm && h24 < 12) h24 += 12;
    if (isAm && h24 === 12) h24 = 0;
    
    const newTime = `${h24.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    if (newTime !== value) {
      onChange(newTime);
    }
  }, [hour12, minute, isAm]);

  // Sync external value to internal state if changed outside
  useEffect(() => {
    if (value && value.includes(":")) {
      const parts = value.split(":");
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      
      const newIsAm = h < 12;
      const newH12 = h % 12 === 0 ? 12 : h % 12;
      
      if (newIsAm !== isAm) setIsAm(newIsAm);
      if (newH12 !== hour12) setHour12(newH12);
      if (m !== minute) setMinute(m);
    }
  }, [value]);

  const handleClockInteraction = (e: React.MouseEvent | React.TouchEvent) => {
    if (!clockRef.current) return;
    
    const rect = clockRef.current.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX - rect.left;
      clientY = e.touches[0].clientY - rect.top;
    } else {
      clientX = (e as React.MouseEvent).clientX - rect.left;
      clientY = (e as React.MouseEvent).clientY - rect.top;
    }

    const dx = clientX - centerX;
    const dy = clientY - centerY;
    
    // Calculate angle in degrees (0 at top, clockwise)
    let angle = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
    if (angle < 0) angle += 360;

    if (mode === "hours") {
      // 360 / 12 = 30 degrees per hour
      let h = Math.round(angle / 30);
      if (h === 0) h = 12;
      setHour12(h);
    } else {
      // 360 / 60 = 6 degrees per minute
      let m = Math.round(angle / 6);
      if (m === 60) m = 0;
      setMinute(m);
    }
  };

  const generateNumbers = () => {
    const items = [];
    const count = mode === "hours" ? 12 : 12;
    
    for (let i = 1; i <= count; i++) {
      let val = mode === "hours" ? i : (i === 12 ? 0 : i * 5);
      let display = mode === "hours" ? val.toString() : val.toString().padStart(2, '0');
      
      // Calculate position
      const angle = (i * 30 - 90) * (Math.PI / 180);
      const radius = 100; // Distance from center
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      
      const isActive = mode === "hours" ? hour12 === val : (minute === val || (minute % 5 !== 0 && minute === val));

      items.push(
        <div
          key={i}
          style={{
            position: "absolute",
            left: `calc(50% + ${x}px - 16px)`,
            top: `calc(50% + ${y}px - 16px)`,
            width: "32px",
            height: "32px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "50%",
            fontSize: "0.9rem",
            fontWeight: isActive ? 700 : 500,
            color: isActive ? "white" : "var(--text-main)",
            zIndex: 2,
            pointerEvents: "none"
          }}
        >
          {display}
        </div>
      );
    }
    return items;
  };

  // Hand calculate line end
  const currentVal = mode === "hours" ? hour12 : minute;
  const maxVal = mode === "hours" ? 12 : 60;
  const angle = (currentVal / maxVal) * 360 - 90;
  const lineLength = 100;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "24px" }}>
      {/* Time Display Header */}
      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "2.5rem", fontWeight: 700, color: "var(--text-main)" }}>
        <div 
          onClick={() => setMode("hours")}
          style={{ 
            cursor: "pointer", 
            padding: "8px 12px", 
            borderRadius: "12px", 
            background: mode === "hours" ? "rgba(79, 70, 229, 0.1)" : "transparent",
            color: mode === "hours" ? "var(--primary-color)" : "var(--text-main)"
          }}
        >
          {hour12.toString().padStart(2, '0')}
        </div>
        <span style={{ color: "var(--text-muted)", opacity: 0.5 }}>:</span>
        <div 
          onClick={() => setMode("minutes")}
          style={{ 
            cursor: "pointer", 
            padding: "8px 12px", 
            borderRadius: "12px", 
            background: mode === "minutes" ? "rgba(79, 70, 229, 0.1)" : "transparent",
            color: mode === "minutes" ? "var(--primary-color)" : "var(--text-main)"
          }}
        >
          {minute.toString().padStart(2, '0')}
        </div>
        
        {/* AM/PM Toggle */}
        <div style={{ display: "flex", flexDirection: "column", fontSize: "1rem", marginLeft: "8px", gap: "4px" }}>
          <button 
            type="button"
            onClick={() => setIsAm(true)}
            style={{ 
              background: isAm ? "var(--primary-color)" : "transparent",
              color: isAm ? "white" : "var(--text-muted)",
              border: "none", borderRadius: "6px", padding: "4px 8px", fontWeight: 700, cursor: "pointer"
            }}
          >
            AM
          </button>
          <button 
            type="button"
            onClick={() => setIsAm(false)}
            style={{ 
              background: !isAm ? "var(--primary-color)" : "transparent",
              color: !isAm ? "white" : "var(--text-muted)",
              border: "none", borderRadius: "6px", padding: "4px 8px", fontWeight: 700, cursor: "pointer"
            }}
          >
            PM
          </button>
        </div>
      </div>

      {/* Clock Face */}
      <div 
        ref={clockRef}
        onMouseDown={handleClockInteraction}
        onMouseMove={(e) => e.buttons === 1 && handleClockInteraction(e)}
        onTouchStart={handleClockInteraction}
        onTouchMove={handleClockInteraction}
        onTouchEnd={() => { if (mode === "hours") setMode("minutes"); }}
        onMouseUp={() => { if (mode === "hours") setMode("minutes"); }}
        style={{
          width: "260px",
          height: "260px",
          borderRadius: "50%",
          background: "#F1F5F9",
          position: "relative",
          cursor: "pointer",
          touchAction: "none"
        }}
      >
        {/* Center dot */}
        <div style={{ position: "absolute", top: "calc(50% - 4px)", left: "calc(50% - 4px)", width: "8px", height: "8px", borderRadius: "50%", background: "var(--primary-color)", zIndex: 10 }} />
        
        {/* Selection line */}
        <div style={{ 
          position: "absolute", 
          top: "50%", 
          left: "50%", 
          width: `${lineLength}px`, 
          height: "2px", 
          background: "var(--primary-color)",
          transformOrigin: "0 50%",
          transform: `rotate(${angle}deg)`,
          zIndex: 1
        }}>
          {/* End circle */}
          <div style={{ position: "absolute", right: "-16px", top: "-15px", width: "32px", height: "32px", borderRadius: "50%", background: "var(--primary-color)" }} />
        </div>

        {/* Numbers */}
        {generateNumbers()}
      </div>
    </div>
  );
}
