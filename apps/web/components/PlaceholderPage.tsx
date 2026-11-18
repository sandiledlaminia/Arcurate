import { Card } from "@/components/ui";

export default function PlaceholderPage({
  description,
}: {
  description: string;
}) {
  return (
    <main className="max-w-5xl">
      <p className="mb-2 text-sm text-muted">Company workspace</p>
      <p className="mt-2 text-sm text-muted">{description}</p>
      <Card className="mt-6">
        <h2 className="text-lg font-semibold">Coming soon</h2>
        <p className="mt-2 text-sm text-muted">
          This section is not available yet. It will appear here when it is
          ready.
        </p>
      </Card>
    </main>
  );
}
