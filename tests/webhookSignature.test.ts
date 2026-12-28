import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeWebhookSignature,
  verifyWebhookSignature,
} from "../src/utils/webhookSignature.js";

describe("webhookSignature utility", () => {
  const secret = "whsec_test_secret_123";
  const payload = Buffer.from(
    JSON.stringify({ eventId: "evt_1", eventType: "payment.captured" })
  );

  it("verifies a valid raw-body HMAC signature", () => {
    const signature = computeWebhookSignature(payload, secret);
    assert.equal(verifyWebhookSignature(payload, signature, secret), true);
  });

  it("supports sha256= prefixed signature header", () => {
    const signature = `sha256=${computeWebhookSignature(payload, secret)}`;
    assert.equal(verifyWebhookSignature(payload, signature, secret), true);
  });

  it("rejects tampered body", () => {
    const signature = computeWebhookSignature(payload, secret);
    const tampered = Buffer.from(
      JSON.stringify({ eventId: "evt_1", eventType: "payment.failed" })
    );
    assert.equal(verifyWebhookSignature(tampered, signature, secret), false);
  });

  it("rejects wrong secret, missing signature, or wrong length", () => {
    const signature = computeWebhookSignature(payload, secret);
    assert.equal(verifyWebhookSignature(payload, signature, "wrong"), false);
    assert.equal(verifyWebhookSignature(payload, undefined, secret), false);
    assert.equal(verifyWebhookSignature(payload, "short", secret), false);
  });
});
