import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer, Server } from "node:http";
import { AddressInfo } from "node:net";
import { createApp } from "../src/app.js";
import { computeWebhookSignature } from "../src/utils/webhookSignature.js";
import { processWithGateway } from "../src/services/gateway-orchestrator.service.js";
import {
  KEY_A,
  KEY_B,
  store,
  resetStore,
  installPrismaStubs,
} from "./helpers/inMemoryPrisma.js";

const WEBHOOK_SECRET = "fp_test_webhook_secret_for_tests";
process.env.WEBHOOK_SECRET = WEBHOOK_SECRET;

describe("FailoverPay orchestration and HTTP integration", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    installPrismaStubs();
    const app = createApp();
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  });

  beforeEach(() => {
    resetStore();
  });

  it("returns 200 on GET /health", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string };
    assert.equal(body.status, "success");
  });

  it("rejects unauthenticated and invalid API keys with 401", async () => {
    const r1 = await fetch(`${baseUrl}/api/v1/payments`);
    assert.equal(r1.status, 401);

    const r2 = await fetch(`${baseUrl}/api/v1/payments`, {
      headers: { Authorization: "Bearer fp_test_invalid" },
    });
    assert.equal(r2.status, 401);
  });

  it("fails over on definitive DECLINED and records both attempts", async () => {
    const res = await fetch(`${baseUrl}/api/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEY_A}`,
        "Idempotency-Key": "idem-failover-1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: 15000, currency: "INR" }),
    });

    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      data: {
        payment: {
          id: string;
          status: string;
          attempts: Array<{ status: string; gateway: { name: string } }>;
        };
      };
    };
    assert.equal(body.data.payment.status, "SUCCESS");
    assert.equal(body.data.payment.attempts.length, 2);
    assert.equal(body.data.payment.attempts[0].gateway.name, "MOCK_DECLINE_GATEWAY");
    assert.equal(body.data.payment.attempts[0].status, "DECLINED");
    assert.equal(body.data.payment.attempts[1].gateway.name, "MOCK_GATEWAY");
    assert.equal(body.data.payment.attempts[1].status, "SUCCESS");
  });

  it("replays identical idempotent request and rejects conflicting payload with 409", async () => {
    const first = await fetch(`${baseUrl}/api/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEY_A}`,
        "Idempotency-Key": "idem-same-key",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: 25000, currency: "INR" }),
    });
    assert.equal(first.status, 201);
    const firstBody = (await first.json()) as { data: { payment: { id: string } } };

    const replay = await fetch(`${baseUrl}/api/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEY_A}`,
        "Idempotency-Key": "idem-same-key",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: 25000, currency: "INR" }),
    });
    assert.equal(replay.status, 200);
    const replayBody = (await replay.json()) as { data: { payment: { id: string } } };
    assert.equal(replayBody.data.payment.id, firstBody.data.payment.id);

    const conflict = await fetch(`${baseUrl}/api/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEY_A}`,
        "Idempotency-Key": "idem-same-key",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: 99999, currency: "INR" }),
    });
    assert.equal(conflict.status, 409);
  });

  it("enforces merchant isolation on GET /api/v1/payments/:id", async () => {
    const created = await fetch(`${baseUrl}/api/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEY_A}`,
        "Idempotency-Key": "idem-isolation",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: 5000, currency: "INR" }),
    });
    const { data } = (await created.json()) as { data: { payment: { id: string } } };

    const otherMerchant = await fetch(
      `${baseUrl}/api/v1/payments/${data.payment.id}`,
      {
        headers: { Authorization: `Bearer ${KEY_B}` },
      }
    );
    assert.equal(otherMerchant.status, 404);
  });

  it("stops failover immediately when gateway returns UNKNOWN", async () => {
    store.gateways = [
      {
        id: "gw_unknown",
        name: "MOCK_UNKNOWN_GATEWAY",
        isActive: true,
        priority: 1,
        createdAt: new Date(),
      },
      {
        id: "gw_mock",
        name: "MOCK_GATEWAY",
        isActive: true,
        priority: 2,
        createdAt: new Date(),
      },
    ];

    store.payments.push({
      id: "pay_unk",
      merchantId: "merch_a",
      amount: 10000,
      currency: "INR",
      status: "PROCESSING",
      idempotencyKey: "k_unk",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await processWithGateway("pay_unk", 10000, "INR");
    assert.equal(result.status, "UNKNOWN");
    assert.equal(store.attempts.length, 1);
    assert.equal(store.payments[0].status, "UNKNOWN");
  });

  it("verifies webhook signatures, resolves UNKNOWN payment, deduplicates events, and ignores out-of-order events", async () => {
    store.payments.push({
      id: "pay_wh_1",
      merchantId: "merch_a",
      amount: 12000,
      currency: "INR",
      status: "UNKNOWN",
      idempotencyKey: "k_wh_1",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const rawPayload = JSON.stringify({
      eventId: "evt_resolve_1",
      eventType: "payment.captured",
      paymentId: "pay_wh_1",
    });

    const bad = await fetch(`${baseUrl}/api/v1/webhooks/mock_gateway`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-signature": "invalid_sig",
      },
      body: rawPayload,
    });
    assert.equal(bad.status, 401);

    const goodSig = computeWebhookSignature(rawPayload, WEBHOOK_SECRET);
    const ok = await fetch(`${baseUrl}/api/v1/webhooks/mock_gateway`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-signature": goodSig,
      },
      body: rawPayload,
    });
    assert.equal(ok.status, 200);
    const okBody = (await ok.json()) as {
      data: { status: string; paymentStatus: string };
    };
    assert.equal(okBody.data.status, "PROCESSED");
    assert.equal(okBody.data.paymentStatus, "SUCCESS");

    const dup = await fetch(`${baseUrl}/api/v1/webhooks/mock_gateway`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-signature": goodSig,
      },
      body: rawPayload,
    });
    assert.equal(dup.status, 200);
    const dupBody = (await dup.json()) as { data: { status: string } };
    assert.equal(dupBody.data.status, "DUPLICATE");

    const lateFailPayload = JSON.stringify({
      eventId: "evt_late_fail",
      eventType: "payment.failed",
      paymentId: "pay_wh_1",
    });
    const lateFailSig = computeWebhookSignature(lateFailPayload, WEBHOOK_SECRET);
    const ignored = await fetch(`${baseUrl}/api/v1/webhooks/mock_gateway`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-signature": lateFailSig,
      },
      body: lateFailPayload,
    });
    assert.equal(ignored.status, 200);
    const ignoredBody = (await ignored.json()) as { data: { status: string } };
    assert.equal(ignoredBody.data.status, "IGNORED");
    assert.equal(store.payments[0].status, "SUCCESS");
  });

  it("returns 400 for malformed JSON and 404 for unknown routes", async () => {
    const badJson = await fetch(`${baseUrl}/api/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEY_A}`,
        "Content-Type": "application/json",
      },
      body: "{bad json",
    });
    assert.equal(badJson.status, 400);

    const notFound = await fetch(`${baseUrl}/does-not-exist`);
    assert.equal(notFound.status, 404);
  });
});
