"use client";

import { useEffect, useState } from "react";

const SEGMENT_COUNT = 10;
const STEP_DURATION_MS = 120;

export default function SegmentedLoadingIndicator({
  label = "Loading",
  segmentSize = 8,
  className = "",
}: {
  label?: string;
  segmentSize?: number;
  className?: string;
}) {
  const [activeSegments, setActiveSegments] = useState(0);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setActiveSegments((current) => (current + 1) % (SEGMENT_COUNT + 1));
    }, STEP_DURATION_MS);

    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <span
      role="status"
      aria-label={label}
      className={`inline-flex items-center ${className}`}
      style={{ gap: segmentSize / 2 }}
    >
      {Array.from({ length: SEGMENT_COUNT }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className="shrink-0 transition-colors duration-100"
          style={{
            width: segmentSize,
            height: segmentSize,
            backgroundColor:
              index < activeSegments ? "var(--logo-color)" : "var(--line)",
          }}
        />
      ))}
    </span>
  );
}
