import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import paymentRoutes from "./routes/payment.routes.js";
import webhookRoutes from "./routes/webhook.routes.js";
import { authenticateMerchant } from "./middleware/auth.middleware.js";

export function createApp() {
  const app = express();

  app.use(cors());

  // Webhook routes MUST be mounted before express.json() so raw body bytes
  // are preserved for HMAC signature verification.
  app.use("/api/v1/webhooks", webhookRoutes);

  app.use(express.json());
  app.use("/api/v1/payments", paymentRoutes);

  app.get("/health", (_req, res) => {
    res.status(200).json({
      status: "success",
      message: "FailoverPay API is running",
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/test-auth", authenticateMerchant, (req, res) => {
    res.status(200).json({
      status: "success",
      message: "Merchant authenticated successfully",
      merchantId: req.merchant?.id,
      merchantName: req.merchant?.name,
    });
  });

  app.use((_req, res) => {
    res.status(404).json({
      status: "error",
      message: "Route not found",
    });
  });

  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: Request,
      res: Response,
      _next: NextFunction
    ) => {
      if (err.type === "entity.parse.failed" || err.status === 400) {
        res.status(400).json({
          status: "error",
          message: "Malformed JSON request body",
        });
        return;
      }

      console.error("Unhandled error:", err);
      res.status(500).json({
        status: "error",
        message: "Internal server error",
      });
    }
  );

  return app;
}
