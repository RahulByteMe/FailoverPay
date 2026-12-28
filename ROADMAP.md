# Backend Development Roadmap

The project is intentionally backend-first. The backend MVP is now implemented with automated tests. The frontend is deferred.

## Phase 0 — Foundation
- [x] Initialize Node.js, Express, and TypeScript project
- [x] Configure environment validation and test runner
- [x] Set up PostgreSQL and Prisma
- [x] Create initial database schema and migrations
- [x] Add health endpoint

## Phase 1 — Merchant identity
- [x] Merchant model and creation/rotation utilities
- [x] API-key generation and authentication middleware
- [x] Store key hash, never plaintext secret
- [x] Test missing, invalid, and valid keys

## Phase 2 — Payment API and idempotency
- [x] Define request/response contracts
- [x] Create payment endpoint
- [x] Retrieve payment endpoint (with attempt history)
- [x] List merchant payments endpoint
- [x] Idempotency key and payload match check
- [x] Database uniqueness and atomic processing guard
- [x] Enforce merchant-scoped reads

## Phase 3 — Gateway abstraction
- [x] Define typed gateway adapter interface
- [x] Define normalized gateway outcomes (`SUCCESS`, `DECLINED`, `UNKNOWN`)
- [x] Implement deterministic Mock Gateways and adapter registry
- [x] Persist payment attempts
- [x] Test success and definitive failure paths

## Phase 4 — Razorpay test integration
- [x] Configure sandbox credentials through environment variables
- [x] Implement Razorpay adapter (`processPayment` and `checkStatus`)
- [x] Map provider responses (2xx / 4xx / 5xx / timeout) into normalized outcomes
- [x] Unit test adapter response mapping

## Phase 5 — Webhooks and state machine
- [x] Add raw-body webhook route before JSON middleware
- [x] Verify HMAC-SHA256 webhook signatures with timing-safe comparison
- [x] Persist and deduplicate provider event IDs
- [x] Define explicit allowed payment state transitions
- [x] Test duplicate, invalid, and out-of-order events

## Phase 6 — Safe failover
- [x] Define definitive versus ambiguous outcomes
- [x] Fail over only after a definitive failure (`DECLINED`)
- [x] Represent uncertain outcomes explicitly (`UNKNOWN`)
- [x] Resolve uncertain attempts through original gateway status lookup (`/reconcile`) or verified webhook
- [x] Test that `UNKNOWN` never causes blind failover

## Phase 7 — Hardening and release
- [x] Unit and HTTP integration test suite (`npm test`)
- [x] Security and merchant-isolation review
- [x] Consistent error responses and request validation
- [x] API documentation and example requests
- [x] README setup instructions

## Explicitly deferred

Second live gateway, circuit breaker, refunds, reconciliation engine, notifications, background queue, SDK, analytics, and React frontend. Avoid adding infrastructure such as Kafka, Kubernetes, or Redis before the MVP demonstrates a need.
