// Keeps the backend of the end-to-end tests up between runs, for `pnpm test:e2e:fast`: start it once, leave it running, stop it with
// Ctrl+C. It is the API, the Integrations, Notifications and Storage services and the gateway, which a normal run compiles and
// whose databases it recreates every time (the better part of a minute). The web app is not part of it: the tests run against a
// production build (see start-web.mjs), which Playwright starts for each run and which is only built again when the sources changed.
// The backend is compiled when this starts, so restart it after a change to the backend. The databases are recreated at that
// point too, which the tests do not need between runs (each makes its own accounts).

import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { servers } from "./servers.mjs";

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const logDirectory = path.join(frontendDir, "e2e", ".artifacts", "stack-logs");
mkdirSync(logDirectory, { recursive: true });

const backend = servers.filter((server) => server.name !== "web");

const isUp = async (url) => {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(2000) })).status < 500;
  } catch {
    return false;
  }
};

const running = (await Promise.all(backend.map(async (server) => ((await isUp(server.url)) ? server.name : null)))).filter(Boolean);
if (running.length > 0) {
  console.error(`[stack] already up: ${running.join(", ")}. Stop whatever runs on the test ports (5150-5157) first.`);
  process.exit(1);
}

const children = [];
let stopping = false;

function stop(code = 0) {
  stopping = true;
  for (const child of children) {
    if (child.pid === undefined) continue;
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    } else {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        // already gone
      }
    }
  }
  process.exit(code);
}

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

function launch(server) {
  const child = spawn(process.execPath, [server.script], {
    cwd: frontendDir,
    env: { ...process.env, ...server.env },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });
  const logFile = path.join(logDirectory, `${server.name}.log`);
  const log = createWriteStream(logFile);
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  child.on("exit", (code) => {
    if (!stopping) {
      console.error(`[stack] ${server.name} stopped (exit ${code}); see ${logFile}`);
      stop(1);
    }
  });
  children.push(child);
}

const started = Date.now();

async function untilUp(group) {
  const pending = new Set(group.map((server) => server.name));
  while (pending.size > 0) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    for (const server of group) {
      if (pending.has(server.name) && (await isUp(server.url))) {
        pending.delete(server.name);
        console.log(`[stack] ${server.name} is up (${Math.round((Date.now() - started) / 1000)} s)`);
      }
    }
    if (Date.now() - started > 300_000) {
      console.error(`[stack] still waiting for ${[...pending].join(", ")} after 5 minutes; see the logs`);
      stop(1);
    }
  }
}

// The API first: it compiles the projects every service shares, and builds that run at the same time collide on those files.
const [first, ...others] = backend;
console.log(`[stack] starting ${backend.map((server) => server.name).join(", ")} (logs in ${logDirectory})`);
launch(first);
await untilUp([first]);
others.forEach(launch);
await untilUp(others);

console.log('[stack] ready. In another terminal: pnpm test:e2e:fast [e2e/some.spec.ts] [-g "part of a test name"]. Ctrl+C stops it.');
