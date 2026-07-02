import { execFileSync, spawn } from "node:child_process";
import process from "node:process";

const port = Number(process.env.PLAYWRIGHT_PORT || 3013);
const baseUrl = `http://127.0.0.1:${port}`;
const serverEnv = { ...process.env, PORT: String(port) };

const server = spawn("cmd.exe", ["/c", `set PORT=${port}&& npm.cmd run dev -- --hostname 127.0.0.1`], {
  cwd: process.cwd(),
  env: serverEnv,
  detached: true,
  stdio: "ignore",
  windowsHide: true,
});

server.unref();

try {
  await waitForServer(baseUrl);
  execFileSync(
    "cmd.exe",
    ["/c", "npx playwright test tests/browser/booking-flow.spec.ts"],
    {
      env: { ...process.env, PLAYWRIGHT_BASE_URL: baseUrl },
      stdio: "inherit",
    },
  );
} finally {
  await stopProcessTree(server.pid);
}

async function waitForServer(url) {
  const deadline = Date.now() + 120_000;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok || response.status === 500) {
        return;
      }
    } catch {
      // Keep waiting.
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error(`Server did not start at ${url}`);
}

async function stopProcessTree(pid) {
  if (!pid) {
    return;
  }

  try {
    execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } catch {
    // Ignore shutdown failures.
  }
}
