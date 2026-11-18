import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

export default function PortalLoading() {
  return (
    <main className="flex items-center gap-3 p-8 text-sm text-muted">
      <SegmentedLoadingIndicator label="Loading the self-service portal" />
      <span>Loading...</span>
    </main>
  );
}
