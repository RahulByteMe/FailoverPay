import { Request, Response } from "express";
import { reconcileUnknownPayment } from "../services/gateway-orchestrator.service.js";

export async function handleReconcilePayment(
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

    const result = await reconcileUnknownPayment(paymentId, merchantId);

    if (result.outcome === "NOT_FOUND") {
      res.status(404).json({
        status: "error",
        message: "Payment not found",
      });
      return;
    }

    res.status(200).json({
      status: "success",
      data: result,
    });
  } catch (error) {
    console.error("Reconcile payment error:", error);

    res.status(500).json({
      status: "error",
      message: "Internal server error",
    });
  }
}
