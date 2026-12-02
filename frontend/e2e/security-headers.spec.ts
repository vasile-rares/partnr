import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { createAccount, createWorkspace, signInAt } from "./helpers";

const nonceOf = (policy: string) => /'nonce-([^']+)'/.exec(policy)?.[1];

for (const path of ["/login", "/forgot-password"]) {
  test(`${path} carries the security headers`, async ({ request }) => {
    const headers = (await request.get(path, { maxRedirects: 0 })).headers();

    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["strict-transport-security"]).toContain("max-age=");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-powered-by"]).toBeUndefined();
  });
}

test("scripts run only with the nonce of the request, and it changes every time", async ({ request }) => {
  const first = (await request.get("/login")).headers()["content-security-policy"];
  const second = (await request.get("/login")).headers()["content-security-policy"];

  expect(first).toContain("frame-ancestors 'none'");
  expect(first).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'(;|$)/);
  expect(nonceOf(first)).toBeTruthy();
  expect(nonceOf(second)).not.toBe(nonceOf(first));
});

// Next's headers do not reach what it proxies: this one is the gateway's.
test("an API answer is marked nosniff", async ({ request }) => {
  const response = await request.get("/api/auth/me", { maxRedirects: 0 });

  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
});

async function addClient(request: APIRequestContext, workspaceId: string): Promise<{ id: string }> {
  const response = await request.post(`/api/workspaces/${workspaceId}/clients`, { data: { name: "Elena Client", email: `client-${randomUUID()}@example.com` } });
  expect(response.status()).toBe(201);
  return response.json();
}

test("the main pages load without the browser blocking anything", async ({ page, request }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) {
      violations.push(message.text());
    }
  });

  const user = await createAccount(request);
  const workspace = await createWorkspace(request, "Studio");
  const client = await addClient(request, workspace.id);
  const project = await (await request.post(`/api/workspaces/${workspace.id}/projects`, { data: { clientId: client.id, name: "Website" } })).json();

  await page.goto("/login");
  await signInAt(page, user, `/w/${workspace.id}`);
  const base = `/w/${workspace.id}`;
  for (const path of [base, `${base}/projects`, `${base}/projects/${project.id}`, `${base}/clients`, `${base}/calendar`, `${base}/team`, "/account"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
  }

  expect(violations).toEqual([]);
});
