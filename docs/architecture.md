# Architecture

## Architectural style

Start with a **modular monolith**: one deployable Node.js/Express application with clear internal modules. This keeps the MVP understandable and testable without introducing distributed-system complexity.

## High-level request flow

```text
Merchant
   |
   | HTTPS + API key + Idempotency-Key
   v
Express API
   |
   v
Authentication + Validation
   |
   v
Payment Service -----> PostgreSQL
   |
   v
Gateway Orchestrator
   |
   +----> Mock Gateway Adapter
   |
   +----> Razorpay Adapter (test mode)
   |
   v
Attempt Result -----> Payment State Machine
                           ^
                           |
Gateway Webhook -> Signature Verification -> Event Deduplication
```

## Suggested module boundaries

- **API layer:** routes, request validation, response formatting, middleware.
- **Merchant/auth module:** merchant lookup and API-key verification.
- **Payment module:** create/retrieve use cases and payment state transitions.
- **Idempotency module:** key lookup, request fingerprint, and replay behavior.
- **Gateway module:** adapter contract, provider adapters, orchestration policy.
- **Webhook module:** raw-body signature verification, event persistence, deduplication.
- **Persistence module:** Prisma models and database access.
- **Observability:** structured logs and correlation identifiers.

## Important design decisions

1. **One payment, many attempts:** a payment is the merchant-facing logical transaction; each provider submission is a separate attempt.
2. **Provider isolation:** provider-specific request/response formats stay inside their adapters.
3. **Conservative failover:** only a definitive failure can authorize another gateway attempt.
4. **Ambiguous outcomes:** timeout and connection reset do not prove that the provider did not process the payment. Keep the payment unresolved until the original provider is checked or a verified webhook arrives.
5. **Webhook safety:** capture the raw body before JSON parsing, verify the signature, then deduplicate and process the event.
6. **Merchant isolation:** every payment lookup includes the authenticated merchant identifier.
7. **Money representation:** use integer minor units, not floating-point currency values.

## Reliability boundary

The system can make its own API idempotent and can avoid knowingly retrying uncertain operations. It cannot promise exactly-once execution by an external payment gateway or guarantee that duplicate external charges are impossible. Provider idempotency support and status-query behavior must be evaluated per adapter.