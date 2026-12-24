import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui";

// For a page that is in the menu but not built yet.
export default function PlaceholderPage({ icon: Icon, title, description }: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <main className="page">
      <Card className="flex flex-1 flex-col items-center justify-center py-16 text-center">
        <Icon size={32} className="text-muted" aria-hidden="true" />
        <h2 className="mt-4 text-lg font-semibold">{title} is coming soon</h2>
        <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
      </Card>
    </main>
  );
}
