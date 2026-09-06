"use client";
import { useEffect, useRef, useState, UIEvent } from "react";

const ITEM_HEIGHT = 48;

function Wheel({ items, value, onChange }: { items: string[], value: string, onChange: (val: string) => void }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const isScrolling = useRef(false);
  const scrollTimeout = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (scrollRef.current && !isScrolling.current) {
      const index = items.indexOf(value);
      if (index !== -1) {
        scrollRef.current.scrollTop = index * ITEM_HEIGHT;
      }
    }
  }, [value, items]);

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    isScrolling.current = true;
    if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    
    const target = e.currentTarget;
    scrollTimeout.current = setTimeout(() => {
      isScrolling.current = false;
      const index = Math.round(target.scrollTop / ITEM_HEIGHT);
      const clampedIndex = Math.max(0, Math.min(index, items.length - 1));
      
      if (items[clampedIndex] && items[clampedIndex] !== value) {
        onChange(items[clampedIndex]);
      }
      // Snap to exact position
      target.scrollTo({ top: clampedIndex * ITEM_HEIGHT, behavior: 'smooth' });
    }, 150); // wait for scroll to settle
  };

  return (
    <div 
      ref={scrollRef}
      onScroll={handleScroll}
      style={{
        flex: 1,
        height: `${ITEM_HEIGHT * 3}px`,
        overflowY: "scroll",
        scrollSnapType: "y mandatory",
        scrollbarWidth: "none",
        msOverflowStyle: "none"
      }}
      className="wheel-column"
    >
      <div style={{ height: ITEM_HEIGHT }}></div> {/* Padding top */}
      {items.map(item => (
        <div 
          key={item}
          style={{
            height: `${ITEM_HEIGHT}px`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            scrollSnapAlign: "center",
            fontSize: item === value ? "1.25rem" : "1.125rem",
            fontWeight: item === value ? 700 : 400,
            color: item === value ? "var(--primary-color)" : "var(--text-muted)",
            transition: "all 0.15s"
          }}
        >
          {item}
        </div>
      ))}
      <div style={{ height: ITEM_HEIGHT }}></div> {/* Padding bottom */}
    </div>
  );
}

export default function TimePicker({ value, onChange }: { value: string, onChange: (val: string) => void }) {
  // Parse initial 24h value (e.g. "14:30")
  let initialH24 = 12;
  let initialM = 0;
  if (value && value.includes(":")) {
    const parts = value.split(":");
    initialH24 = parseInt(parts[0], 10) || 0;
    initialM = parseInt(parts[1], 10) || 0;
  }

  const initialHour12 = ((initialH24 % 12) || 12).toString().padStart(2, '0');
  const initialMinute = initialM.toString().padStart(2, '0');
  const initialAmpm = initialH24 >= 12 ? 'PM' : 'AM';

  const [hour12, setHour12] = useState<string>(initialHour12);
  const [minute, setMinute] = useState<string>(initialMinute);
  const [ampm, setAmpm] = useState<string>(initialAmpm);

  // Sync internal state to external onChange
  useEffect(() => {
    let h24 = parseInt(hour12, 10);
    if (ampm === 'PM' && h24 < 12) h24 += 12;
    if (ampm === 'AM' && h24 === 12) h24 = 0;
    
    const newTime = `${h24.toString().padStart(2, '0')}:${minute}`;
    if (newTime !== value) {
      onChange(newTime);
    }
  }, [hour12, minute, ampm, onChange, value]);

  const hours = Array.from({ length: 12 }, (_, i) => (i + 1).toString().padStart(2, '0'));
  const minutes = Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0'));
  const ampms = ['AM', 'PM'];

  return (
    <div style={{ position: "relative", display: "flex", background: "white", borderRadius: "12px", border: "1px solid #E2E8F0", overflow: "hidden" }}>
      {/* Center Selection Highlight */}
      <div style={{ position: "absolute", top: ITEM_HEIGHT, left: 0, right: 0, height: ITEM_HEIGHT, background: "rgba(79, 70, 229, 0.08)", borderTop: "1px solid rgba(79, 70, 229, 0.2)", borderBottom: "1px solid rgba(79, 70, 229, 0.2)", pointerEvents: "none" }} />
      
      <Wheel items={hours} value={hour12} onChange={setHour12} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: "var(--text-main)", fontSize: "1.25rem", paddingBottom: "4px" }}>:</div>
      <Wheel items={minutes} value={minute} onChange={setMinute} />
      <Wheel items={ampms} value={ampm} onChange={setAmpm} />
      
      {/* Hide scrollbars for webkit */}
      <style dangerouslySetInnerHTML={{__html: `
        .wheel-column::-webkit-scrollbar { display: none; }
      `}} />
    </div>
  );
}
