import type { ReactNode } from "react";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

// The text of a button. While the button works, only the loading indicator
// shows. The hidden text keeps its space, so the button does not change size.
export default function BusyLabel({ busy, label, children }: {
  busy: boolean;
  label: string; // read aloud by screen readers while busy
  children: ReactNode;
}) {
  return (
    <span className="inline-grid place-items-center">
      <span className={`col-start-1 row-start-1 ${busy ? "invisible" : ""}`}>{children}</span>
      {busy && <SegmentedLoadingIndicator label={label} segmentSize={3} className="col-start-1 row-start-1" />}
    </span>
  );
}
