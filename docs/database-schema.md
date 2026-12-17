# Logical Database Schema

This is a logical starting point, not a final Prisma schema. Field names and types can be refined during implementation.

## Entities

### Merchant
- `id` — primary identifier
- `name`
- `status`
- `createdAt`, `updatedAt`

### ApiKey
- `id`
- `merchantId` — foreign key
- `prefix` — non-secret lookup prefix
- `secretHash` — hash only; never plaintext
- `status`
- `createdAt`, `revokedAt`

### Payment
- `id`
- `merchantId` — foreign key
- `orderId` — merchant reference
- `amount` — integer minor units
- `currency`
- `status`
- `createdAt`, `updatedAt`

### PaymentAttempt
- `id`
- `paymentId` — foreign key
- `gateway`
- `gatewayPaymentId` — nullable provider reference
- `attemptNumber`
- `status`
- `failureCode` / `failureMessage` — sanitized provider outcome
- `startedAt`, `completedAt`

### IdempotencyRecord
- `id`
- `merchantId`
- `key`
- `requestHash`
- `paymentId`
- `createdAt`

### WebhookEvent
- `id`
- `gateway`
- `eventId` — provider event identifier
- `paymentId` — nullable until mapped
- `processedAt`
- `receivedAt`

## Important constraints and indexes

- Unique `ApiKey.prefix` if prefixes are generated uniquely.
- Unique `(merchantId, key)` on `IdempotencyRecord`.
- Unique `(paymentId, attemptNumber)` on `PaymentAttempt`.
- Unique `(gateway, eventId)` on `WebhookEvent`.
- Index `Payment(merchantId, id)` for merchant-scoped retrieval.
- Foreign keys for all ownership relationships.

## Relationship overview

```text
Merchant 1 ---- * ApiKey
Merchant 1 ---- * Payment
Payment  1 ---- * PaymentAttempt
Payment  1 ---- 0..1 IdempotencyRecord
Gateway  1 ---- * WebhookEvent
```

## Modeling notes

- Store currency amounts as integers in minor units; never use floating point for money.
- A payment represents one logical merchant transaction; attempts represent individual provider submissions.
- Keep ambiguous attempt outcomes representable. A timeout must not be silently converted into a definitive failure.
- Apply idempotency and webhook uniqueness constraints in the database, not only in application code.
- Ensure merchant ownership is checked in the query itself, not only after fetching a payment.