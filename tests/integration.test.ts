import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer, Server } from "node:http";
import { AddressInfo } from "node:net";
import { prisma } from "../src/config/database.js";
import { Prisma } from "../src/generated/prisma/client.js";
import { createApp } from "../src/app.js";
import { hashApiKey } from "../src/utils/apiKey.js";
import { computeWebhookSignature } from "../src/utils/webhookSignature.js";
import { processWithGateway } from "../src/services/gateway-orchestrator.service.js";

const WEBHOOK_SECRET = "fp_test_webhook_secret_for_tests";
process.env.WEBHOOK_SECRET = WEBHOOK_SECRET;

interface InMemoryMerchant {
  id: string;
  name: string;
  email: string;
  apiKeyHash: string;
  createdAt: Date;
  updatedAt: Date;
}

interface InMemoryPayment {
  id: string;
  merchantId: string;
  amount: number;
  currency: string;
  status: string;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface InMemoryGateway {
  id: string;
  name: string;
  isActive: boolean;
  priority: number;
  createdAt: Date;
}

interface InMemoryAttempt {
  id: string;
  paymentId: string;
  gatewayId: string;
  status: string;
  gatewayReference: string | null;
  createdAt: Date;
}

interface InMemoryWebhook {
  id: string;
  gateway: string;
  eventId: string;
  eventType: string;
  processed: boolean;
  createdAt: Date;
}

let merchants: InMemoryMerchant[] = [];
let payments: InMemoryPayment[] = [];
let gateways: InMemoryGateway[] = [];
let attempts: InMemoryAttempt[] = [];
let webhooks: InMemoryWebhook[] = [];
let seq = 1;

function nextId(prefix: string) {
  return `${prefix}_${seq++}`;
}

function makeP2002Error() {
  return new Prisma.PrismaClientKnownRequestError(
    "Unique constraint failed",
    { code: "P2002", clientVersion: "7.10.1" }
  );
}

const KEY_A = "fp_test_merchant_a_key";
const KEY_B = "fp_test_merchant_b_key";

function resetStore() {
  seq = 1;
  merchants = [
    {
      id: "merch_a",
      name: "Merchant A",
      email: "a@example.com",
      apiKeyHash: hashApiKey(KEY_A),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "merch_b",
      name: "Merchant B",
      email: "b@example.com",
      apiKeyHash: hashApiKey(KEY_B),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];
  payments = [];
  attempts = [];
  webhooks = [];
  gateways = [
    {
      id: "gw_decline",
      name: "MOCK_DECLINE_GATEWAY",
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
}

function installPrismaStubs() {
  const merchantDelegate = prisma.merchant as unknown as Record<string, unknown>;
  merchantDelegate.findUnique = async ({ where }: { where: { apiKeyHash?: string } }) =>
    merchants.find((m) => m.apiKeyHash === where.apiKeyHash) ?? null;

  const gatewayDelegate = prisma.gateway as unknown as Record<string, unknown>;
  gatewayDelegate.findMany = async ({ where }: { where?: { isActive?: boolean } }) =>
    gateways
      .filter((g) => (where?.isActive === undefined ? true : g.isActive === where.isActive))
      .sort((a, b) => a.priority - b.priority);
  gatewayDelegate.findUnique = async ({ where }: { where: { name?: string } }) =>
    gateways.find((g) => g.name === where.name) ?? null;

  const paymentDelegate = prisma.payment as unknown as Record<string, unknown>;
  paymentDelegate.findUnique = async ({
    where,
  }: {
    where: {
      id?: string;
      merchantId_idempotencyKey?: { merchantId: string; idempotencyKey: string };
    };
  }) => {
    if (where.id) {
      return payments.find((p) => p.id === where.id) ?? null;
    }
    if (where.merchantId_idempotencyKey) {
      const { merchantId, idempotencyKey } = where.merchantId_idempotencyKey;
      return (
        payments.find(
          (p) => p.merchantId === merchantId && p.idempotencyKey === idempotencyKey
        ) ?? null
      );
    }
    return null;
  };
  paymentDelegate.findFirst = async ({
    where,
    include,
  }: {
    where: { id?: string; merchantId?: string };
    include?: { attempts?: unknown };
  }) => {
    const found = payments.find(
      (p) => p.id === where.id && p.merchantId === where.merchantId
    );
    if (!found) return null;
    if (!include?.attempts) return found;
    return {
      ...found,
      attempts: attempts
        .filter((a) => a.paymentId === found.id)
        .map((a) => ({
          id: a.id,
          status: a.status,
          gatewayReference: a.gatewayReference,
          createdAt: a.createdAt,
          gateway: {
            name: gateways.find((g) => g.id === a.gatewayId)?.name ?? "UNKNOWN",
          },
        })),
    };
  };
  paymentDelegate.findMany = async ({ where }: { where: { merchantId: string } }) =>
    payments
      .filter((p) => p.merchantId === where.merchantId)
      .map((p) => ({
        ...p,
        attempts: attempts
          .filter((a) => a.paymentId === p.id)
          .map((a) => ({
            id: a.id,
            status: a.status,
            gatewayReference: a.gatewayReference,
            createdAt: a.createdAt,
            gateway: {
              name: gateways.find((g) => g.id === a.gatewayId)?.name ?? "UNKNOWN",
            },
          })),
      }));
  paymentDelegate.create = async ({
    data,
  }: {
    data: {
      merchantId: string;
      amount: number;
      currency: string;
      idempotencyKey: string;
    };
  }) => {
    const dup = payments.find(
      (p) =>
        p.merchantId === data.merchantId &&
        p.idempotencyKey === data.idempotencyKey
    );
    if (dup) throw makeP2002Error();
    const record: InMemoryPayment = {
      id: nextId("pay"),
      merchantId: data.merchantId,
      amount: data.amount,
      currency: data.currency,
      status: "CREATED",
      idempotencyKey: data.idempotencyKey,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    payments.push(record);
    return record;
  };
  paymentDelegate.updateMany = async ({
    where,
    data,
  }: {
    where: { id: string; status: string };
    data: { status: string };
  }) => {
    let count = 0;
    for (const p of payments) {
      if (p.id === where.id && p.status === where.status) {
        p.status = data.status;
        p.updatedAt = new Date();
        count++;
      }
    }
    return { count };
  };
  paymentDelegate.update = async ({
    where,
    data,
  }: {
    where: { id: string };
    data: { status: string };
  }) => {
    const p = payments.find((item) => item.id === where.id);
    if (!p) throw new Error("Payment not found");
    p.status = data.status;
    p.updatedAt = new Date();
    return p;
  };

  const attemptDelegate = prisma.paymentAttempt as unknown as Record<string, unknown>;
  attemptDelegate.create = async ({
    data,
  }: {
    data: {
      paymentId: string;
      gatewayId: string;
      status: string;
      gatewayReference?: string;
    };
  }) => {
    const record: InMemoryAttempt = {
      id: nextId("att"),
      paymentId: data.paymentId,
      gatewayId: data.gatewayId,
      status: data.status,
      gatewayReference: data.gatewayReference ?? null,
      createdAt: new Date(),
    };
    attempts.push(record);
    return record;
  };
  attemptDelegate.findFirst = async ({
    where,
  }: {
    where: { gatewayReference?: string };
  }) => {
    const found = attempts.find(
      (a) => a.gatewayReference === where.gatewayReference
    );
    if (!found) return null;
    return {
      ...found,
      payment: payments.find((p) => p.id === found.paymentId) ?? null,
    };
  };
  attemptDelegate.update = async ({
    where,
    data,
  }: {
    where: { id: string };
    data: { status: string };
  }) => {
    const a = attempts.find((item) => item.id === where.id);
    if (!a) throw new Error("Attempt not found");
    a.status = data.status;
    return a;
  };

  const webhookDelegate = prisma.webhookEvent as unknown as Record<string, unknown>;
  webhookDelegate.create = async ({
    data,
  }: {
    data: {
      gateway: string;
      eventId: string;
      eventType: string;
      processed: boolean;
    };
  }) => {
    const dup = webhooks.find(
      (w) => w.gateway === data.gateway && w.eventId === data.eventId
    );
    if (dup) throw makeP2002Error();
    const record: InMemoryWebhook = {
      id: nextId("wh"),
      gateway: data.gateway,
      eventId: data.eventId,
      eventType: data.eventType,
      processed: data.processed,
      createdAt: new Date(),
    };
    webhooks.push(record);
    return record;
  };
  webhookDelegate.update = async ({
    where,
    data,
  }: {
    where: { id: string };
    data: { processed: boolean };
  }) => {
    const w = webhooks.find((item) => item.id === where.id);
    if (!w) throw new Error("Webhook not found");
    w.processed = data.processed;
    return w;
  };

  const client = prisma as unknown as Record<string, unknown>;
  client.$transaction = async (ops: Promise<unknown>[]) => Promise.all(ops);
}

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
        payment: { id: string; status: string; attempts: Array<{ status: string; gateway: { name: string } }> };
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
    gateways = [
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

    payments.push({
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
    assert.equal(attempts.length, 1);
    assert.equal(payments[0].status, "UNKNOWN");
  });

  it("verifies webhook signatures, resolves UNKNOWN payment, deduplicates events, and ignores out-of-order events", async () => {
    payments.push({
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

    // Invalid signature -> 401
    const bad = await fetch(`${baseUrl}/api/v1/webhooks/mock_gateway`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-signature": "invalid_sig",
      },
      body: rawPayload,
    });
    assert.equal(bad.status, 401);

    // Valid signature -> transitions UNKNOWN -> SUCCESS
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
    const okBody = (await ok.json()) as { data: { status: string; paymentStatus: string } };
    assert.equal(okBody.data.status, "PROCESSED");
    assert.equal(okBody.data.paymentStatus, "SUCCESS");

    // Duplicate delivery -> DUPLICATE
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

    // Out-of-order failed webhook after SUCCESS -> IGNORED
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
    assert.equal(payments[0].status, "SUCCESS");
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
