import test from "node:test";
import assert from "node:assert/strict";
import { createNexusServer } from "../src/server.js";

const originalFetch = globalThis.fetch;
const envKeys = ["NODE_ENV", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "GEMINI_API_KEY"];
const originalEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));

test("v1 chat requires a valid Supabase session and routes authenticated requests", async () => {
  process.env.NODE_ENV = "test";
  process.env.SUPABASE_URL = "https://supabase.example.test";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  process.env.GEMINI_API_KEY = "test-gemini-key";

  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) {
      const token = new Headers(init?.headers).get("Authorization");
      return token === "Bearer valid-session"
        ? Response.json({ id: "user-123", email: "test@example.com" })
        : Response.json({ message: "Invalid token" }, { status: 401 });
    }
    if (url.includes("generativelanguage.googleapis.com")) {
      return Response.json({
        candidates: [{ content: { parts: [{ text: "Nexus API response" }] } }]
      });
    }
    return originalFetch(input, init);
  };

  const server = createNexusServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const denied = await originalFetch(baseUrl + "/api/v1/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    assert.equal(denied.status, 401);
    assert.equal((await denied.json()).error.code, "AUTH_REQUIRED");

    const accepted = await originalFetch(baseUrl + "/api/v1/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid-session"
      },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    assert.equal(accepted.status, 200);
    const payload = await accepted.json();
    assert.equal(payload.reply, "Nexus API response");
    assert.equal(payload.apiVersion, "v1");
    assert.equal(payload.account.id, "user-123");
  } finally {
    await new Promise(resolve => server.close(resolve));
    globalThis.fetch = originalFetch;
    for (const key of envKeys) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  }
});
