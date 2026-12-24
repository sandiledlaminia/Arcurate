import { useEffect } from "react";

// Asks before leaving a page that has unsaved changes: when closing the tab,
// and when following a link to another page of the app.
export function useUnsavedWarning(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;

    function onClose(event: BeforeUnloadEvent) {
      event.preventDefault(); // the browser shows its own question
    }
    function onClick(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || link.getAttribute("target") === "_blank") return;
      if (!window.confirm("You have unsaved changes. Leave without saving them?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener("beforeunload", onClose);
    document.addEventListener("click", onClick, true); // "true": before the link itself reacts
    return () => {
      window.removeEventListener("beforeunload", onClose);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved]);
}
