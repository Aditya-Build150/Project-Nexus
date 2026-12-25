# Nexus API

Self-hosted model backend for Project Nexus. It uses Node.js built-in modules and an Ollama-compatible model server.

## Requirements
- Node.js 22 or newer
- Ollama installed on the machine that runs the model
- A model pulled into Ollama (starter option: `ollama pull qwen2.5vl:3b`)

## Run locally
1. Install and start Ollama.
2. Pull the starter model: `ollama pull qwen2.5vl:3b`.
3. Copy `.env.example` to `.env`.
4. Keep `NEXUS_MODEL_BASE_URL=http://127.0.0.1:11434` for a local Ollama instance.
5. Run `npm start` from this directory.
6. Check `http://localhost:8787/api/health`.

For automatic restarts, run `npm run dev`.

## Model configuration
- `NEXUS_MODEL_BASE_URL`: base URL of your Ollama-compatible server.
- `NEXUS_MODEL_NAME`: model name already pulled into that server.
- `NEXUS_MODEL_API_KEY`: optional bearer token for a protected remote gateway.

Remote model servers must use HTTPS. Plain HTTP is accepted only for localhost. Keep remote model servers private or protected; do not expose an unauthenticated Ollama port to the public internet.

The default model is `qwen2.5vl:3b`, which supports text and image input. Model quality and speed depend on available RAM, GPU, and hardware. A remote server needs enough memory and compute to keep the model loaded.

## Routes
- `GET /api/health` — API status and configured model provider.
- `POST /api/chat` — sends chat messages to the configured model.
- `POST /api/vision` — sends image and text messages to a vision-capable model.
- `POST /api/build` — requests structured project files from the model.

## Security notes
- Model-server credentials belong in backend environment variables only.
- Request size and message count/length are bounded.
- User-submitted code must never execute inside this API process; code execution needs a separate restricted sandbox.
- The model server URL is a trusted server-side setting. Never accept it from browser requests.
