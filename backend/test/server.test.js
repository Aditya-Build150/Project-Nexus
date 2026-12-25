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
    assert.ok(["ollama", "not_configured"].includes(body.aiProvider));
    assert.equal(body.capabilities.academicResearch, true);
  });
});

test("chat endpoint clearly reports missing AI provider", async () => {
  if (process.env.NEXUS_MODEL_BASE_URL) return;
  await withServer(async base => {
    const response = await fetch(base + "/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error.code, "NEXUS_MODEL_NOT_CONFIGURED");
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

test("project check endpoint rejects parent-directory file paths", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/test", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ files: [{ name: "../outside.js", content: "console.log('no')" }] })
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.match(body.error, /safe relative path/);
  });
});

test("project check endpoint rejects duplicate paths ignoring case", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/test", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ files: [{ name: "App.js", content: "console.log(1);" }, { name: "app.js", content: "console.log(2);" }] })
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.match(body.error, /Duplicate project file/);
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
  if (process.env.NEXUS_MODEL_BASE_URL) return;
  await withServer(async base => {
    const response = await fetch(base + "/api/build", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "A small study planner", kind: "website" })
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error.code, "NEXUS_MODEL_NOT_CONFIGURED");
  });
});

test("build endpoint returns validated files from the AI provider", async () => {
  const originalFetch = globalThis.fetch;
  const originalBaseUrl = process.env.NEXUS_MODEL_BASE_URL;
  const originalModel = process.env.NEXUS_MODEL_NAME;
  process.env.NEXUS_MODEL_BASE_URL = "http://127.0.0.1:11434";
  process.env.NEXUS_MODEL_NAME = "qwen2.5vl:3b";
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("http://127.0.0.1:11434/api/chat")) {
      const project = { files: [
        { name: "index.html", content: "<!doctype html><html><body><h1>Study planner</h1></body></html>" },
        { name: "styles.css", content: "body { font-family: sans-serif; }" },
        { name: "app.js", content: "console.log('ready');" }
      ] };
      return new Response(JSON.stringify({ model: "qwen2.5vl:3b", message: { role: "assistant", content: JSON.stringify(project) } }), { status: 200, headers: { "Content-Type": "application/json" } });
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
    if (originalBaseUrl === undefined) delete process.env.NEXUS_MODEL_BASE_URL;
    else process.env.NEXUS_MODEL_BASE_URL = originalBaseUrl;
    if (originalModel === undefined) delete process.env.NEXUS_MODEL_NAME;
    else process.env.NEXUS_MODEL_NAME = originalModel;
  }
});

test("build endpoint rejects unsafe or malformed AI file names", async () => {
  const originalFetch = globalThis.fetch;
  const originalBaseUrl = process.env.NEXUS_MODEL_BASE_URL;
  const originalModel = process.env.NEXUS_MODEL_NAME;
  process.env.NEXUS_MODEL_BASE_URL = "http://127.0.0.1:11434";
  process.env.NEXUS_MODEL_NAME = "qwen2.5vl:3b";
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("http://127.0.0.1:11434/api/chat")) {
      const project = { files: [{ name: "../index.html", content: "<h1>Unsafe path</h1>" }] };
      return new Response(JSON.stringify({ model: "qwen2.5vl:3b", message: { role: "assistant", content: JSON.stringify(project) } }), { status: 200, headers: { "Content-Type": "application/json" } });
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
    if (originalBaseUrl === undefined) delete process.env.NEXUS_MODEL_BASE_URL;
    else process.env.NEXUS_MODEL_BASE_URL = originalBaseUrl;
    if (originalModel === undefined) delete process.env.NEXUS_MODEL_NAME;
    else process.env.NEXUS_MODEL_NAME = originalModel;
  }
});

