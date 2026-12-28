export type GatewayPaymentStatus =
  | "SUCCESS"
  | "DECLINED"
  | "UNKNOWN";

export interface PaymentGatewayResponse {
  status: GatewayPaymentStatus;
  gatewayReference?: string;
  message?: string;
}

export interface PaymentGateway {
  name: string;

  processPayment(
    amount: number,
    currency: string
  ): Promise<PaymentGatewayResponse>;

  checkStatus?(
    gatewayReference: string
  ): Promise<PaymentGatewayResponse>;
}
