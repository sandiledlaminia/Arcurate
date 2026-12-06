"use client";

import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";

export type SettingsEntry = { save: () => Promise<void>; dirty: boolean };

export type SettingsRegistry = {
  entries: Map<string, () => SettingsEntry | null>;
  register: (label: string, read: () => SettingsEntry | null) => () => void;
};

export function createSettingsRegistry(): SettingsRegistry {
  const entries = new Map<string, () => SettingsEntry | null>();
  return {
    entries,
    register(label, read) {
      entries.set(label, read);
      return () => {
        entries.delete(label);
      };
    },
  };
}

export const SettingsSaveContext = createContext<SettingsRegistry | null>(null);

// Registers a settings section with the page-level Save button. Pass `save: null` when the
// section is read-only. Only sections with unsaved edits are written.
export function useSettingsSave(label: string, save: (() => Promise<void>) | null, dirty: boolean) {
  const registry = useContext(SettingsSaveContext);
  const latest = useRef<SettingsEntry | null>(null);
  useEffect(() => {
    latest.current = save ? { save, dirty } : null;
  });
  const enabled = save !== null;
  useEffect(() => {
    if (!registry || !enabled) return;
    return registry.register(label, () => latest.current);
  }, [registry, label, enabled]);
}

// Heading and description used by every settings section; `sub` is for sections inside a group.
export function SettingsBlock({
  title,
  description,
  sub = false,
  children,
}: {
  title: string;
  description: string;
  sub?: boolean;
  children: ReactNode;
}) {
  const Heading = sub ? "h3" : "h2";
  return (
    <section className="space-y-4">
      <div>
        <Heading className={sub ? "text-base font-semibold" : "text-lg font-semibold"}>{title}</Heading>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}
