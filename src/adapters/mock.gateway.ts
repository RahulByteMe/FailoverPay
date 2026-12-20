import {
  PaymentGateway,
  PaymentGatewayResponse,
} from "./payment-gateway.interface.js";

export class MockGateway implements PaymentGateway {
  name = "MOCK_GATEWAY";

  async processPayment(
    amount: number,
    currency: string
  ): Promise<PaymentGatewayResponse> {
    console.log(`Processing ₹${amount / 100} ${currency}`);

    return {
      status: "SUCCESS",
      gatewayReference: `mock_${Date.now()}`,
      message: "Payment successful",
    };
  }
}