"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

function subscribeToTheme(onStoreChange: () => void) {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

function getThemeSnapshot(): Theme {
  return document.documentElement.getAttribute("data-theme") === "light"
    ? "light"
    : "dark";
}

function getServerThemeSnapshot(): null {
  return null;
}

export default function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const apply = () => document.documentElement.setAttribute("data-theme", next);
    // Blends the two themes, where the browser can and the person wants motion.
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !document.startViewTransition) apply();
    else document.startViewTransition(apply);
    try {
      localStorage.setItem("ebox-theme", next);
    } catch {
      // Storage can be blocked. The theme still changes for this visit.
    }
  }

  if (theme === null) return <div className="h-8 w-16" />;

  const isDark = theme === "dark";

  return (
    <button
      role="switch"
      aria-checked={isDark}
      aria-label="Dark mode"
      onClick={toggle}
      className="relative h-8 w-16 border border-line bg-page"
    >
      <span
        className={`absolute left-[3px] top-[3px] h-6 w-6 bg-accent transition-transform ${
          isDark ? "translate-x-8" : "translate-x-0"
        }`}
      />
      {/* Both icons stay in place. The coloured square slides behind the chosen one. */}
      <Sun size={14} className={`absolute left-2 top-2 ${isDark ? "text-muted" : "text-[var(--on-accent)]"}`} />
      <Moon size={14} className={`absolute left-10 top-2 ${isDark ? "text-[var(--on-accent)]" : "text-muted"}`} />
    </button>
  );
}