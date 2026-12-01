import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

export default function ScreenLoading({
  label = "Loading",
  pane = false,
}: {
  label?: string;
  // Fill only the page content area so the sidebar and top bar stay visible.
  pane?: boolean;
}) {
  return (
    <main
      className={
        pane
          ? "flex min-h-[60vh] items-center justify-center"
          : "fixed inset-0 z-50 flex items-center justify-center bg-surface"
      }
    >
      <SegmentedLoadingIndicator label={label} />
    </main>
  );
}
