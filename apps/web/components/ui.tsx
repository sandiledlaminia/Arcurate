import type { ReactNode } from "react";
import Image from "next/image";

// Company appearance controls corners; surfaces keep thin borders.
// Colours come from theme classes (see globals.css), never hard-coded here.

// Button styles, written once. Use them as className={buttonPrimary}.

export const buttonPrimary =
  "ui-action inline-flex min-h-[2.75rem] items-center justify-center gap-2 bg-accent hover-accent px-5 py-2 text-sm font-medium disabled:opacity-50";

export const buttonSecondary =
  "ui-action inline-flex min-h-[2.75rem] items-center justify-center gap-2 border border-line bg-surface text-main hover-tint px-5 py-2 text-sm disabled:opacity-50";

export const buttonBack = `${buttonSecondary} w-fit`;

// A box with a thin border. Used to group content.
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`border border-line bg-surface p-5 ${className}`}>
      {children}
    </div>
  );
}

// Each tone points at a tint class in globals.css, written out in full.
const statTones = {
  violet: "tint-violet",
  teal: "tint-teal",
  blue: "tint-blue",
  amber: "tint-amber",
};

// A summary box: icon, label, big number, short note.
export function StatCard({
  label,
  value,
  note,
  tone,
  icon,
}: {
  label: string;
  value: string | number;
  note: string;
  tone: keyof typeof statTones;
  icon: ReactNode;
}) {
  return (
    <div className={`stat-card border p-5 ${statTones[tone]}`}>
      <div className="flex items-center gap-3">
        <div className="stat-icon flex h-11 w-11 items-center justify-center border">
          {icon}
        </div>
        <div>
          <p className="text-sm text-muted">{label}</p>
          <p className="text-3xl font-semibold">{value}</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted">{note}</p>
    </div>
  );
}

// A square showing someone's initials (we have no photos).
export function Avatar({
  name,
  photoUrl,
  size = "md",
}: {
  name: string;
  photoUrl?: string;
  size?: "md" | "lg";
}) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
  const sizes = { md: "h-9 w-9 text-sm", lg: "h-20 w-20 text-2xl" };
  const imageSize = size === "md" ? 36 : 80;
  return (
    <div
      className={`flex items-center justify-center overflow-hidden border border-line bg-page font-semibold text-accent ${sizes[size]}`}
    >
      {photoUrl ? (
        <Image
          src={photoUrl}
          alt={`${name}'s profile photo`}
          width={imageSize}
          height={imageSize}
          unoptimized
          className="h-full w-full object-cover"
        />
      ) : (
        initials || "?"
      )}
    </div>
  );
}

// A small label, like "Active".
export function Badge({
  tone,
  children,
}: {
  tone: "green" | "gray";
  children: ReactNode;
}) {
  const tones = {
    green: "border tone-ok",
    gray: "border border-line text-muted",
  };
  return (
    <span className={`px-3 py-1 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

// A label above a form control, with an optional hint underneath.
// Wrapping the control in a <label> also means clicking the text focuses it.
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}