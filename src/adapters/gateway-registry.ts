import { PaymentGateway } from "./payment-gateway.interface.js";
import { MockGateway } from "./mock.gateway.js";
import { MockDeclineGateway } from "./mock-decline.gateway.js";
import { MockUnknownGateway } from "./mock-unknown.gateway.js";
import { RazorpayGateway } from "./razorpay.gateway.js";

const DEFAULT_FACTORIES: Record<string, () => PaymentGateway> = {
  MOCK_GATEWAY: () => new MockGateway(),
  MOCK_DECLINE_GATEWAY: () => new MockDeclineGateway(),
  MOCK_UNKNOWN_GATEWAY: () => new MockUnknownGateway(),
  RAZORPAY: () => new RazorpayGateway(),
};

export function resolveGatewayAdapter(
  name: string
): PaymentGateway | null {
  const factory = DEFAULT_FACTORIES[name.toUpperCase()];
  return factory ? factory() : null;
}

export function getRegisteredGatewayNames(): string[] {
  return Object.keys(DEFAULT_FACTORIES);
}
