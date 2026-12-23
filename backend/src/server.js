import { createServer } from "node:http";
import { analyzeSource, analyzeProject } from "./code-analyzer.js";

const PORT = Number(process.env.PORT || 8787);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "http://localhost:5173";
const MAX_BODY_BYTES = 1_000_000;
const MAX_MESSAGES = 30;
const MAX_MESSAGE_CHARS = 20_000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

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

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return "Send between 1 and 30 messages.";
  }
  for (const message of messages) {
    if (!message || !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" || !message.content.trim() ||
        message.content.length > MAX_MESSAGE_CHARS) {
      return "Each message must have a valid role and non-empty text under 20,000 characters.";
    }
  }
  return null;
}

async function generateWithGemini(messages) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const error = new Error("AI provider is not configured. Add GEMINI_API_KEY to the backend environment.");
    error.statusCode = 503;
    error.code = "AI_PROVIDER_NOT_CONFIGURED";
    throw error;
  }

  const contents = messages.map(message => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }]
  }));

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      contents,
      generationConfig: { maxOutputTokens: 2048, temperature: 0.7 }
    }),
    signal: AbortSignal.timeout(45_000)
  });

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const error = new Error(data.error?.message || "The AI provider request failed.");
    error.statusCode = upstream.status === 429 ? 429 : 502;
    error.code = upstream.status === 429 ? "AI_RATE_LIMITED" : "AI_PROVIDER_ERROR";
    throw error;
  }

  const answer = data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || "")
    .join("")
    .trim();
  if (!answer) {
    const error = new Error("The AI provider returned no text. Try again.");
    error.statusCode = 502;
    error.code = "EMPTY_AI_RESPONSE";
    throw error;
  }
  return answer;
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
        version: "0.2.0",
        aiProvider: process.env.GEMINI_API_KEY ? "gemini" : "not_configured",
        model: process.env.GEMINI_API_KEY ? GEMINI_MODEL : null
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/analyze") {
      try {
        const body = await readJson(request);
        const result = analyzeSource({
          code: body.code,
          language: body.language,
          fileName: body.fileName
        });
        sendJson(response, result.ok ? 200 : 400, result);
      } catch (error) {
        sendJson(response, error.statusCode || 400, {
          ok: false,
          error: error.message || "The code could not be analyzed."
        });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/test") {
      try {
        const body = await readJson(request);
        const result = analyzeProject(body.files);
        sendJson(response, result.ok ? 200 : 400, result);
      } catch (error) {
        sendJson(response, error.statusCode || 400, { ok: false, error: error.message || "The project could not be checked." });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/chat") {
      try {
        const body = await readJson(request);
        const validationError = validateMessages(body.messages);
        if (validationError) {
          sendJson(response, 400, {
            error: { code: "INVALID_MESSAGES", message: validationError }
          });
          return;
        }
        const reply = await generateWithGemini(body.messages);
        sendJson(response, 200, { reply, provider: "gemini", model: GEMINI_MODEL });
      } catch (error) {
        sendJson(response, error.statusCode || 500, {
          error: {
            code: error.code || "INVALID_REQUEST",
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
