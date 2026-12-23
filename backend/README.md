# Nexus API

Provider-independent Node.js backend for Project Nexus. It uses Node.js built-in modules and has no runtime package dependencies.

## Requirements
- Node.js 22 or newer

## Run locally
1. Copy `.env.example` to `.env`.
2. Run `npm start` from this directory.
3. Check `http://localhost:8787/api/health`.

For automatic restarts, run `npm run dev`.

## Routes
- `GET /api/health` — API status and whether a provider is configured.
- `POST /api/chat` — sends chat messages to the configured model.

Example request:
```json
{
  "messages": [
    { "role": "user", "content": "Explain photosynthesis simply." }
  ]
}
```

## Optional Gemini provider
Set `GEMINI_API_KEY` in the backend environment and optionally `GEMINI_MODEL` (defaults to `gemini-3.8-flash`). The key must remain on the server; never put it in frontend code or commit it to Git.

Google's free API tier is limited to selected models and quotas. Free-tier content may be used to improve Google products. Do not send passwords, personal data, private school records, or other sensitive information. Do not enable billing or paid features for this project without the account owner's informed approval. A free-tier listing does not guarantee a particular account's quota or availability.

## Security notes
- Provider secrets belong in backend environment variables only.
- Request size and message count/length are bounded.
- User-submitted code must never execute inside this API process; code execution needs a separate restricted sandbox.
- The default CORS origin is the local Vite development server. Set `ALLOWED_ORIGIN` to the exact deployed frontend origin when hosting.
