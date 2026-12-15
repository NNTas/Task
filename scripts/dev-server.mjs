// Tauri owns this local development server. Repository updates are always manual.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
let stopping = false;

const next = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", "-p", "3001"], {
  cwd: root, stdio: "inherit", windowsHide: false,
});

function stopChild() {
  if (!next.pid || next.exitCode !== null || next.signalCode !== null) return;
  if (process.platform === "win32") {
    // Only stop the child process tree started by this runner, never an arbitrary port owner.
    const result = spawnSync("taskkill.exe", ["/PID", String(next.pid), "/T", "/F"], {
      windowsHide: true, stdio: "ignore", timeout: 5_000,
    });
    if (result.status !== 0) next.kill();
  } else next.kill("SIGTERM");
}

function shutdown() {
  if (stopping) return;
  stopping = true;
  stopChild();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
process.on("SIGHUP", shutdown);
process.on("exit", stopChild);

next.once("error", error => {
  shutdown();
  console.error("[daystack-dev] Unable to start Next.js:", error.message);
  process.exitCode = 1;
});
next.once("exit", (code, signal) => {
  const requested = stopping;
  stopping = true;
  process.exitCode = requested ? 0 : (code ?? (signal ? 1 : 0));
  if (code && !requested) console.error("[daystack-dev] Next.js stopped. If port 3001 is occupied, close the previous development session first.");
});

console.log("[daystack-dev] Local server only. Update manually with git pull.");
