# Backend Development Roadmap

The project is intentionally backend-first. Complete and test each phase before moving to the next. The frontend is deferred.

## Phase 0 — Foundation
- [ ] Initialize Node.js, Express, and TypeScript project
- [ ] Configure linting, formatting, environment validation, and test runner
- [ ] Set up PostgreSQL and Prisma
- [ ] Create initial database schema and migration
- [ ] Add health endpoint

## Phase 1 — Merchant identity
- [ ] Merchant model and seed/development setup
- [ ] API-key generation and authentication middleware
- [ ] Store key hash and lookup prefix, never plaintext secret
- [ ] Test invalid, revoked, and valid keys

## Phase 2 — Payment API and idempotency
- [ ] Define request/response contracts
- [ ] Create payment endpoint
- [ ] Retrieve payment endpoint
- [ ] Idempotency key and request fingerprint
- [ ] Database uniqueness and concurrent-request tests
- [ ] Enforce merchant-scoped reads

## Phase 3 — Gateway abstraction
- [ ] Define typed gateway adapter interface
- [ ] Define normalized gateway outcomes and errors
- [ ] Implement deterministic Mock Gateway
- [ ] Persist payment attempts
- [ ] Test success and definitive failure paths

## Phase 4 — Razorpay test integration
- [ ] Configure sandbox credentials through environment variables
- [ ] Implement Razorpay adapter
- [ ] Map provider responses into normalized outcomes
- [ ] Test using sandbox credentials only

## Phase 5 — Webhooks and state machine
- [ ] Add raw-body webhook route before JSON middleware
- [ ] Verify webhook signatures
- [ ] Persist and deduplicate provider event IDs
- [ ] Define allowed payment state transitions
- [ ] Test duplicate, invalid, and out-of-order events

## Phase 6 — Safe failover
- [ ] Define definitive versus ambiguous outcomes
- [ ] Fail over only after a definitive failure
- [ ] Represent uncertain outcomes explicitly (for example, UNKNOWN or PENDING_RECONCILIATION)
- [ ] Resolve uncertain attempts through original gateway status lookup or verified webhook
- [ ] Test that timeout/connection reset never causes blind failover

## Phase 7 — Hardening and release
- [ ] Integration test suite
- [ ] Security and merchant-isolation review
- [ ] Consistent error responses and request validation
- [ ] API documentation and example requests
- [ ] README setup instructions and demo walkthrough

## Suggested 10-session plan

1. Project setup and Prisma schema
2. Merchant authentication and API keys
3. Payment APIs and idempotency
4. Gateway interface and mock adapter
5. Razorpay test integration
6. Webhooks and payment state machine
7. Safe failover and attempt tracking
8. Integration tests and security review
9. API documentation and error handling
10. README, demo, and cleanup

## Explicitly deferred

Second live gateway, circuit breaker, refunds, reconciliation engine, notifications, background queue, SDK, analytics, and React frontend. Avoid adding infrastructure such as Kafka, Kubernetes, or Redis before the MVP demonstrates a need.