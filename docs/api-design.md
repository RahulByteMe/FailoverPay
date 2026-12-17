# Initial API Design

This document defines the intended MVP contract. Exact validation rules and provider-specific details may evolve during implementation.

## Authentication

Merchant endpoints use an API key in the request header:

```http
Authorization: Bearer <merchant_api_key>
```

Never put API keys in query parameters. Store only a secure hash of each key and a non-secret prefix for lookup.

## Create payment

```http
POST /api/v1/payments
Authorization: Bearer <merchant_api_key>
Idempotency-Key: <unique_request_key>
Content-Type: application/json
```

Example request:

```json
{
  "amount": 15000,
  "currency": "INR",
  "orderId": "order_123"
}
```

Here, amount is an integer in the currency's minor unit (15000 paise = ₹150.00).

Expected response shape:

```json
{
  "paymentId": "pay_<id>",
  "status": "PENDING",
  "amount": 15000,
  "currency": "INR",
  "orderId": "order_123"
}
```

The same idempotency key and same request must resolve to the same logical payment. Reusing a key with a different request must return a conflict.

## Retrieve payment

```http
GET /api/v1/payments/:paymentId
Authorization: Bearer <merchant_api_key>
```

The response should include the payment's current status and relevant attempt information. A merchant must never be able to retrieve another merchant's payment.

## Health check

```http
GET /health
```

Returns service health information without exposing secrets or internal configuration.

## Gateway webhook

```http
POST /api/v1/webhooks/:gateway
```

The route must receive the exact raw request body for signature verification. Verify the signature before trusting or processing event data. Persist a provider event identifier with a uniqueness constraint so repeated deliveries are harmless.

## Status and error conventions

Initial payment statuses should distinguish at least pending, successful, failed, and an unresolved/unknown outcome. Final names and transition rules will be documented with the state machine.

Use consistent JSON errors with a machine-readable code and a safe human-readable message. Do not expose stack traces, credentials, or provider secrets in API responses.

## Security notes

- Validate content type, amount, currency, and identifiers.
- Scope every payment query by authenticated merchant ID.
- Never accept raw card details.
- Do not treat a network timeout as a definitive payment failure.