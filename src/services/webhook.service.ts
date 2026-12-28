import { prisma } from "../config/database.js";
import { Prisma } from "../generated/prisma/client.js";
import {
  canTransitionPayment,
  PaymentStatus,
} from "./payment-state-machine.js";

export interface IncomingWebhookEvent {
  gateway: string;
  eventId: string;
  eventType: string;
  paymentId?: string;
  gatewayReference?: string;
}

export interface WebhookProcessResult {
  status: "PROCESSED" | "DUPLICATE" | "IGNORED";
  eventId: string;
  paymentId?: string;
  paymentStatus?: string;
  message: string;
}

function mapEventTypeToStatus(
  eventType: string
): PaymentStatus | null {
  const normalized = eventType.toLowerCase();

  if (
    normalized === "payment.captured" ||
    normalized === "payment.succeeded" ||
    normalized === "payment.success" ||
    normalized === "order.paid"
  ) {
    return "SUCCESS";
  }

  if (
    normalized === "payment.failed" ||
    normalized === "payment.declined"
  ) {
    return "DECLINED";
  }

  return null;
}

export async function processWebhookEvent(
  event: IncomingWebhookEvent
): Promise<WebhookProcessResult> {
  const gateway = event.gateway.toUpperCase();

  // Persist event with unique (gateway, eventId) constraint to deduplicate
  let eventRecord;
  try {
    eventRecord = await prisma.webhookEvent.create({
      data: {
        gateway,
        eventId: event.eventId,
        eventType: event.eventType,
        processed: false,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        status: "DUPLICATE",
        eventId: event.eventId,
        message: "Webhook event already received",
      };
    }
    throw error;
  }

  const targetStatus = mapEventTypeToStatus(event.eventType);

  if (!targetStatus) {
    await prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: { processed: true },
    });

    return {
      status: "IGNORED",
      eventId: event.eventId,
      message: `Unhandled event type: ${event.eventType}`,
    };
  }

  let payment = null;
  let matchedAttemptId: string | undefined;

  if (event.paymentId) {
    payment = await prisma.payment.findUnique({
      where: { id: event.paymentId },
    });
  } else if (event.gatewayReference) {
    const attempt = await prisma.paymentAttempt.findFirst({
      where: { gatewayReference: event.gatewayReference },
      include: { payment: true },
      orderBy: { createdAt: "desc" },
    });
    if (attempt) {
      payment = attempt.payment;
      matchedAttemptId = attempt.id;
    }
  }

  if (!payment) {
    await prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: { processed: true },
    });

    return {
      status: "IGNORED",
      eventId: event.eventId,
      message: "No matching payment found for webhook event",
    };
  }

  if (!canTransitionPayment(payment.status, targetStatus)) {
    await prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: { processed: true },
    });

    return {
      status: "IGNORED",
      eventId: event.eventId,
      paymentId: payment.id,
      paymentStatus: payment.status,
      message: `Ignoring out-of-order transition ${payment.status} -> ${targetStatus}`,
    };
  }

  const updates: Prisma.PrismaPromise<unknown>[] = [
    prisma.payment.update({
      where: { id: payment.id },
      data: { status: targetStatus },
    }),
    prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: { processed: true },
    }),
  ];

  if (matchedAttemptId) {
    updates.push(
      prisma.paymentAttempt.update({
        where: { id: matchedAttemptId },
        data: { status: targetStatus },
      })
    );
  }

  await prisma.$transaction(updates);

  return {
    status: "PROCESSED",
    eventId: event.eventId,
    paymentId: payment.id,
    paymentStatus: targetStatus,
    message: `Payment transitioned to ${targetStatus}`,
  };
}
