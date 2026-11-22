export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startScheduler } = await import("./lib/engine/scheduler");
    startScheduler();
    if (process.env.NODE_ENV === "production" && !process.env.NORTHSTAR_ACCESS_PASSWORD) console.log("[northstar] note: no NORTHSTAR_ACCESS_PASSWORD set, so this instance is open to anyone with the URL (fine for a fictional demo; set it to add a login).");
  }
}
