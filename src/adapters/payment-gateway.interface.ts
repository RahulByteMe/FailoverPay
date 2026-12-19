export interface PaymentGateway {
  name: string;

  processPayment(
    amount: number,
    currency: string
  ): Promise<PaymentGatewayResponse>;
}

export interface PaymentGatewayResponse {
  success: boolean;
  gatewayReference?: string;
  message?: string;
}