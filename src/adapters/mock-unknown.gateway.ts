import {
  PaymentGateway,
  PaymentGatewayResponse,
} from "./payment-gateway.interface.js";

export class MockUnknownGateway implements PaymentGateway {
  name = "MOCK_UNKNOWN_GATEWAY";

  async processPayment(
    amount: number,
    currency: string
  ): Promise<PaymentGatewayResponse> {
    return {
      status: "UNKNOWN",
      message: "Gateway timeout: payment outcome unknown",
    };
  }
}