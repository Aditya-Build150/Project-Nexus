import test from "node:test";
import assert from "node:assert/strict";
import { createNexusServer } from "../src/server.js";

test("health endpoint reports API status", async () => {
  const server = createNexusServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/health`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.service, "nexus-api");
    assert.equal(body.aiProvider, "not_configured");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("chat endpoint clearly reports missing AI provider", async () => {
  const server = createNexusServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error.code, "AI_PROVIDER_NOT_CONFIGURED");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("chat endpoint rejects an empty messages array", async () => {
  const server = createNexusServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [] })
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error.code, "INVALID_MESSAGES");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("project check endpoint returns a static multi-file audit", async () => {
  const server = createNexusServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/test`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({files:[{name:"index.html",content:'<html><body><script src="app.js"></script></body></html>'},{name:"app.js",content:'console.log("Nexus")'}]}) });
    const body = await response.json();
    assert.equal(response.status,200); assert.equal(body.ok,true); assert.equal(body.executed,false); assert.equal(body.checkedFiles,2);
  } finally { await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve())); }
});

test("project check endpoint rejects an empty project", async () => {
  const server = createNexusServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/test`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({files:[]})});
    assert.equal(response.status,400); assert.equal((await response.json()).ok,false);
  } finally { await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve())); }
});
