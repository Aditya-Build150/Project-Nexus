import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSource } from "../src/code-analyzer.js";

test("JavaScript analyzer reports syntax errors with locations", () => {
  const result = analyzeSource({ code: "const = ;", language: "javascript" });
  assert.equal(result.ok, true);
  assert.ok(result.errorCount > 0);
  assert.equal(result.diagnostics[0].line, 1);
});

test("TypeScript analyzer reports type errors", () => {
  const result = analyzeSource({
    code: "const count: number = \"wrong\";",
    language: "typescript"
  });
  assert.equal(result.ok, true);
  assert.ok(result.errorCount > 0);
});

test("analyzer rejects unsupported languages and oversized input", () => {
  assert.equal(analyzeSource({ code: "print(1)", language: "python" }).ok, false);
  assert.equal(analyzeSource({ code: "x".repeat(100001), language: "javascript" }).ok, false);
});

test("analyzer never executes submitted code", () => {
  const result = analyzeSource({
    code: "throw new Error('should not run')",
    language: "javascript"
  });
  assert.equal(result.executed, false);
  assert.equal(result.ok, true);
});
