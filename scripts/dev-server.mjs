// Tauri's beforeDevCommand owns this process. No startup registration or background service.
import { spawn, spawnSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { syncRepository } from "./dev-sync.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const exec = promisify(execFile);
const intervalMs = 30_000;
let stopping = false;
let busy = false;
let previousNotice = "";
let interval;

async function git(args) {
  const { stdout } = await exec("git", args, {
    cwd: root, windowsHide: true, timeout: 20_000, maxBuffer: 2 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
  return stdout;
}

function notify(message) {
  if (message === previousNotice) return;
  previousNotice = message;
  console.log("[dev-sync] " + message);
}

async function checkUpdates() {
  if (busy || stopping) return;
  busy = true;
  try {
    const result = await syncRepository(git, () => !stopping);
    if (stopping) return;
    switch (result.kind) {
      case "updated": notify("Updated to " + result.target.slice(0, 8) + ". Next.js will refresh."); break;
      case "current": previousNotice = ""; break;
      case "dirty": notify("Paused: local changes exist. Commit or stash them before syncing."); break;
      case "wrong-branch": notify("Paused: switch to local-tauri to enable sync."); break;
      case "wrong-remote": notify("Paused: origin is not NNTas/Task."); break;
      case "non-fast-forward": notify("Paused: local and remote history require manual reconciliation."); break;
      case "manual": notify("Manual update required (stop the app, pull, then restart): " + result.paths.join(", ")); break;
      case "changed-during-check": notify("Paused: local files or branch changed while checking."); break;
    }
  } catch (error) {
    if (!stopping) notify("Update check failed; will retry: " + String(error.message || error).split("\n")[0]);
  } finally {
    busy = false;
  }
}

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
  clearInterval(interval);
  stopChild();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
process.on("SIGHUP", shutdown);
process.on("exit", stopChild);

next.once("error", error => {
  shutdown();
  console.error("[dev-sync] Unable to start Next.js:", error.message);
  process.exitCode = 1;
});
next.once("exit", (code, signal) => {
  const requested = stopping;
  stopping = true;
  clearInterval(interval);
  process.exitCode = requested ? 0 : (code ?? (signal ? 1 : 0));
  if (code && !requested) console.error("[dev-sync] Next.js stopped. If port 3001 is occupied, close the previous development session first.");
});

if (process.env.TODO_AUTO_UPDATE === "0") {
  console.log("[dev-sync] Automatic update disabled for this session.");
} else {
  console.log("[dev-sync] Checking local-tauri every 30 seconds. Only clean, fast-forward frontend updates are applied.");
  interval = setInterval(() => void checkUpdates(), intervalMs);
}
