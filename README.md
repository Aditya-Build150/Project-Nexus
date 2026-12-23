# Project Nexus

**One workspace. Every possibility.**

Project Nexus is an early-stage AI workspace being built as a web app first, with a desktop version planned on the same core.

## Current status

The repository currently contains:
- A React + TypeScript + Vite frontend.
- A Node.js backend with `/api/health` and `/api/chat` routes.
- A Gemini provider adapter that reads its key only from the backend environment.
- Automated backend tests and a frontend production build in GitHub Actions.

The chat UI calls the backend. Real AI replies require a running backend and a valid provider key; the app does not generate fake demo replies.

## Run locally

Requirements: Node.js 22 or newer.

1. Install frontend dependencies from the repository root:
   `npm install`
2. Install backend dependencies:
   `cd backend && npm install`
3. Copy `backend/.env.example` to `backend/.env`.
4. Start the backend from the `backend` folder:
   `npm run dev`
5. In a second terminal, return to the repository root and start the frontend:
   `npm run dev`

Vite proxies `/api` requests to the local backend at `http://localhost:8787`.

## Configure an AI provider

Set `GEMINI_API_KEY` in the backend environment. Optionally set `GEMINI_MODEL`. Never put provider keys in frontend variables, source files, commits, or chat messages.

The provider may have changing free-tier quotas, eligibility requirements, and data-use terms. Check the provider's current terms before use. Do not enable paid billing unless an authorized adult has reviewed and explicitly approved it. Avoid sending private or sensitive information.

For a separately hosted frontend and backend, set the frontend build variable `VITE_NEXUS_API_URL` to the backend's base URL and configure the backend's `ALLOWED_ORIGIN` to the frontend origin.

## Development principles

- Build and test in small, verifiable milestones.
- Keep the AI provider replaceable behind a backend adapter.
- Do not execute user code on the API server. Code execution will require a separately isolated sandbox with resource and network limits.
- Treat AI code review as assistance, not proof that a program is correct.

## Planned milestones

1. Stable app foundation and API health visibility.
2. Code editor and automatic diagnostics.
3. Isolated code execution, tests, and explain/fix/retest workflow.
4. Guided project-based learning in Nexus Academy.
5. Project generation, preview, save, reopen, and export.
6. Research workflows and desktop packaging.
