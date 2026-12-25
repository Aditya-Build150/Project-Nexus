import test from "node:test";
import assert from "node:assert/strict";
import { callNexusModel } from "./model-provider.js";

const originalFetch = globalThis.fetch;
const originalEnv = {
  url: process.env.NEXUS_MODEL_BASE_URL,
  model: process.env.NEXUS_MODEL_NAME,
  key: process.env.NEXUS_MODEL_API_KEY
};

function mockResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function restoreEnv() {
  for (const [key, value] of [
    ["NEXUS_MODEL_BASE_URL", originalEnv.url],
    ["NEXUS_MODEL_NAME", originalEnv.model],
    ["NEXUS_MODEL_API_KEY", originalEnv.key]
  ]) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test("Nexus reports a clear error when its own model server is not configured", async () => {
  delete process.env.NEXUS_MODEL_BASE_URL;
  await assert.rejects(
    callNexusModel([{ role: "user", content: "Hello" }]),
    error => error.code === "NEXUS_MODEL_NOT_CONFIGURED"
  );
});

test("Nexus sends chat requests to the configured Ollama model", async () => {
  process.env.NEXUS_MODEL_BASE_URL = "http://127.0.0.1:11434";
  process.env.NEXUS_MODEL_NAME = "qwen2.5vl:3b";
  let request;
  globalThis.fetch = async (url, init) => {
    request = { url: String(url), body: JSON.parse(init.body), headers: init.headers };
    return mockResponse(200, {
      model: "qwen2.5vl:3b",
      message: { role: "assistant", content: "Hello from Nexus's model." }
    });
  };

  try {
    const result = await callNexusModel(
      [{ role: "user", content: "Hello" }],
      { temperature: 0.2, maxTokens: 512 },
      "You are Nexus."
    );
    assert.equal(result.text, "Hello from Nexus's model.");
    assert.equal(result.provider, "ollama");
    assert.equal(request.url, "http://127.0.0.1:11434/api/chat");
    assert.equal(request.body.model, "qwen2.5vl:3b");
    assert.equal(request.body.messages[0].role, "system");
    assert.equal(request.body.options.num_predict, 512);
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
});

test("Nexus supports structured JSON generation and image messages", async () => {
  process.env.NEXUS_MODEL_BASE_URL = "http://localhost:11434";
  let requestBody;
  globalThis.fetch = async (_url, init) => {
    requestBody = JSON.parse(init.body);
    return mockResponse(200, {
      model: "vision-model",
      message: { role: "assistant", content: "{\\"files\\":[]}" }
    });
  };
  try {
    const result = await callNexusModel(
      [{ role: "user", content: "Describe this", images: ["aGVsbG8="] }],
      { format: "json", maxTokens: 100 }
    );
    assert.equal(requestBody.format, "json");
    assert.deepEqual(requestBody.messages[0].images, ["aGVsbG8="]);
    assert.equal(result.provider, "ollama");
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
});

test("Nexus rejects insecure remote model-server URLs", async () => {
  process.env.NEXUS_MODEL_BASE_URL = "http://example.com:11434";
  await assert.rejects(
    callNexusModel([{ role: "user", content: "Hello" }]),
    error => error.code === "NEXUS_MODEL_CONFIG_INVALID"
  );
  restoreEnv();
});

test("Nexus returns a useful error when the configured model is missing", async () => {
  process.env.NEXUS_MODEL_BASE_URL = "http://localhost:11434";
  globalThis.fetch = async () => mockResponse(404, { error: "model 'qwen2.5vl:3b' not found" });
  try {
    await assert.rejects(
      callNexusModel([{ role: "user", content: "Hello" }]),
      error => error.code === "NEXUS_MODEL_NOT_FOUND"
    );
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
});
