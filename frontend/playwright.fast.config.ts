import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// The same tests against servers that are already up (`pnpm e2e:stack`): nothing is compiled or recreated, so a run is only the
// tests. If a server is not up, Playwright starts it as usual for this run.
export default defineConfig({
  ...base,
  reporter: [["list"]],
  webServer: (Array.isArray(base.webServer) ? base.webServer : []).map((server) => ({ ...server, reuseExistingServer: true })),
});
