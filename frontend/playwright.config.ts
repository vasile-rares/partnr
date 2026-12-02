import { defineConfig, devices } from "@playwright/test";
import { servers, WEB_PORT } from "./e2e/servers.mjs";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"], ["html", { open: "never" }]],

  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
  },

  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],

  // Every run starts its own servers from scratch (compiled, databases recreated): `pnpm test:e2e`. For a quick loop while
  // working, `pnpm e2e:stack` keeps them up and `pnpm test:e2e:fast` uses them (playwright.fast.config.ts).
  webServer: servers.map(({ script, url, env, quiet }) => ({
    command: `node ${script}`,
    url,
    env,
    reuseExistingServer: false,
    timeout: 240_000,
    ...(quiet ? {} : { stdout: "pipe" as const, stderr: "pipe" as const }),
  })),
});
