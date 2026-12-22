// A small label on every page, so nobody mistakes a test copy for the real app.
// It shows nothing when the app is live, and never blocks clicks.
export default function EnvironmentLabel() {
  const appEnv = process.env.NEXT_PUBLIC_APP_ENV;
  if (appEnv === "live") return null;
  return (
    <p className="pointer-events-none fixed bottom-2 left-1/2 z-50 -translate-x-1/2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted print:hidden">
      {appEnv === "demo" ? "Demo" : "Local"}: made-up data only
    </p>
  );
}
