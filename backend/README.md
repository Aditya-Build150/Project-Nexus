# Nexus API

A provider-independent backend foundation for Project Nexus. It uses Node.js built-in modules and has no runtime package dependencies.

## Requirements
- Node.js 22 or newer

## Run locally
1. Copy `.env.example` to `.env`.
2. Run `npm start` from this directory.
3. Check `http://localhost:8787/api/health`.

For automatic restarts during development, run `npm run dev`.

## Routes
- `GET /api/health` — confirms that the API is running.
- `POST /api/chat` — validates a messages array. It returns `503 AI_PROVIDER_NOT_CONFIGURED` until a real provider adapter is installed.

Example request:
```json
{
  "messages": [
    { "role": "user", "content": "Explain photosynthesis simply." }
  ]
}
```

## Security notes
- Provider secrets belong in backend environment variables only, never in browser code or committed files.
- Do not execute user-submitted code inside this API process. Code execution requires a separate restricted sandbox.
- The default CORS origin is the local Vite development server. Set `ALLOWED_ORIGIN` to the exact deployed frontend origin when hosting.
- No paid provider is enabled by this foundation.
