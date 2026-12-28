import { prisma } from "../config/database.js";
import { getActiveGateways } from "./gateway.service.js";
import { resolveGatewayAdapter } from "../adapters/gateway-registry.js";
import {
  canTransitionPayment,
  PaymentStatus,
} from "./payment-state-machine.js";

export async function processWithGateway(
  paymentId: string,
  amount: number,
  currency: string
) {
  const gateways = await getActiveGateways();

  if (gateways.length === 0) {
    throw new Error("NO_ACTIVE_GATEWAY");
  }

  for (const selectedGateway of gateways) {
    const gateway = resolveGatewayAdapter(selectedGateway.name);

    if (!gateway) {
      continue;
    }

    const result = await gateway.processPayment(amount, currency);

    const gatewayRecord = await prisma.gateway.findUnique({
      where: { name: selectedGateway.name },
    });

    if (!gatewayRecord) {
      throw new Error("GATEWAY_NOT_FOUND");
    }

    await prisma.paymentAttempt.create({
      data: {
        paymentId,
        gatewayId: gatewayRecord.id,
        status: result.status,
        gatewayReference: result.gatewayReference,
      },
    });

    if (result.status === "SUCCESS") {
      await prisma.payment.update({
        where: { id: paymentId },
        data: { status: "SUCCESS" },
      });

      return {
        gateway: selectedGateway.name,
        ...result,
      };
    }

    if (result.status === "UNKNOWN") {
      // Stop failover immediately on ambiguous outcome to avoid duplicate charges
      await prisma.payment.update({
        where: { id: paymentId },
        data: { status: "UNKNOWN" },
      });

      return {
        gateway: selectedGateway.name,
        ...result,
      };
    }
  }

  await prisma.payment.update({
    where: { id: paymentId },
    data: { status: "DECLINED" },
  });

  return {
    gateway: null,
    status: "DECLINED" as const,
    message: "All available gateways declined the payment",
  };
}

export async function reconcileUnknownPayment(
  paymentId: string,
  merchantId: string
) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, merchantId },
    include: {
      attempts: {
        include: { gateway: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!payment) {
    return { outcome: "NOT_FOUND" as const };
  }

  if (payment.status !== "UNKNOWN") {
    return {
      outcome: "NOT_RECONCILABLE" as const,
      status: payment.status,
      message: `Payment is in status ${payment.status}; only UNKNOWN payments can be reconciled`,
    };
  }

  const latestAttempt = payment.attempts.find(
    (attempt) => attempt.status === "UNKNOWN"
  );

  if (!latestAttempt) {
    return {
      outcome: "NO_UNKNOWN_ATTEMPT" as const,
      status: payment.status,
      message: "No UNKNOWN attempt found to reconcile",
    };
  }

  const adapter = resolveGatewayAdapter(latestAttempt.gateway.name);

  if (!adapter?.checkStatus || !latestAttempt.gatewayReference) {
    return {
      outcome: "STILL_UNKNOWN" as const,
      status: payment.status,
      gateway: latestAttempt.gateway.name,
      message:
        "Gateway does not support status lookup or attempt has no provider reference; awaiting verified webhook",
    };
  }

  const checkResult = await adapter.checkStatus(
    latestAttempt.gatewayReference
  );

  if (
    checkResult.status !== "UNKNOWN" &&
    canTransitionPayment(payment.status, checkResult.status as PaymentStatus)
  ) {
    await prisma.$transaction([
      prisma.paymentAttempt.update({
        where: { id: latestAttempt.id },
        data: { status: checkResult.status },
      }),
      prisma.payment.update({
        where: { id: payment.id },
        data: { status: checkResult.status },
      }),
    ]);

    return {
      outcome: "RESOLVED" as const,
      gateway: latestAttempt.gateway.name,
      status: checkResult.status,
      message: checkResult.message,
    };
  }

  return {
    outcome: "STILL_UNKNOWN" as const,
    gateway: latestAttempt.gateway.name,
    status: payment.status,
    message: checkResult.message,
  };
}
