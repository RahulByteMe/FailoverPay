# FailoverPay

Backend-first payment orchestration system with controlled payment-gateway failover.

> **Project status:** Backend MVP complete with automated unit and HTTP integration tests. This repository is an educational engineering project, not a licensed payment aggregator or a production-ready payment processor.

## Overview

FailoverPay provides merchants with one unified API for initiating and tracking payments across multiple payment gateways. It uses a gateway-adapter architecture, records every payment attempt, verifies raw-body webhooks, and applies conservative failover rules to reduce the risk of duplicate charges.

## Technology stack

- Node.js, Express 5, TypeScript
- PostgreSQL and Prisma 7 (`@prisma/adapter-pg`)
- Node built-in test runner (`node:test`) with `tsx`
- Razorpay Test Mode adapter and deterministic Mock Gateways

## Features implemented

- Merchant API-key authentication (`Authorization: Bearer fp_test_...`) with SHA-256 hashing
- Create payment (`POST /api/v1/payments`), list payments (`GET /api/v1/payments`), and retrieve payment with attempt history (`GET /api/v1/payments/:paymentId`)
- Idempotency enforcement via database unique `(merchantId, idempotencyKey)` and atomic processing guard
- Merchant-scoped reads and strict merchant isolation
- Database-driven gateway priority and adapter registry (`MOCK_GATEWAY`, `MOCK_DECLINE_GATEWAY`, `MOCK_UNKNOWN_GATEWAY`, `RAZORPAY`)
- Controlled failover: fails over on definitive `DECLINED`, stops immediately on ambiguous `UNKNOWN`
- Reconciliation endpoint (`POST /api/v1/payments/:paymentId/reconcile`) for `UNKNOWN` payments via provider status lookup
- Raw-body HMAC-SHA256 webhook verification (`POST /api/v1/webhooks/:gateway`) with `WebhookEvent` deduplication
- Explicit payment state machine (`CREATED -> PROCESSING -> SUCCESS | DECLINED | UNKNOWN -> SUCCESS | DECLINED`)
- Consistent JSON error handling (including 400 for malformed JSON and 404 for unknown routes)
- 24 automated unit and HTTP integration tests

## Environment variables

Create a `.env` file in the project root:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/failoverpay"
PORT=3000
WEBHOOK_SECRET="fp_test_webhook_secret"

# Optional: Razorpay Test Mode credentials
RAZORPAY_KEY_ID="rzp_test_..."
RAZORPAY_KEY_SECRET="..."
RAZORPAY_WEBHOOK_SECRET="..."
```

## Local development

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npx tsx src/services/registerGateways.ts
npm run dev
```

## Scripts

- `npm run dev` — start dev server with hot reload (`tsx watch src/server.ts`)
- `npm run build` — compile TypeScript to `dist/`
- `npm start` — run compiled production server
- `npm test` — run all unit and HTTP integration tests

## API endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | None | Service health check |
| `GET` | `/test-auth` | Bearer API Key | Verify merchant authentication |
| `POST` | `/api/v1/payments` | Bearer API Key + `Idempotency-Key` | Create and process a payment (amount in integer paise) |
| `GET` | `/api/v1/payments` | Bearer API Key | List payments for authenticated merchant |
| `GET` | `/api/v1/payments/:paymentId` | Bearer API Key | Retrieve a payment and its gateway attempts |
| `POST` | `/api/v1/payments/:paymentId/reconcile` | Bearer API Key | Resolve an `UNKNOWN` payment via provider status lookup |
| `POST` | `/api/v1/webhooks/:gateway` | HMAC-SHA256 signature header | Receive and deduplicate raw-body gateway webhooks |

### Example: Create payment

```bash
curl -X POST http://localhost:3000/api/v1/payments \
  -H "Authorization: Bearer fp_test_your_key" \
  -H "Idempotency-Key: order-123-attempt-1" \
  -H "Content-Type: application/json" \
  -d '{"amount": 15000, "currency": "INR"}'
```

### Example: Send signed webhook

Compute `HMAC-SHA256(rawBody, WEBHOOK_SECRET)` and send it in `x-webhook-signature` (or `x-razorpay-signature` for Razorpay).

## Reliability principles

- A timeout, connection reset, or 5xx response is an **ambiguous outcome** (`UNKNOWN`), not proof of payment failure. FailoverPay stops failover immediately rather than blindly retrying on another gateway.
- Ambiguous outcomes are resolved through the original gateway's status lookup (`reconcile`) or a verified webhook.
- Store money as integer minor units (e.g., INR paise).
- Scope every merchant-facing payment query to the authenticated merchant.
- Verify webhook signatures against the raw request body before JSON parsing and deduplicate events in the database.
- Never store raw card data or plaintext API secrets.

## Documentation

- [Product Requirements Document](PRD.md)
- [Development Roadmap](ROADMAP.md)
- [Architecture](docs/architecture.md)
- [API Design](docs/api-design.md)
- [Logical Database Schema](docs/database-schema.md)

## Disclaimer

Use sandbox/test credentials only. This project is for learning and demonstration; it does not provide payment services, custody funds, or replace the compliance, security, operational, and certification requirements of a real payment provider.
