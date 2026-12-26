"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/Providers";
import { afterClick, pickTip, type Guide, type Tip } from "@/domain/tips/tips";
import { useTips } from "@/hooks/useTips";

const LOOK_AGAIN_MS = 250;
const WIDTH = 300;
const HEIGHT = 170; // about how tall a tip gets
const GAP = 12;

type Box = { left: number; top: number; right: number; bottom: number; inMenu: boolean };
type View = Tip & { box: Box; openMenuFirst: boolean };

// The first button with this name that someone could click right now: on the
// screen, and not underneath a dialog or a menu.
function findTarget(name: string): Element | undefined {
  return [...document.querySelectorAll(`[data-tip="${name}"]`)].find((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    if (width === 0) return false;
    const onTop = document.elementFromPoint(left + width / 2, top + height / 2);
    return onTop !== null && (element.contains(onTop) || onTop.closest("[data-tip-bubble]") !== null);
  });
}

// On a phone the menu is closed, so point at the button that opens it.
const findPlace = (name: string) => findTarget(name) ?? (name.startsWith("nav:") ? findTarget("open-menu") : undefined);

// Beside the target, on a side with room, so that it never covers the target.
function placeBubble({ left, top, right, bottom, inMenu }: Box): CSSProperties {
  const { innerWidth, innerHeight } = window;
  const width = Math.min(WIDTH, innerWidth - 2 * GAP);
  const across = Math.max(GAP, Math.min(left, innerWidth - width - GAP));
  const down = Math.max(GAP, Math.min(top, innerHeight - HEIGHT - GAP));
  const fitsRight = innerWidth - right > width + 2 * GAP;
  if (inMenu && fitsRight) return { width, left: right + GAP, top: down };
  if (innerHeight - bottom > HEIGHT + GAP) return { width, left: across, top: bottom + GAP };
  if (fitsRight) return { width, left: right + GAP, top: down };
  if (left > width + 2 * GAP) return { width, left: left - width - GAP, top: down };
  return { width, left: across, bottom: innerHeight - top + GAP };
}

// Shows one small tip at a time, next to the button it is about. It never
// blocks the page: doing the step moves the tip on.
export default function Tips({ guides, home, howToTurnOn }: {
  guides: Guide[];
  home: string; // the page that points at the menu
  howToTurnOn: string;
}) {
  const atHome = usePathname() === home;
  const { on, progress, turn, setProgress } = useTips(useSession().uid);
  const [view, setView] = useState<View | null>(null);
  const [justTurnedOff, setJustTurnedOff] = useState(false);

  useEffect(() => {
    if (!on) return;
    let last = "";
    // Looks at the page itself, so screens need nothing more than a data-tip name.
    function look() {
      const tip = pickTip(guides, progress, (name) => findPlace(name) !== undefined, atHome);
      const name = tip?.guide.steps[tip.index].target;
      const element = name === undefined ? undefined : findPlace(name);
      let next: View | null = null;
      if (tip && element) {
        const { left, top, right, bottom } = element.getBoundingClientRect();
        next = {
          ...tip,
          openMenuFirst: element.getAttribute("data-tip") !== name,
          box: { left, top, right, bottom, inMenu: element.closest("aside") !== null },
        };
      }
      const now = JSON.stringify(next);
      if (now !== last) setView(next);
      last = now;
    }
    function onClick(event: MouseEvent) {
      const element = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
      if (!element) return;
      // A form with something missing is not sent, so the step is not done yet.
      if (element instanceof HTMLButtonElement && element.type === "submit" && element.form?.checkValidity() === false) return;
      const next = afterClick(guides, progress, element.getAttribute("data-tip")!);
      if (JSON.stringify(next) !== JSON.stringify(progress)) setProgress(next);
    }
    const timer = window.setInterval(look, LOOK_AGAIN_MS);
    window.addEventListener("scroll", look, { capture: true, passive: true });
    window.addEventListener("resize", look);
    document.addEventListener("click", onClick, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("scroll", look, { capture: true });
      window.removeEventListener("resize", look);
      document.removeEventListener("click", onClick, true);
      setView(null);
    };
  }, [on, guides, progress, atHome, setProgress]);

  const quiet = "square text-muted underline underline-offset-2 hover:text-[var(--text)]";
  const bubble = "motion-pop ui-panel fixed z-[60] border border-line bg-surface p-4 text-sm text-main shadow-lg print:hidden";

  if (!on) {
    return justTurnedOff && (
      <div data-tip-bubble role="status" className={`${bubble} bottom-4 right-4 max-w-[calc(100vw-2rem)]`}>
        <p>Tips are off. {howToTurnOn}</p>
        <button type="button" className={`mt-3 ${quiet}`} onClick={() => setJustTurnedOff(false)}>Close</button>
      </div>
    );
  }
  if (!view) return null;

  const { guide, index, hasNext, box, openMenuFirst } = view;
  const isLast = index === guide.steps.length - 1;
  return (
    <>
      <div
        aria-hidden="true"
        className="motion-fade rounded pointer-events-none fixed z-[60] border-2 border-accent print:hidden"
        style={{ left: box.left - 4, top: box.top - 4, width: box.right - box.left + 8, height: box.bottom - box.top + 8 }}
      />
      <div key={`${guide.id} ${index}`} data-tip-bubble role="status" className={bubble} style={placeBubble(box)}>
        <p className="flex items-baseline justify-between gap-3">
          <span className="font-semibold">{guide.title}</span>
          <span className="shrink-0 text-xs text-muted">{index + 1} of {guide.steps.length}</span>
        </p>
        <p className="mt-1.5">{openMenuFirst && "Open the menu first. "}{guide.steps[index].text}</p>
        <div className="mt-3 flex items-center gap-4">
          <button
            type="button"
            className={hasNext || isLast ? "square font-medium underline underline-offset-2" : quiet}
            onClick={() => setProgress({ ...progress, [guide.id]: hasNext ? index + 1 : guide.steps.length })}
          >
            {hasNext ? "Next" : isLast ? "Got it" : "Skip this guide"}
          </button>
          <button type="button" className={`ml-auto ${quiet}`} onClick={() => { turn(false); setJustTurnedOff(true); }}>
            Turn off tips
          </button>
        </div>
      </div>
    </>
  );
}
