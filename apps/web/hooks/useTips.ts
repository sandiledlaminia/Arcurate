"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Progress } from "@/domain/tips/tips";

// Whether someone wants tips, and how far they are. Kept in this browser, for
// each login separately. Like the light or dark choice, it is not worth a trip
// to the server.
type Saved = { off: boolean; progress: Progress };

const listeners = new Set<() => void>();
const memory = new Map<string, string>(); // used when the browser blocks storage
const keyOf = (uid: string) => `arcurate-tips:${uid}`;

function read(uid: string): string {
  try {
    return localStorage.getItem(keyOf(uid)) ?? memory.get(uid) ?? "";
  } catch {
    return memory.get(uid) ?? "";
  }
}

function parse(text: string): Saved {
  try {
    const { off, progress } = JSON.parse(text);
    return { off: off === true, progress: progress && typeof progress === "object" ? progress : {} };
  } catch {
    return { off: false, progress: {} }; // nothing saved yet: tips start on
  }
}

function write(uid: string, change: Partial<Saved>) {
  const text = JSON.stringify({ ...parse(read(uid)), ...change });
  memory.set(uid, text);
  try {
    localStorage.setItem(keyOf(uid), text);
  } catch {
    // The choice still works until the page is closed.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // changed in another tab
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useTips(uid: string | null) {
  const text = useSyncExternalStore(subscribe, () => (uid ? read(uid) : ""), () => "");
  return useMemo(() => {
    const save = (change: Partial<Saved>) => { if (uid) write(uid, change); };
    const { off, progress } = parse(text);
    return {
      on: uid !== null && !off,
      progress,
      turn: (on: boolean) => save({ off: !on }),
      setProgress: (next: Progress) => save({ progress: next }),
      startAgain: () => save({ off: false, progress: {} }),
    };
  }, [uid, text]);
}
