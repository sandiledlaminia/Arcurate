"use client";

import { useMe } from "@/hooks/useApi";

// Shown on every page of a training company, so nobody enters real people.
export default function TrainingBanner() {
  const isTraining = useMe().data?.company.isTraining;
  if (!isTraining) return null;
  return (
    <p role="status" className="gutter border-b border-[#a16207] bg-[#fde047] py-2 text-sm text-[#1c1917] print:hidden">
      <strong>Training company.</strong> Use made-up people only. Payslips are marked as training.
    </p>
  );
}
