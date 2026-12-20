
import { Request, Response } from "express";
import { processWithGateway } from "../services/gateway-orchestrator.service.js";
import {
  createPayment,
  getPayment,
  claimPaymentProcessing,
} from "../services/payment.service.js";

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

    if (
      typeof idempotencyKey !== "string" ||
      !idempotencyKey.trim()
    ) {
      res.status(400).json({
        status: "error",
        message: "Idempotency-Key header is required",
      });
      return;
    }

    const result = await createPayment(
      merchantId,
      amount,
      currency,
      idempotencyKey
    );

    const { payment, isNew } = result;

    let gatewayResult = null;

    if (isNew) {
  const claimed = await claimPaymentProcessing(payment.id);

  if (claimed) {
    gatewayResult = await processWithGateway(
      payment.id,
      amount,
      currency
    );
  }
}

    const updatedPayment = await getPayment(
      payment.id,
      merchantId
    );

    res.status(isNew ? 201 : 200).json({
      status: "success",
      message: isNew
        ? "Payment processed successfully"
        : "Existing payment returned",
      data: {
        payment: updatedPayment,
        gateway: gatewayResult,
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "IDEMPOTENCY_KEY_REUSED"
    ) {
      res.status(409).json({
        status: "error",
        message:
          "Idempotency key already used with different payment details",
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

    const payment = await getPayment(
      paymentId,
      merchantId
    );

    if (!payment) {
      res.status(404).json({
        status: "error",
        message: "Payment not found",
      });
      return;
    }

    res.status(200).json({
      status: "success",
      data: {
        payment,
      },
    });
  } catch (error) {
    console.error("Get payment error:", error);

    res.status(500).json({
      status: "error",
      message: "Internal server error",
    });
  }
}
