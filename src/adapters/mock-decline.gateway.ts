import {
  PaymentGateway,
  PaymentGatewayResponse,
} from "./payment-gateway.interface.js";

export class MockDeclineGateway implements PaymentGateway {
  name = "MOCK_DECLINE_GATEWAY";

  async processPayment(
    amount: number,
    currency: string
  ): Promise<PaymentGatewayResponse> {
    console.log(
      `Declining ₹${amount / 100} ${currency}`
    );

    return {
      status: "DECLINED",
      message: "Payment declined by mock gateway",
    };
  }
}