import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateApiKey, hashApiKey } from "../src/utils/apiKey.js";

describe("apiKey utility", () => {
  it("generates unique keys with fp_test_ prefix", () => {
    const k1 = generateApiKey();
    const k2 = generateApiKey();

    assert.ok(k1.startsWith("fp_test_"));
    assert.ok(k2.startsWith("fp_test_"));
    assert.notEqual(k1, k2);
    assert.equal(k1.length, "fp_test_".length + 64);
  });

  it("hashes keys deterministically with SHA-256 hex", () => {
    const key = "fp_test_example_key";
    const h1 = hashApiKey(key);
    const h2 = hashApiKey(key);

    assert.equal(h1, h2);
    assert.equal(h1.length, 64);
    assert.notEqual(h1, key);
  });
});