test("health endpoint exposes accurate Project Nexus identity and capability flags", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/health");
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.product, "Project Nexus");
    assert.equal(body.creator, "Aditya Anmol");
    assert.equal(body.capabilities.liveResearch, true);
    assert.equal(body.capabilities.isolatedExecution, false);
    assert.equal(body.capabilities.browserSandbox, true);
    assert.equal(body.capabilities.pwaInstallable, true);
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
    assert.ok(body.formatted.length > 0);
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
  const originalBaseUrl = process.env.NEXUS_MODEL_BASE_URL;
  const originalModel = process.env.NEXUS_MODEL_NAME;
  process.env.NEXUS_MODEL_BASE_URL = "http://127.0.0.1:11434";
  process.env.NEXUS_MODEL_NAME = "qwen2.5vl:3b";
  let captured;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("http://127.0.0.1:11434/api/chat")) {
      captured = JSON.parse(init.body);
      return new Response(JSON.stringify({ model: "qwen2.5vl:3b", message: { role: "assistant", content: "Aditya Anmol created Project Nexus." } }), { status: 200, headers: { "Content-Type": "application/json" } });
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
      assert.match(captured.messages[0].content, /created by Aditya Anmol/);
      assert.ok(captured.messages[0].content.includes("Research workspace that searches recent GDELT news records"));
      assert.ok(captured.messages[0].content.includes("browser-side sandboxed HTML/JavaScript runner"));
      assert.ok(captured.messages[0].content.includes("not a full web crawler"));
      assert.ok(captured.messages[0].content.includes("Asia/Kolkata"));
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBaseUrl === undefined) delete process.env.NEXUS_MODEL_BASE_URL;
    else process.env.NEXUS_MODEL_BASE_URL = originalBaseUrl;
    if (originalModel === undefined) delete process.env.NEXUS_MODEL_NAME;
    else process.env.NEXUS_MODEL_NAME = originalModel;
  }
});


test("weather endpoint geocodes a city and returns current conditions", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.hostname === "geocoding-api.open-meteo.com") {
      return new Response(JSON.stringify({ results: [{ name: "Mumbai", admin1: "Maharashtra", country: "India", latitude: 19.07, longitude: 72.87, timezone: "Asia/Kolkata" }] }), { status: 200 });
    }
    if (url.hostname === "api.open-meteo.com") {
      return new Response(JSON.stringify({ timezone: "Asia/Kolkata", current: { time: "2026-12-24T13:00", temperature_2m: 29, apparent_temperature: 32, relative_humidity_2m: 70, precipitation: 0, weather_code: 2, wind_speed_10m: 12 } }), { status: 200 });
    }
    return originalFetch(input);
  };
  try {
    await withServer(async base => {
      const response = await fetch(base + "/api/weather?city=Mumbai");
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.city, "Mumbai");
      assert.equal(body.country, "India");
      assert.equal(body.temperatureC, 29);
      assert.equal(body.conditions, "Partly cloudy");
      assert.equal(body.source, "Open-Meteo");
      assert.equal(body.sourceUrl, "https://open-meteo.com/");
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("weather endpoint requires a city", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/weather");
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error.code, "CITY_REQUIRED");
  });
});

