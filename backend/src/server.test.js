import test from "node:test";
import assert from "node:assert/strict";
import { callGemini } from "./server.js";

const originalFetch = globalThis.fetch;
const originalKey = process.env.GEMINI_API_KEY;

function response(status, payload, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json", ...headers }
  });
}

test("Gemini retries a temporary 503 and returns the successful answer", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) return response(503, { error: { message: "Temporarily overloaded" } }, { "retry-after": "0" });
    return response(200, { candidates: [{ content: { parts: [{ text: "Hello from Gemini" }] } }] });
  };

  try {
    const answer = await callGemini([{ role: "user", parts: [{ text: "Hello" }] }]);
    assert.equal(answer.text, "Hello from Gemini");
    assert.equal(answer.model, "gemini-3.8-flash");
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test("Gemini switches to the Flash-Lite fallback after primary model overload", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  const requestedModels = [];
  globalThis.fetch = async url => {
    requestedModels.push(String(url));
    if (requestedModels.length <= 2) {
      return response(503, { error: { message: "Primary model overloaded" } }, { "retry-after": "0" });
    }
    return response(200, { candidates: [{ content: { parts: [{ text: "Fallback answer" }] } }] });
  };

  try {
    const result = await callGemini([{ role: "user", parts: [{ text: "Hello" }] }]);
    assert.equal(result.text, "Fallback answer");
    assert.equal(result.model, "gemini-3.5-flash-lite");
    assert.equal(requestedModels.length, 3);
    assert.match(requestedModels[2], /gemini-3\.5-flash-lite/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test("Gemini does not retry a non-retryable 400 response", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return response(400, { error: { message: "Invalid request" } });
  };

  try {
    await assert.rejects(
      callGemini([{ role: "user", parts: [{ text: "Hello" }] }]),
      error => error.code === "AI_PROVIDER_ERROR" && error.statusCode === 502
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});
