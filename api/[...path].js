import { createNexusServer } from "../backend/src/server.js";

// Allow bounded provider retries to finish within the function's execution window.
export const config = { maxDuration: 60 };

// Reuse the existing HTTP API router inside a Vercel Node.js Function.
// The server is deliberately not listening on a port; Vercel supplies req/res.
const nexusServer = createNexusServer();

export default function handler(request, response) {
  nexusServer.emit("request", request, response);
}
