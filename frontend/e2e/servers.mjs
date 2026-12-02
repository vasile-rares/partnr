// The servers the end-to-end tests need, in one place: playwright.config.ts starts them for a run, e2e/stack.mjs keeps them up
// between runs. Each one is a script of its own that builds what it runs and refuses to touch anything but the test databases.

// Own ports, so the tests never collide with the dev servers (3000 / 5050 / 5051 / 5052 / 5053 / 5054 / 5055 / 5056 / 5057).
export const WEB_PORT = 3100;
export const GATEWAY_PORT = 5150;
export const API_PORT = 5151;
export const API_GRPC_PORT = 5152;
export const INTEGRATIONS_PORT = 5153;
export const INTEGRATIONS_GRPC_PORT = 5154;
export const NOTIFICATIONS_PORT = 5155;
export const STORAGE_PORT = 5156;
export const STORAGE_GRPC_PORT = 5157;

export const servers = [
  {
    // Compiles the API, recreates the test database and runs the API against it.
    name: "api",
    script: "e2e/start-api.mjs",
    url: `http://localhost:${API_PORT}/api/auth/me`, // answers 401 once the API is up, which counts as ready
    env: {
      E2E_API_PORT: String(API_PORT),
      E2E_API_GRPC_PORT: String(API_GRPC_PORT),
      E2E_INTEGRATIONS_GRPC_PORT: String(INTEGRATIONS_GRPC_PORT),
      E2E_STORAGE_GRPC_PORT: String(STORAGE_GRPC_PORT),
    },
  },
  {
    // Google: the connection and the sending of meetings.
    name: "integrations",
    script: "e2e/start-integrations.mjs",
    url: `http://localhost:${INTEGRATIONS_PORT}/health`,
    env: { E2E_INTEGRATIONS_PORT: String(INTEGRATIONS_PORT), E2E_INTEGRATIONS_GRPC_PORT: String(INTEGRATIONS_GRPC_PORT) },
  },
  {
    // The inbox, the notification emails and the live push.
    name: "notifications",
    script: "e2e/start-notifications.mjs",
    url: `http://localhost:${NOTIFICATIONS_PORT}/health`,
    env: { E2E_NOTIFICATIONS_PORT: String(NOTIFICATIONS_PORT) },
  },
  {
    // The bytes of the uploaded files.
    name: "storage",
    script: "e2e/start-storage.mjs",
    url: `http://localhost:${STORAGE_PORT}/health`,
    env: { E2E_STORAGE_PORT: String(STORAGE_PORT), E2E_STORAGE_GRPC_PORT: String(STORAGE_GRPC_PORT) },
  },
  {
    // The only door to the backend, like in the real thing: the web app's /api rewrite points here.
    name: "gateway",
    script: "e2e/start-gateway.mjs",
    url: `http://localhost:${GATEWAY_PORT}/api/auth/me`, // 401 through the proxy: the gateway and the API are both up
    env: {
      E2E_GATEWAY_PORT: String(GATEWAY_PORT),
      E2E_API_PORT: String(API_PORT),
      E2E_API_GRPC_PORT: String(API_GRPC_PORT),
      E2E_INTEGRATIONS_PORT: String(INTEGRATIONS_PORT),
      E2E_NOTIFICATIONS_PORT: String(NOTIFICATIONS_PORT),
    },
  },
  {
    // A production build, like the real thing, reused when nothing changed since the last run. BACKEND_URL is needed at build
    // time too: the /api rewrite is baked in then.
    name: "web",
    script: "e2e/start-web.mjs",
    url: `http://localhost:${WEB_PORT}/login`,
    env: { BACKEND_URL: `http://localhost:${GATEWAY_PORT}`, E2E_WEB_PORT: String(WEB_PORT) },
    quiet: true,
  },
];
