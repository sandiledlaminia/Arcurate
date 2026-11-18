"use client";

import { useEffect, useState } from "react";
import { Moon, Sun1 } from "iconsax-react";

type Theme = "light" | "dark";

export default function ThemeToggle() {
  // null means "not known yet". The server cannot know which theme the
  // visitor uses, so we find out once the page is running in the browser.
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "light" ? "light" : "dark");
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("ebox-theme", next);
    } catch {
      // Storage can be blocked. The theme still changes for this visit.
    }
    setTheme(next);
  }

  // An empty box the same size as the switch, so nothing jumps when it appears.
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
        className={`absolute left-[3px] top-[3px] flex h-6 w-6 items-center justify-center bg-accent transition-transform ${
          isDark ? "translate-x-8" : "translate-x-0"
        }`}
      >
        {isDark ? (
          <Moon size={14} variant="Bold" color="currentColor" />
        ) : (
          <Sun1 size={14} variant="Bold" color="currentColor" />
        )}
      </span>
    </button>
  );
}