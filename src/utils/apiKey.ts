import { randomBytes, createHash } from "crypto";

export function generateApiKey(): string {
  return `fp_test_${randomBytes(32).toString("hex")}`;// bcz we r using test mode gateways so we r giving fp_test_ prefix
}

export function hashApiKey(apiKey: string): string {
  return createHash("sha256").update(apiKey).digest("hex");
}