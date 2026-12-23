"use client";

/** A row of toggle buttons, one pressed (the .segmented style in
 *  globals.css): Events' season and gender, Progression's, Compare's
 *  Track / XC / All. */
export default function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string; // what the group sets, for screen readers
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string }[];
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
