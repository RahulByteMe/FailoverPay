import { prisma } from "../config/database.js";
import { Prisma } from "../generated/prisma/client.js";

export async function createPayment(
  merchantId: string,
  amount: number,
  currency: string,
  idempotencyKey: string
) {
  const existingPayment = await prisma.payment.findUnique({
    where: {
      merchantId_idempotencyKey: {
        merchantId,
        idempotencyKey,
      },
    },
  });

  if (existingPayment) {
    if (
      existingPayment.amount !== amount ||
      existingPayment.currency !== currency
    ) {
      throw new Error("IDEMPOTENCY_KEY_REUSED");
    }

    return {
      payment: existingPayment,
      isNew: false,
    };
  }

  try {
    const payment = await prisma.payment.create({
      data: {
        merchantId,
        amount,
        currency,
        idempotencyKey,
      },
    });

    return {
      payment,
      isNew: true,
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const payment = await prisma.payment.findUnique({
        where: {
          merchantId_idempotencyKey: {
            merchantId,
            idempotencyKey,
          },
        },
      });

      if (payment) {
        if (
          payment.amount !== amount ||
          payment.currency !== currency
        ) {
          throw new Error("IDEMPOTENCY_KEY_REUSED");
        }

        return {
          payment,
          isNew: false,
        };
      }
    }

    throw error;
  }
}

export async function getPayment(
  paymentId: string,
  merchantId: string
) {
  return prisma.payment.findFirst({
    where: {
      id: paymentId,
      merchantId,
    },
    include: {
      attempts: {
        select: {
          id: true,
          status: true,
          gatewayReference: true,
          createdAt: true,
          gateway: {
            select: {
              name: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
}

export async function listPayments(
  merchantId: string,
  limit = 50
) {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  return prisma.payment.findMany({
    where: { merchantId },
    orderBy: { createdAt: "desc" },
    take: safeLimit,
    include: {
      attempts: {
        select: {
          id: true,
          status: true,
          gatewayReference: true,
          createdAt: true,
          gateway: {
            select: {
              name: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
}

export async function claimPaymentProcessing(
  paymentId: string
) {
  const result = await prisma.payment.updateMany({
    where: {
      id: paymentId,
      status: "CREATED",
    },
    data: {
      status: "PROCESSING",
    },
  });

  return result.count === 1;
}
