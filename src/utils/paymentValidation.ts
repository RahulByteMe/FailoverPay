export interface CreatePaymentInput {
  amount: number;
  currency: string;
  idempotencyKey: string;
}

export type ValidationResult =
  | { ok: true; data: CreatePaymentInput }
  | { ok: false; message: string };

export function validateCreatePaymentInput(
  body: unknown,
  idempotencyHeader: unknown
): ValidationResult {
  const { amount, currency = "INR" } = (body ?? {}) as {
    amount?: unknown;
    currency?: unknown;
  };

  if (
    typeof amount !== "number" ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    return {
      ok: false,
      message: "Amount must be a positive integer in paise",
    };
  }

  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    return {
      ok: false,
      message: "Invalid currency code",
    };
  }

  if (typeof idempotencyHeader !== "string" || !idempotencyHeader.trim()) {
    return {
      ok: false,
      message: "Idempotency-Key header is required",
    };
  }

  return {
    ok: true,
    data: {
      amount,
      currency,
      idempotencyKey: idempotencyHeader.trim(),
    },
  };
}
