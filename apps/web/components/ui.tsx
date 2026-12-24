import type { ReactNode } from "react";
import Image from "next/image";

// Company appearance controls corners; surfaces keep thin borders.
// Colours come from theme classes (see globals.css), never hard-coded here.

// Button styles, written once. Use them as className={buttonPrimary}.

export const buttonPrimary =
  "ui-action inline-flex min-h-[2.75rem] items-center justify-center gap-2 bg-accent hover-accent px-5 py-2 text-sm font-medium disabled:opacity-50";

export const buttonSecondary =
  "ui-action inline-flex min-h-[2.75rem] items-center justify-center gap-2 border border-line bg-surface text-main hover-tint px-5 py-2 text-sm disabled:opacity-50";

// For lists and tables, where a full-size button would make every line tall.
export const buttonSmall =
  "ui-action inline-flex min-h-9 items-center justify-center gap-2 whitespace-nowrap border border-line bg-surface text-main hover-tint px-3 py-1 text-sm disabled:opacity-50";

export const buttonBack = `${buttonSecondary} w-fit`;

// A box with a thin border. Used to group content. "flush" leaves out the inner
// space, for lists and tables whose lines should reach the edges.
export function Card({
  children,
  className = "",
  flush = false,
}: {
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <div className={`ui-panel min-w-0 border border-line bg-surface ${flush ? "" : "p-5"} ${className}`}>
      {children}
    </div>
  );
}

// The title line of a box, with an optional link or button on the right.
export function CardHeader({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3.5">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
      </div>
      {children}
    </div>
  );
}

// An important remark above the content.
export function Notice({ children, role }: { children: ReactNode; role?: "status" | "alert" }) {
  return <div role={role} className="notice ui-panel border px-4 py-3 text-sm">{children}</div>;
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
    <div className={`stat-card min-w-0 border px-4 py-4 sm:px-5 ${statTones[tone]}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{label}</p>
        <span className="stat-icon" aria-hidden="true">{icon}</span>
      </div>
      <p className="mt-1 text-xl font-semibold sm:text-2xl">{value}</p>
      <p className="mt-1 text-sm text-muted">{note}</p>
    </div>
  );
}

// Someone's photo, or their initials. "rounded" only applies when the company
// has chosen rounded corners.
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
      className={`rounded flex shrink-0 items-center justify-center overflow-hidden border border-line bg-page font-semibold text-accent ${sizes[size]}`}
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
const badgeTones = {
  green: "border tone-ok",
  red: "border tone-danger",
  gray: "border border-line text-muted",
};

export function Badge({ tone, children }: { tone: keyof typeof badgeTones; children: ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap px-2 py-0.5 text-xs font-medium first-letter:uppercase ${badgeTones[tone]}`}>
      {children}
    </span>
  );
}

// Where a leave request or a clock record stands.
export function ReviewBadge({ status }: { status: "pending" | "approved" | "declined" | "rejected" }) {
  const tone = status === "approved" ? "green" : status === "pending" ? "gray" : "red";
  return <Badge tone={tone}>{status}</Badge>;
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
