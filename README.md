# Project Nexus

**One workspace. Every possibility.**

Project Nexus is an early-stage AI workspace being built as a web app first, with a desktop version planned on the same core.

## Current status

The repository currently contains:
- A React + TypeScript + Vite frontend and Node.js API backend.
- Gemini-powered chat, image understanding, AI project generation, and a lesson-aware Academy tutor. Chat text history persists locally in the current browser; image attachments are not retained in chat history.
- Code diagnostics and a restricted browser-side HTML/JavaScript runner. User code is not executed on the API server.
- Projects saved in browser storage, with validated single-project JSON import/export and full-workspace backup/restore.
- A Research workspace that searches recent GDELT news records with a Google News RSS fallback, or arXiv academic papers, and can draft a source-constrained brief that can be exported with its source list.
- Open-Meteo weather retrieval, an installable PWA manifest, an offline app-shell service worker, and an Electron desktop shell with Windows, macOS and Linux packaging workflows.
- Automated backend tests and a frontend production build in GitHub Actions.

AI features require a valid server-side provider key and remain subject to provider quotas. The browser runner executes HTML/JavaScript in a restricted iframe with optional runtime assertions; it does not support Python and is not a server-side sandbox. Research searches up to eight recent news records or arXiv paper records; it is not a full web crawler or comprehensive academic index. Projects remain local unless manually exported and imported.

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
- Do not execute user code on the API server. Browser execution is limited to a sandboxed iframe with network access blocked; it is not a hardened remote execution service.
- Treat AI code review as assistance, not proof that a program is correct.

## Roadmap status

1. **Foundation — complete:** app shell, backend API, provider adapter, health visibility, and CI.
2. **Code editor and diagnostics — complete:** multi-file editing, automatic diagnostics, and full-project static checks.
3. **Execution and code assistance — partial:** HTML/JavaScript can run in a restricted browser iframe with console output and named JavaScript runtime assertions; AI explain/fix suggestions can be reviewed and applied, followed automatically by file diagnostics and full-project static checks. This is not a server-side sandbox and does not support Python execution.
4. **Nexus Academy — partial:** guided lessons, saved progress, and a lesson-aware AI tutor are available. A fifteen-lesson programming curriculum with saved quiz passes and lesson completion checks is now available; larger course tracks remain future work.
5. **Build and Projects — partial:** AI starter generation, browser preview, local save/reopen, validated generated-file checks, and validated JSON import/export are available. Automatic accounts and cloud sync are not implemented.
6. **Research and desktop — partial:** recent GDELT source search with a Google News RSS fallback, arXiv paper search, exportable source-constrained briefs, an installable PWA shell, and an Electron desktop wrapper with cross-platform package builds are available. The desktop wrapper loads the hosted Nexus app and therefore requires internet access; a fully local desktop backend and general full-web research remain future work.

## Known product boundaries

- AI provider quotas and availability depend on the configured provider; the app does not promise unlimited free inference.
- Project data and chat text history remain in the current browser unless manually exported. Image attachments are not retained in chat history. Full-workspace JSON backup and restore are available; cloud sync and user accounts are not implemented.
- The PWA caches its app shell after a successful visit; API and AI features still require an internet connection. The Electron desktop package is a secure desktop window around the hosted app and also requires internet access.
- The browser runner blocks network access in its iframe but should only be used with code the user is prepared to review.
