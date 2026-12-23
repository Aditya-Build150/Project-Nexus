import { createServer } from "node:http";

const PORT = Number(process.env.PORT || 8787);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "http://localhost:5173";
const MAX_BODY_BYTES = 1_000_000;

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

async function readJson(request) {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
  }
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

export function createNexusServer() {
  return createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (origin && origin === ALLOWED_ORIGIN) {
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Vary", "Origin");
    }
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }

    const url = new URL(request.url || "/", "http://localhost");

    if (request.method === "GET" && url.pathname === "/api/health") {
      sendJson(response, 200, {
        ok: true,
        service: "nexus-api",
        version: "0.1.0",
        aiProvider: "not_configured"
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/chat") {
      try {
        const body = await readJson(request);
        if (!Array.isArray(body.messages) || body.messages.length === 0) {
          sendJson(response, 400, {
            error: { code: "INVALID_MESSAGES", message: "Send a non-empty messages array." }
          });
          return;
        }
        sendJson(response, 503, {
          error: {
            code: "AI_PROVIDER_NOT_CONFIGURED",
            message: "The Nexus API is running, but no AI provider is connected yet."
          }
        });
      } catch (error) {
        sendJson(response, error.statusCode || 500, {
          error: {
            code: error.statusCode === 413 ? "BODY_TOO_LARGE" : "INVALID_REQUEST",
            message: error.message || "The request could not be processed."
          }
        });
      }
      return;
    }

    sendJson(response, 404, {
      error: { code: "NOT_FOUND", message: "API route not found." }
    });
  });
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const server = createNexusServer();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Nexus API listening on port ${PORT}`);
  });
}