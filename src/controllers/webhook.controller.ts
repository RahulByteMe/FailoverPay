import { Request, Response } from "express";
import { getConfig } from "../config/env.js";
import { verifyWebhookSignature } from "../utils/webhookSignature.js";
import { processWebhookEvent } from "../services/webhook.service.js";

interface WebhookPayload {
  eventId?: string;
  event?: string;
  eventType?: string;
  paymentId?: string;
  gatewayReference?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
      };
    };
  };
}

function getSecretForGateway(gateway: string): string | undefined {
  const config = getConfig();
  if (gateway.toUpperCase() === "RAZORPAY") {
    return config.razorpayWebhookSecret ?? config.webhookSecret;
  }
  return config.webhookSecret;
}

export async function handleWebhook(req: Request, res: Response) {
  try {
    const gatewayParam = req.params.gateway;
    if (typeof gatewayParam !== "string" || !gatewayParam.trim()) {
      res.status(400).json({
        status: "error",
        message: "Gateway name is required",
      });
      return;
    }

    const gateway = gatewayParam.toUpperCase();
    const rawBody = req.body;

    if (!Buffer.isBuffer(rawBody)) {
      res.status(400).json({
        status: "error",
        message: "Webhook requires raw JSON body",
      });
      return;
    }

    const signatureHeader =
      (req.headers["x-razorpay-signature"] as string | undefined) ??
      (req.headers["x-webhook-signature"] as string | undefined);

    const secret = getSecretForGateway(gateway);

    if (!secret || !verifyWebhookSignature(rawBody, signatureHeader, secret)) {
      res.status(401).json({
        status: "error",
        message: "Invalid webhook signature",
      });
      return;
    }

    let parsed: WebhookPayload;
    try {
      parsed = JSON.parse(rawBody.toString("utf8")) as WebhookPayload;
    } catch {
      res.status(400).json({
        status: "error",
        message: "Invalid JSON payload",
      });
      return;
    }

    const headerEventId = req.headers["x-razorpay-event-id"];
    const eventId =
      parsed.eventId ??
      (typeof headerEventId === "string" ? headerEventId : undefined);
    const eventType = parsed.eventType ?? parsed.event;

    if (!eventId || !eventType) {
      res.status(400).json({
        status: "error",
        message: "Webhook eventId and eventType are required",
      });
      return;
    }

    const gatewayReference =
      parsed.gatewayReference ??
      parsed.payload?.payment?.entity?.order_id ??
      parsed.payload?.payment?.entity?.id;

    const result = await processWebhookEvent({
      gateway,
      eventId,
      eventType,
      paymentId: parsed.paymentId,
      gatewayReference,
    });

    res.status(200).json({
      status: "success",
      data: result,
    });
  } catch (error) {
    console.error("Webhook processing error:", error);
    res.status(500).json({
      status: "error",
      message: "Internal server error",
    });
  }
}
