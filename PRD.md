# Product Requirements Document — FailoverPay

## 1. Overview

FailoverPay is a backend-first payment orchestration learning project. It exposes a unified merchant API and routes payment requests through gateway adapters. The MVP uses a deterministic mock gateway and Razorpay Test Mode.

## 2. Problem

A merchant integrating multiple payment providers must handle different APIs, status models, errors, and webhook formats. FailoverPay explores how a unified layer can simplify that integration while maintaining a reliable record of payment attempts.

## 3. Goals

- Provide a consistent API for creating and retrieving payments.
- Support multiple gateways through a common adapter contract.
- Prevent duplicate logical payment creation through idempotency.
- Maintain payment state and a complete attempt history.
- Process authenticated, deduplicated gateway webhooks.
- Apply conservative failover rules that account for ambiguous outcomes.
- Demonstrate the design with automated tests.

## 4. Non-goals for the MVP

- A production payment aggregator or payment facilitator.
- Handling or storing raw card data.
- Frontend dashboard.
- Refunds, settlement, payouts, or reconciliation automation.
- Multiple live gateway integrations.
- Distributed microservices, Kafka, Kubernetes, or a separate job queue.

## 5. Users

**Merchant/developer:** authenticates with an API key, creates payments, and retrieves payment status.

**Project maintainer:** configures sandbox gateways, inspects attempts, and maintains the service.

## 6. Functional requirements

### FR-1: Merchant authentication
- Every merchant API request must be authenticated with an API key.
- Store only a cryptographic hash of the secret, plus a non-secret lookup prefix.
- Reject invalid, revoked, or inactive keys.

### FR-2: Create payment
- Accept amount, currency, and the merchant's order/reference identifier.
- Validate amount and supported currency.
- Return a stable payment identifier and current status.
- Store amount in integer minor units.

### FR-3: Idempotency
- Require an idempotency key for payment creation.
- Same key and same request must resolve to the same logical payment.
- Same key with a different request must be rejected.
- Enforce uniqueness in the database to handle concurrent requests safely.

### FR-4: Payment retrieval
- Return payment details and attempt summary.
- A merchant may retrieve only its own payments.

### FR-5: Gateway adapters
- Define a provider-independent adapter contract.
- Implement a deterministic mock adapter.
- Integrate Razorpay in test mode.

### FR-6: Webhooks
- Verify signatures using the exact raw request body.
- Persist gateway event identifiers with a uniqueness constraint.
- Process duplicate deliveries idempotently.
- Apply valid events to the payment state machine.

### FR-7: Attempts and failover
- Persist each gateway attempt, provider reference, outcome, and timestamps.
- Fail over only after a definitive failure that establishes the original attempt did not succeed.
- Treat timeout, connection reset, and uncertain provider responses as ambiguous. Mark the payment for status resolution; do not immediately submit it to another gateway.

## 7. Non-functional requirements

- **Security:** API-key hashing, merchant-level data isolation, webhook verification, input validation, no raw card storage.
- **Reliability:** database constraints for idempotency and webhook deduplication; explicit state transitions.
- **Maintainability:** modular monolith, typed gateway contract, clear service boundaries.
- **Testability:** deterministic mock gateway and automated unit/integration tests.
- **Observability:** structured logs with internal payment and attempt identifiers; never log secrets.

## 8. Acceptance criteria

- An unauthenticated merchant request is rejected.
- A merchant cannot access another merchant's payment.
- Repeating a create request with the same idempotency key and payload does not create another logical payment.
- Reusing the key with a different payload returns a conflict.
- Each gateway submission creates an attempt record.
- Invalid webhook signatures are rejected.
- Duplicate webhook events do not apply the same state change twice.
- An ambiguous gateway result does not trigger blind failover.
- Tests cover success, definitive failure, duplicate requests, duplicate webhooks, and ambiguous outcomes.

## 9. Key risks

| Risk | Mitigation |
|---|---|
| Duplicate external charge after uncertain response | Do not fail over on ambiguous outcomes; resolve original attempt first |
| Concurrent duplicate requests | Database uniqueness constraints and transaction-safe handling |
| Forged webhook | Verify signature against raw body |
| Cross-merchant data exposure | Scope queries by authenticated merchant ID |
| Provider-specific behavior leaks into core | Keep provider logic inside adapters |

## 10. Future scope

After the backend MVP is stable: second real gateway, circuit breaker, refunds, reconciliation, notifications, SDK, analytics, and frontend dashboard.