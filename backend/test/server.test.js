import test from "node:test";
import assert from "node:assert/strict";
import { createNexusServer } from "../src/server.js";

async function withServer(run) {
  const server = createNexusServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test("health endpoint reports API status", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/health");
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.service, "nexus-api");
    assert.ok(["gemini", "not_configured"].includes(body.aiProvider));
  });
});

test("chat endpoint clearly reports missing AI provider", async () => {
  if (process.env.GEMINI_API_KEY) return;
  await withServer(async base => {
    const response = await fetch(base + "/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error.code, "AI_PROVIDER_NOT_CONFIGURED");
  });
});

test("chat endpoint rejects an empty messages array", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [] })
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error.code, "INVALID_MESSAGES");
  });
});

test("project check endpoint returns a static multi-file audit", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/test", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ files: [{ name: "index.html", content: '<html><body><script src="app.js"></script></body></html>' }, { name: "app.js", content: 'console.log("Nexus")' }] })
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.executed, false);
    assert.equal(body.checkedFiles, 2);
  });
});

test("project check endpoint rejects an empty project", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/test", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ files: [] })
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).ok, false);
  });
});

test("build endpoint validates the project description before calling a provider", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/build", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "   ", kind: "website" })
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error.code, "INVALID_BUILD_PROMPT");
  });
});

test("build endpoint rejects unsupported project types", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/build", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "A small app", kind: "unknown" })
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error.code, "INVALID_BUILD_KIND");
  });
});

test("build endpoint reports missing provider configuration", async () => {
  if (process.env.GEMINI_API_KEY) return;
  await withServer(async base => {
    const response = await fetch(base + "/api/build", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "A small study planner", kind: "website" })
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error.code, "AI_PROVIDER_NOT_CONFIGURED");
  });
});

test("build endpoint returns validated files from the AI provider", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://generativelanguage.googleapis.com/")) {
      const project = { files: [
        { name: "index.html", content: "<!doctype html><html><body><h1>Study planner</h1></body></html>" },
        { name: "styles.css", content: "body { font-family: sans-serif; }" },
        { name: "app.js", content: "console.log('ready');" }
      ] };
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(project) }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return originalFetch(input, init);
  };
  try {
    await withServer(async base => {
      const response = await fetch(base + "/api/build", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Create a simple study planner", kind: "website" })
      });
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.ok, true);
      assert.equal(body.executed, false);
      assert.deepEqual(body.files.map(file => file.name), ["index.html", "styles.css", "app.js"]);
      assert.deepEqual(body.files.map(file => file.language), ["HTML", "CSS", "JavaScript"]);
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test("build endpoint rejects unsafe or malformed AI file names", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://generativelanguage.googleapis.com/")) {
      const project = { files: [{ name: "../index.html", content: "<h1>Unsafe path</h1>" }] };
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(project) }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return originalFetch(input, init);
  };
  try {
    await withServer(async base => {
      const response = await fetch(base + "/api/build", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Create a website", kind: "website" })
      });
      const body = await response.json();
      assert.equal(response.status, 502);
      assert.equal(body.error.code, "INVALID_BUILD_FILE");
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test("health endpoint exposes accurate Project Nexus identity and capability flags", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/health");
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.product, "Project Nexus");
    assert.equal(body.creator, "Aditya Anmol");
    assert.equal(body.capabilities.liveResearch, false);
    assert.equal(body.capabilities.isolatedExecution, false);
  });
});

test("time endpoint returns the requested timezone and a valid timestamp", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/time?timezone=Asia%2FKolkata");
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.timeZone, "Asia/Kolkata");
    assert.ok(Number.isFinite(Date.parse(body.iso)));
    assert.match(body.formatted, /\\d{4}/);
  });
});

test("time endpoint safely falls back for an invalid timezone", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/time?timezone=Not%2FAZone");
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.timeZone, "Asia/Kolkata");
  });
});

test("chat request sends product identity and live capability limits as system instructions", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key";
  let captured;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://generativelanguage.googleapis.com/")) {
      captured = JSON.parse(init.body);
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Aditya Anmol created Project Nexus." }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return originalFetch(input, init);
  };
  try {
    await withServer(async base => {
      const response = await fetch(base + "/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "Who created Nexus?" }], timeZone: "Asia/Kolkata" })
      });
      assert.equal(response.status, 200);
      assert.match(captured.systemInstruction.parts[0].text, /created by Aditya Anmol/);
      assert.match(captured.systemInstruction.parts[0].text, /does not currently perform live web search/);
      assert.ok(captured.systemInstruction.parts[0].text.includes("Asia/Kolkata"));
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});
