export type PaymentStatus =
  | "CREATED"
  | "PROCESSING"
  | "SUCCESS"
  | "DECLINED"
  | "UNKNOWN";

const ALLOWED_TRANSITIONS: Record<PaymentStatus, ReadonlyArray<PaymentStatus>> = {
  CREATED: ["PROCESSING"],
  PROCESSING: ["SUCCESS", "DECLINED", "UNKNOWN"],
  UNKNOWN: ["SUCCESS", "DECLINED"],
  SUCCESS: [],
  DECLINED: [],
};

export function isPaymentStatus(value: string): value is PaymentStatus {
  return value in ALLOWED_TRANSITIONS;
}

export function isTerminalStatus(status: PaymentStatus): boolean {
  return status === "SUCCESS" || status === "DECLINED";
}

export function canTransitionPayment(
  from: string,
  to: PaymentStatus
): boolean {
  if (!isPaymentStatus(from)) {
    return false;
  }

  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertValidTransition(
  from: string,
  to: PaymentStatus
): void {
  if (!canTransitionPayment(from, to)) {
    throw new Error(`INVALID_STATE_TRANSITION:${from}->${to}`);
  }
}
