# FailoverPay

Backend-first payment orchestration system with controlled payment-gateway failover.

> **Project status:** Planning and backend implementation in progress. This repository is an educational engineering project, not a licensed payment aggregator or a production-ready payment processor.

## Overview

FailoverPay aims to provide merchants with one unified API for initiating and tracking payments across multiple payment gateways. It uses a gateway-adapter architecture, records every payment attempt, and applies conservative failover rules to reduce the risk of duplicate charges.

## Planned technology stack

- Node.js, Express, TypeScript
- PostgreSQL and Prisma
- Jest or Vitest with Supertest
- Razorpay Test Mode and a deterministic Mock Gateway

## MVP scope

- Merchant API-key authentication
- Create-payment and retrieve-payment APIs
- Idempotency for merchant payment requests
- Gateway adapter interface and deterministic mock gateway
- Razorpay test-mode integration
- Verified webhook handling
- Explicit payment state machine and attempt history
- Safe failover only when a failure is definitive
- Automated tests and API documentation

The first milestone is backend-only. A frontend/dashboard is intentionally deferred.

## High-level flow

1. A merchant sends a payment request with an idempotency key.
2. FailoverPay authenticates the merchant and validates the request.
3. The payment service creates or retrieves the idempotent payment record.
4. A gateway adapter submits the payment and records the attempt.
5. The payment status is updated using the gateway response and verified webhooks.
6. The merchant retrieves the payment status through the unified API.

## Reliability principles

- A timeout or connection reset is an **ambiguous outcome**, not proof of payment failure. Do not blindly retry on another gateway.
- Resolve ambiguous outcomes through the original gateway's status API or a verified webhook before deciding what to do next.
- Do not claim exactly-once execution or guarantee that duplicate external charges are impossible.
- Store money as integer minor units (for example, INR paise).
- Scope every merchant-facing payment query to the authenticated merchant.
- Verify webhook signatures against the raw request body and deduplicate gateway events.
- Never store raw card data or plaintext API secrets.

## Documentation

- [Product Requirements Document](PRD.md)
- [Development Roadmap](ROADMAP.md)
- [Architecture](docs/architecture.md)
- [API Design](docs/api-design.md)
- [Logical Database Schema](docs/database-schema.md)

## Local development

Implementation setup instructions will be added as the backend foundation is built. See [ROADMAP.md](ROADMAP.md) for the planned sequence.

## Disclaimer

Use sandbox/test credentials only. This project is for learning and demonstration; it does not provide payment services, custody funds, or replace the compliance, security, operational, and certification requirements of a real payment provider.