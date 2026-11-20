import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

export default function ScreenLoading({ label = "Loading" }: { label?: string }) {
  return (
    <main className="fixed inset-0 z-50 flex items-center justify-center bg-surface">
      <SegmentedLoadingIndicator label={label} />
    </main>
  );
}
