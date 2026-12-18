
import { Request, Response } from "express";
import { createPayment } from "../services/payment.service.js";
import { getPayment } from "../services/payment.service.js";

export async function handleCreatePayment(
  req: Request,
  res: Response
) {
  try {
    
    const merchantId = req.merchant?.id;

    if (!merchantId) {
      res.status(401).json({
        status: "error",
        message: "Merchant authentication required",
      });
      return;
    }

    
    const { amount, currency = "INR" } = req.body;

    // 3. Validate amount
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      res.status(400).json({
        status: "error",
        message: "Amount must be a positive integer in paise",
      });
      return;
    }

   
    if (
      typeof currency !== "string" ||
      !/^[A-Z]{3}$/.test(currency)
    ) {
      res.status(400).json({
        status: "error",
        message: "Invalid currency code",
      });
      return;
    }

    
   const idempotencyKey = req.headers["idempotency-key"];

if (typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
  res.status(400).json({
    status: "error",
    message: "Idempotency-Key header is required",
  });
  return;
}

const payment = await createPayment(
  merchantId,
  amount,
  currency,
  idempotencyKey
);

    
    res.status(201).json({
      status: "success",
      message: "Payment created successfully",
      data: payment,
    });

  } catch (error) {
  if (
    error instanceof Error &&
    error.message === "IDEMPOTENCY_KEY_REUSED"
  ) {
    res.status(409).json({
      status: "error",
      message: "Idempotency key already used with different payment details",
    });
    return;
  }

  console.error("Create payment error:", error);

  res.status(500).json({
    status: "error",
    message: "Internal server error",
  });
}
}

export async function handleGetPayment(
  req: Request,
  res: Response
) {
  try {
    const merchantId = req.merchant?.id;
    const paymentId = req.params.paymentId;

    if (!merchantId) {
      res.status(401).json({
        status: "error",
        message: "Merchant authentication required",
      });
      return;
    }

    if (typeof paymentId !== "string") {
      res.status(400).json({
        status: "error",
        message: "Invalid payment ID",
      });
      return;
    }

    const payment = await getPayment(paymentId, merchantId);

    if (!payment) {
      res.status(404).json({
        status: "error",
        message: "Payment not found",
      });
      return;
    }

    res.status(200).json({
      status: "success",
      data: payment,
    });
  } catch (error) {
    console.error("Get payment error:", error);
    res.status(500).json({
      status: "error",
      message: "Internal server error",
    });
  }
}
