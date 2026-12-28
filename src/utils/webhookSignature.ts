import { createHmac, timingSafeEqual } from "crypto";

export function computeWebhookSignature(
  rawBody: Buffer | string,
  secret: string
): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifyWebhookSignature(
  rawBody: Buffer,
  signature: string | undefined,
  secret: string
): boolean {
  if (!signature || !secret) {
    return false;
  }

  const normalizedSignature = signature.startsWith("sha256=")
    ? signature.slice("sha256=".length)
    : signature;

  const expectedHex = computeWebhookSignature(rawBody, secret);

  const providedBuffer = Buffer.from(normalizedSignature, "utf8");
  const expectedBuffer = Buffer.from(expectedHex, "utf8");

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
}
