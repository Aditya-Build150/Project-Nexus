const DEFAULT_MODEL = "qwen2.5vl:3b";
const REQUEST_TIMEOUT_MS = 60_000;

export function getNexusModelConfig() {
  const baseUrl = (process.env.NEXUS_MODEL_BASE_URL || "").trim().replace(/\/+$/, "");
  const model = (process.env.NEXUS_MODEL_NAME || DEFAULT_MODEL).trim();
  return { configured: Boolean(baseUrl), baseUrl, model };
}

function providerError(message, statusCode = 503, code = "NEXUS_MODEL_UNAVAILABLE") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function validateEndpoint(baseUrl) {
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw providerError("NEXUS_MODEL_BASE_URL must be a valid model-server URL.", 503, "NEXUS_MODEL_CONFIG_INVALID");
  }
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
  if (!["http:", "https:"].includes(parsed.protocol) || (!localHost && parsed.protocol !== "https:") ||
      parsed.username || parsed.password) {
    throw providerError("Use HTTPS for a remote model server. HTTP is allowed only for localhost.", 503, "NEXUS_MODEL_CONFIG_INVALID");
  }
}

export async function callNexusModel(messages, options = {}, systemInstruction = null) {
  const config = getNexusModelConfig();
  if (!config.configured) {
    throw providerError(
      "Nexus's own model server is not connected. Configure NEXUS_MODEL_BASE_URL and NEXUS_MODEL_NAME for your Ollama server.",
      503,
      "NEXUS_MODEL_NOT_CONFIGURED"
    );
  }
  validateEndpoint(config.baseUrl);
  if (!Array.isArray(messages) || !messages.length) {
    throw providerError("The model request contains no messages.", 400, "INVALID_MODEL_MESSAGES");
  }

  const normalized = messages.map(message => {
    if (!message || !["user", "assistant", "system"].includes(message.role) || typeof message.content !== "string") {
      throw providerError("A model message has an invalid role or content.", 400, "INVALID_MODEL_MESSAGES");
    }
    return {
      role: message.role === "assistant" ? "assistant" : message.role,
      content: message.content,
      ...(Array.isArray(message.images) && message.images.length ? { images: message.images } : {})
    };
  });
  if (systemInstruction) normalized.unshift({ role: "system", content: systemInstruction });

  const payload = {
    model: config.model,
    messages: normalized,
    stream: false,
    keep_alive: "5m",
    options: {
      temperature: Number.isFinite(options.temperature) ? options.temperature : 0.7,
      num_predict: Number.isFinite(options.maxTokens) ? Math.max(1, Math.min(options.maxTokens, 8192)) : 2048
    },
    ...(options.format === "json" ? { format: "json" } : {})
  };

  const headers = { "Content-Type": "application/json", "Accept": "application/json" };
  if (process.env.NEXUS_MODEL_API_KEY) headers.Authorization = "Bearer " + process.env.NEXUS_MODEL_API_KEY;

  let response;
  try {
    response = await fetch(config.baseUrl + "/api/chat", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw providerError("The Nexus model server timed out. Check its load and try again.", 504, "NEXUS_MODEL_TIMEOUT");
    }
    throw providerError("Could not reach the Nexus model server. Check its URL and availability.", 503, "NEXUS_MODEL_UNREACHABLE");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data.error === "string" ? data.error : "The Nexus model server rejected the request.";
    throw providerError(message.slice(0, 500), response.status === 429 ? 429 : 503,
      response.status === 404 ? "NEXUS_MODEL_NOT_FOUND" : "NEXUS_MODEL_REQUEST_FAILED");
  }

  const answer = data.message?.content;
  if (typeof answer !== "string" || !answer.trim()) {
    throw providerError("The Nexus model returned an empty response.", 502, "NEXUS_MODEL_EMPTY_RESPONSE");
  }
  return { text: answer.trim(), model: data.model || config.model, provider: "ollama" };
}