test("news endpoint returns recent article links from the provider", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.hostname === "api.gdeltproject.org") {
      assert.equal(url.searchParams.get("mode"), "artlist");
      assert.equal(url.searchParams.get("timespan"), "1day");
      return new Response(JSON.stringify({ articles: [
        { title: "Mumbai civic update", url: "https://news.example/mumbai", domain: "news.example", seendate: "20261224T070000Z", language: "English" }
      ] }), { status: 200 });
    }
    return originalFetch(input);
  };
  try {
    await withServer(async base => {
      const response = await fetch(base + "/api/news?q=Mumbai");
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.query, "Mumbai");
      assert.equal(body.articles.length, 1);
      assert.equal(body.articles[0].title, "Mumbai civic update");
      assert.equal(body.articles[0].url, "https://news.example/mumbai");
      assert.equal(body.source, "GDELT");
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("news endpoint falls back to Google News RSS when GDELT is unavailable", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.hostname === "api.gdeltproject.org") throw new Error("simulated GDELT timeout");
    if (url.hostname === "news.google.com") {
      return new Response(`<rss><channel><item><title>Fallback &amp; source test</title><link>https://news.google.com/rss/articles/example</link><pubDate>Thu, 24 Dec 2026 10:00:00 GMT</pubDate><source url="https://example.com">Example Publisher</source></item></channel></rss>`, {
        status: 200, headers: { "Content-Type": "application/rss+xml" }
      });
    }
    return originalFetch(input);
  };
  try {
    await withServer(async base => {
      const response = await fetch(base + "/api/news?q=technology");
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.source, "Google News RSS fallback");
      assert.equal(body.articles[0].title, "Fallback & source test");
      assert.equal(body.articles[0].source, "Example Publisher");
      assert.equal(body.articles[0].url, "https://news.google.com/rss/articles/example");
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("academic endpoint returns parsed arXiv paper records", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.hostname === "export.arxiv.org") {
      return new Response('<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>https://arxiv.org/abs/2601.12345</id><title>AI &amp; Learning Systems</title><summary>A concise abstract about learning systems.</summary><published>2026-12-20T12:00:00Z</published><author><name>Example Author</name></author></entry></feed>', {
        status: 200, headers: { "Content-Type": "application/atom+xml" }
      });
    }
    return originalFetch(input);
  };
  try {
    await withServer(async base => {
      const response = await fetch(base + "/api/academic?q=learning");
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.source, "arXiv API");
      assert.equal(body.articles[0].title, "AI & Learning Systems");
      assert.equal(body.articles[0].abstract, "A concise abstract about learning systems.");
      assert.deepEqual(body.articles[0].authors, ["Example Author"]);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("academic endpoint requires a query", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/academic");
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error.code, "ACADEMIC_QUERY_REQUIRED");
  });
});

test("news endpoint requires a query", async () => {
  await withServer(async base => {
    const response = await fetch(base + "/api/news");
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error.code, "NEWS_QUERY_REQUIRED");
  });
});

test("chat detects Mumbai news requests and injects retrieved article context", async () => {
  const originalFetch = globalThis.fetch;
  const originalBaseUrl = process.env.NEXUS_MODEL_BASE_URL;
  const originalModel = process.env.NEXUS_MODEL_NAME;
  process.env.NEXUS_MODEL_BASE_URL = "http://127.0.0.1:11434";
  process.env.NEXUS_MODEL_NAME = "qwen2.5vl:3b";
  let captured;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === "api.gdeltproject.org") {
      assert.match(url.searchParams.get("query"), /Mumbai/i);
      return new Response(JSON.stringify({ articles: [
        { title: "Mumbai local news item", url: "https://news.example/item", domain: "news.example", seendate: "20261224T070000Z" }
      ] }), { status: 200 });
    }
    if (url.hostname === "127.0.0.1" && url.port === "11434") {
      captured = JSON.parse(init.body);
      return new Response(JSON.stringify({ model: "qwen2.5vl:3b", message: { role: "assistant", content: "I found a recent Mumbai article." } }), { status: 200 });
    }
    return originalFetch(input, init);
  };
  try {
    await withServer(async base => {
      const response = await fetch(base + "/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "What is the latest news of Mumbai?" }], timeZone: "Asia/Kolkata" })
      });
      assert.equal(response.status, 200);
      assert.match(captured.messages[0].content, /Mumbai local news item/);
      assert.ok(captured.messages[0].content.includes("https://news.example/item"));
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBaseUrl === undefined) delete process.env.NEXUS_MODEL_BASE_URL;
    else process.env.NEXUS_MODEL_BASE_URL = originalBaseUrl;
    if (originalModel === undefined) delete process.env.NEXUS_MODEL_NAME;
    else process.env.NEXUS_MODEL_NAME = originalModel;
  }
});
