// Next.js runs this once when the server starts, before it accepts requests.
// If a setting is missing or unsafe, the server stops instead of starting.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { checkBeforeStart } = await import("./server/startup");
    await checkBeforeStart();
  }
}
