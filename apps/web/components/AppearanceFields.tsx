"use client";

import { APPEARANCE_COLORS, type Appearance } from "@/domain/companies/settings";

const colors: Record<Appearance["color"], string> = {
  original: "#8b5cf6", red: "#bd2638", blue: "#2563eb",
  green: "#147a50", purple: "#7c3aed", orange: "#c45b0c",
};

export default function AppearanceFields({ value, onChange }: {
  value: Appearance;
  onChange: (value: Appearance) => void;
}) {
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="field-label">Company color</legend>
        <div className="flex flex-wrap gap-3">
          {APPEARANCE_COLORS.map((color) => (
            <label key={color} className="flex cursor-pointer items-center gap-2 border border-line bg-surface px-3 py-2 text-sm capitalize">
              <input type="radio" name="company-color" value={color} checked={value.color === color}
                onChange={() => onChange({ ...value, color })} />
              <span aria-hidden="true" className="h-4 w-4" style={{ backgroundColor: colors[color] }} />
              {color === "original" ? "Original" : color}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Original restores the default colors. This applies to both web portals.</p>
      </fieldset>
      <fieldset>
        <legend className="field-label">Corner style</legend>
        <div className="flex flex-wrap gap-3">
          {(["square", "rounded"] as const).map((corners) => (
            <label key={corners} className="flex cursor-pointer items-center gap-3 border border-line bg-surface p-3 text-sm capitalize">
              <input type="radio" name="company-corners" value={corners} checked={value.corners === corners}
                onChange={() => onChange({ ...value, corners })} />
              <svg aria-hidden="true" width="64" height="42" viewBox="0 0 64 42">
                <rect x="1" y="1" width="62" height="40" rx={corners === "rounded" ? 7 : 0} fill="#f3f4f6" stroke="#a1a1aa" />
                <rect x="8" y="8" width="48" height="5" rx={corners === "rounded" ? 2 : 0} fill="#a1a1aa" />
                <rect x="8" y="19" width="26" height="13" rx={corners === "rounded" ? 4 : 0} fill={colors[value.color]} />
              </svg>
              {corners}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
