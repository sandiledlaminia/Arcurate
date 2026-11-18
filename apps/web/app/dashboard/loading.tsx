import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

export default function DashboardLoading() {
  return (
    <main className="flex items-center gap-3 p-8 text-sm text-muted">
      <SegmentedLoadingIndicator label="Loading the admin dashboard" />
      <span>Loading...</span>
    </main>
  );
}
