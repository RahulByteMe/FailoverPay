import "dotenv/config";

export interface AppConfig {
  port: number;
  databaseUrl: string;
  webhookSecret: string;
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  razorpayWebhookSecret?: string;
}

export function getConfig(): AppConfig {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not defined");
  }

  const rawPort = process.env.PORT ?? "3000";
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT value: ${rawPort}`);
  }

  return {
    port,
    databaseUrl,
    webhookSecret:
      process.env.WEBHOOK_SECRET ?? "fp_test_webhook_secret",
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || undefined,
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || undefined,
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || undefined,
  };
}
