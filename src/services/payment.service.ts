import { prisma } from "../config/database.js";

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

  return existingPayment;
}

  const payment = await prisma.payment.create({
    data: {
      merchantId,
      amount,
      currency,
      idempotencyKey,
    },
  });

  return payment;
}

export async function getPayment(
  paymentId: string,
  merchantId: string
) {
  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      merchantId: merchantId,
    },
  });

  return payment;
}