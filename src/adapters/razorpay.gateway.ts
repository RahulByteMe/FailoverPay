import {
  PaymentGateway,
  PaymentGatewayResponse,
} from "./payment-gateway.interface.js";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

export interface RazorpayGatewayOptions {
  keyId?: string;
  keySecret?: string;
  timeoutMs?: number;
}

interface RazorpayOrderResponse {
  id: string;
  status: string;
  error?: {
    code?: string;
    description?: string;
  };
}

export class RazorpayGateway implements PaymentGateway {
  name = "RAZORPAY";
  private readonly keyId?: string;
  private readonly keySecret?: string;
  private readonly timeoutMs: number;

  constructor(options: RazorpayGatewayOptions = {}) {
    this.keyId = options.keyId ?? process.env.RAZORPAY_KEY_ID;
    this.keySecret = options.keySecret ?? process.env.RAZORPAY_KEY_SECRET;
    this.timeoutMs = options.timeoutMs ?? 8000;
  }

  private getAuthHeader(): string {
    const credentials = Buffer.from(
      `${this.keyId}:${this.keySecret}`
    ).toString("base64");
    return `Basic ${credentials}`;
  }

  async processPayment(
    amount: number,
    currency: string
  ): Promise<PaymentGatewayResponse> {
    if (!this.keyId || !this.keySecret) {
      return {
        status: "DECLINED",
        message: "Razorpay sandbox credentials are not configured",
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${RAZORPAY_API_BASE}/orders`, {
        method: "POST",
        headers: {
          Authorization: this.getAuthHeader(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount,
          currency,
          receipt: `fp_${Date.now()}`,
        }),
        signal: controller.signal,
      });

      const body = (await response.json()) as RazorpayOrderResponse;

      if (response.ok && body.id) {
        return {
          status: "SUCCESS",
          gatewayReference: body.id,
          message: `Razorpay order created (${body.status})`,
        };
      }

      if (response.status >= 400 && response.status < 500) {
        return {
          status: "DECLINED",
          message:
            body.error?.description ??
            `Razorpay rejected request (${response.status})`,
        };
      }

      // 5xx responses are ambiguous — do not blindly fail over
      return {
        status: "UNKNOWN",
        gatewayReference: body.id,
        message: `Razorpay server error (${response.status}): outcome unknown`,
      };
    } catch (error) {
      // Timeout, abort, or network failure is ambiguous
      const reason =
        error instanceof Error ? error.message : "Network error";
      return {
        status: "UNKNOWN",
        message: `Razorpay request ambiguous: ${reason}`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async checkStatus(
    gatewayReference: string
  ): Promise<PaymentGatewayResponse> {
    if (!this.keyId || !this.keySecret) {
      return {
        status: "UNKNOWN",
        gatewayReference,
        message: "Razorpay sandbox credentials are not configured",
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(
        `${RAZORPAY_API_BASE}/orders/${encodeURIComponent(gatewayReference)}`,
        {
          method: "GET",
          headers: {
            Authorization: this.getAuthHeader(),
          },
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        return {
          status: "UNKNOWN",
          gatewayReference,
          message: `Unable to resolve Razorpay order status (${response.status})`,
        };
      }

      const body = (await response.json()) as RazorpayOrderResponse;

      if (body.status === "paid") {
        return {
          status: "SUCCESS",
          gatewayReference: body.id,
          message: "Payment confirmed paid by Razorpay",
        };
      }

      if (body.status === "attempted") {
        return {
          status: "UNKNOWN",
          gatewayReference: body.id,
          message: "Payment still attempted/pending at Razorpay",
        };
      }

      return {
        status: "UNKNOWN",
        gatewayReference: body.id,
        message: `Razorpay order status: ${body.status}`,
      };
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Network error";
      return {
        status: "UNKNOWN",
        gatewayReference,
        message: `Razorpay status lookup failed: ${reason}`,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
