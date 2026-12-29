"use client";

/** A glass track with a blue lens that glides to the chosen option. */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; name: string }[]; value: T; onChange: (id: T) => void }) {
  const at = options.findIndex((o) => o.id === value);
  return (
    <div role="group" aria-label={label} className="segmented glass">
      <span aria-hidden className="lens lens-blue" style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${at * 100}%)` }} />
      {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.name}</button>)}
    </div>
  );
}
