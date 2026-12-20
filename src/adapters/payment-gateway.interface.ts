export type GatewayPaymentStatus =
  | "SUCCESS"
  | "DECLINED"
  | "UNKNOWN";

export interface PaymentGateway {
  name: string;

  processPayment(
    amount: number,
    currency: string
  ): Promise<PaymentGatewayResponse>;
}

export interface PaymentGatewayResponse {
  status: GatewayPaymentStatus;
  gatewayReference?: string;
  message?: string;
}