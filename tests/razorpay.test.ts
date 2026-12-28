import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { RazorpayGateway } from "../src/adapters/razorpay.gateway.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("RazorpayGateway adapter", () => {
  it("declines cleanly when credentials are missing", async () => {
    const gateway = new RazorpayGateway({ keyId: "", keySecret: "" });
    const result = await gateway.processPayment(15000, "INR");
    assert.equal(result.status, "DECLINED");
    assert.match(result.message ?? "", /not configured/);
  });

  it("maps 200 order response to SUCCESS", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ id: "order_abc", status: "created" }), {
        status: 200,
      })) as typeof fetch;

    const gateway = new RazorpayGateway({
      keyId: "rzp_test_key",
      keySecret: "rzp_test_secret",
    });
    const result = await gateway.processPayment(15000, "INR");
    assert.equal(result.status, "SUCCESS");
    assert.equal(result.gatewayReference, "order_abc");
  });

  it("maps 4xx error to definitive DECLINED", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ error: { description: "Bad amount" } }),
        { status: 400 }
      )) as typeof fetch;

    const gateway = new RazorpayGateway({
      keyId: "rzp_test_key",
      keySecret: "rzp_test_secret",
    });
    const result = await gateway.processPayment(15000, "INR");
    assert.equal(result.status, "DECLINED");
    assert.equal(result.message, "Bad amount");
  });

  it("maps 5xx response to ambiguous UNKNOWN", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({}), { status: 502 })) as typeof fetch;

    const gateway = new RazorpayGateway({
      keyId: "rzp_test_key",
      keySecret: "rzp_test_secret",
    });
    const result = await gateway.processPayment(15000, "INR");
    assert.equal(result.status, "UNKNOWN");
  });

  it("maps network timeout/rejection to ambiguous UNKNOWN", async () => {
    globalThis.fetch = (async () => {
      throw new Error("ECONNRESET");
    }) as typeof fetch;

    const gateway = new RazorpayGateway({
      keyId: "rzp_test_key",
      keySecret: "rzp_test_secret",
    });
    const result = await gateway.processPayment(15000, "INR");
    assert.equal(result.status, "UNKNOWN");
    assert.match(result.message ?? "", /ECONNRESET/);
  });

  it("resolves paid order via checkStatus to SUCCESS", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ id: "order_abc", status: "paid" }), {
        status: 200,
      })) as typeof fetch;

    const gateway = new RazorpayGateway({
      keyId: "rzp_test_key",
      keySecret: "rzp_test_secret",
    });
    const result = await gateway.checkStatus("order_abc");
    assert.equal(result.status, "SUCCESS");
    assert.equal(result.gatewayReference, "order_abc");
  });
});
