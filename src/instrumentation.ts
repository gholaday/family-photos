export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { startScan } = await import("./lib/scan");
  startScan();
  // Pick up files added to the NAS directly (icloudpd, copying by hand).
  setInterval(startScan, 6 * 60 * 60 * 1000).unref();
}
