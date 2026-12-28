import { prisma } from "../../src/config/database.js";
import { Prisma } from "../../src/generated/prisma/client.js";
import { hashApiKey } from "../../src/utils/apiKey.js";

export interface InMemoryMerchant {
  id: string;
  name: string;
  email: string;
  apiKeyHash: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface InMemoryPayment {
  id: string;
  merchantId: string;
  amount: number;
  currency: string;
  status: string;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InMemoryGateway {
  id: string;
  name: string;
  isActive: boolean;
  priority: number;
  createdAt: Date;
}

export interface InMemoryAttempt {
  id: string;
  paymentId: string;
  gatewayId: string;
  status: string;
  gatewayReference: string | null;
  createdAt: Date;
}

export interface InMemoryWebhook {
  id: string;
  gateway: string;
  eventId: string;
  eventType: string;
  processed: boolean;
  createdAt: Date;
}

export const KEY_A = "fp_test_merchant_a_key";
export const KEY_B = "fp_test_merchant_b_key";

export const store = {
  merchants: [] as InMemoryMerchant[],
  payments: [] as InMemoryPayment[],
  gateways: [] as InMemoryGateway[],
  attempts: [] as InMemoryAttempt[],
  webhooks: [] as InMemoryWebhook[],
};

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

function formatAttempts(paymentId: string) {
  return store.attempts
    .filter((a) => a.paymentId === paymentId)
    .map((a) => ({
      id: a.id,
      status: a.status,
      gatewayReference: a.gatewayReference,
      createdAt: a.createdAt,
      gateway: {
        name: store.gateways.find((g) => g.id === a.gatewayId)?.name ?? "UNKNOWN",
      },
    }));
}

export function resetStore() {
  seq = 1;
  store.merchants = [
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
  store.payments = [];
  store.attempts = [];
  store.webhooks = [];
  store.gateways = [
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

export function installPrismaStubs() {
  const merchantDelegate = prisma.merchant as unknown as Record<string, unknown>;
  merchantDelegate.findUnique = async ({ where }: { where: { apiKeyHash?: string } }) =>
    store.merchants.find((m) => m.apiKeyHash === where.apiKeyHash) ?? null;

  const gatewayDelegate = prisma.gateway as unknown as Record<string, unknown>;
  gatewayDelegate.findMany = async ({ where }: { where?: { isActive?: boolean } }) =>
    store.gateways
      .filter((g) => (where?.isActive === undefined ? true : g.isActive === where.isActive))
      .sort((a, b) => a.priority - b.priority);
  gatewayDelegate.findUnique = async ({ where }: { where: { name?: string } }) =>
    store.gateways.find((g) => g.name === where.name) ?? null;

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
      return store.payments.find((p) => p.id === where.id) ?? null;
    }
    if (where.merchantId_idempotencyKey) {
      const { merchantId, idempotencyKey } = where.merchantId_idempotencyKey;
      return (
        store.payments.find(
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
    const found = store.payments.find(
      (p) => p.id === where.id && p.merchantId === where.merchantId
    );
    if (!found) return null;
    if (!include?.attempts) return found;
    return { ...found, attempts: formatAttempts(found.id) };
  };
  paymentDelegate.findMany = async ({ where }: { where: { merchantId: string } }) =>
    store.payments
      .filter((p) => p.merchantId === where.merchantId)
      .map((p) => ({ ...p, attempts: formatAttempts(p.id) }));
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
    const dup = store.payments.find(
      (p) => p.merchantId === data.merchantId && p.idempotencyKey === data.idempotencyKey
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
    store.payments.push(record);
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
    for (const p of store.payments) {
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
    const p = store.payments.find((item) => item.id === where.id);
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
    store.attempts.push(record);
    return record;
  };
  attemptDelegate.findFirst = async ({
    where,
  }: {
    where: { gatewayReference?: string };
  }) => {
    const found = store.attempts.find(
      (a) => a.gatewayReference === where.gatewayReference
    );
    if (!found) return null;
    return {
      ...found,
      payment: store.payments.find((p) => p.id === found.paymentId) ?? null,
    };
  };
  attemptDelegate.update = async ({
    where,
    data,
  }: {
    where: { id: string };
    data: { status: string };
  }) => {
    const a = store.attempts.find((item) => item.id === where.id);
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
    const dup = store.webhooks.find(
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
    store.webhooks.push(record);
    return record;
  };
  webhookDelegate.update = async ({
    where,
    data,
  }: {
    where: { id: string };
    data: { processed: boolean };
  }) => {
    const w = store.webhooks.find((item) => item.id === where.id);
    if (!w) throw new Error("Webhook not found");
    w.processed = data.processed;
    return w;
  };

  const client = prisma as unknown as Record<string, unknown>;
  client.$transaction = async (ops: Promise<unknown>[]) => Promise.all(ops);
}
