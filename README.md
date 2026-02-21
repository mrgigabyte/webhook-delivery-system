# Webhook Delivery & Retry System

> Enterprise-grade event notification infrastructure with guaranteed delivery, HMAC-SHA256 signing, exponential backoff, Dead Letter Queue, and multi-tenant isolation.

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
4. [Quick Start](#4-quick-start)
5. [API Reference](#5-api-reference)
6. [Security — Payload Signing](#6-security--payload-signing)
7. [Retry Strategy & Backoff](#7-retry-strategy--backoff)
8. [Dead Letter Queue (DLQ)](#8-dead-letter-queue-dlq)
9. [Multi-Tenant Isolation](#9-multi-tenant-isolation)
10. [Configuration](#10-configuration)
11. [Running Tests](#11-running-tests)
12. [Architecture Decisions](#12-architecture-decisions)

---

## 1. Overview

This system enables third-party applications to receive real-time event notifications from the platform (contact creation, deal closure, invoice payment, etc.) via HTTP webhooks.

**Core capabilities:**

| Capability | Detail |
|---|---|
| **Delivery guarantee** | At-least-once with idempotency keys |
| **Signing** | HMAC-SHA256 with timestamp (replay-attack resistant) |
| **Retries** | Up to 7 attempts with exponential backoff + ±20% jitter |
| **Backoff span** | ~30 seconds → ~8.5 hours per-attempt, ~24 hours total |
| **DLQ** | Permanent store after max retries, with manual replay |
| **Fan-out** | Each subscriber gets its own independent delivery job |
| **Auto-disable** | Endpoints failing repeatedly are auto-disabled with notification |
| **Observability** | Per-delivery logs, attempt history, tenant stats |

---

## 2. Architecture

### System Flow

```
┌──────────────────────────────────────────────────────┐
│           Event Producers (CRM / Pipeline / etc.)    │
└──────────────────────┬───────────────────────────────┘
                       │ POST /api/events/publish
                       ▼
┌──────────────────────────────────────────────────────┐
│                  Events Service                       │
│  1. Build event envelope (id, type, tenantId, data)  │
│  2. Resolve matching subscriptions from DB            │
│  3. Fan-out: one delivery job per subscription        │
└──────────────────────┬───────────────────────────────┘
                       │ enqueue to BullMQ
                       ▼
┌──────────────────────────────────────────────────────┐
│            webhook.delivery Queue (Redis/BullMQ)      │
└──────────────────────┬───────────────────────────────┘
                       ▼
┌──────────────────────────────────────────────────────┐
│               DeliveryProcessor (Worker)              │
│  1. Fetch subscription + secret                       │
│  2. Sign payload (HMAC-SHA256 + timestamp)            │
│  3. POST to endpoint URL (5s timeout)                 │
│  4. Log attempt to webhook_deliveries table           │
│  5a. SUCCESS → reset failure count                    │
│  5b. FAILURE → schedule retry (backoff) or DLQ        │
└────────────┬──────────────────────────┬───────────────┘
             │ success                   │ failure (attempt < 7)
             ▼                           ▼
   ┌─────────────────┐       ┌───────────────────────────┐
   │  delivery log   │       │  webhook.retry Queue      │
   │  status=success │       │  (delayed by backoff)     │
   └─────────────────┘       └───────────────┬───────────┘
                                             │ re-enqueue to delivery queue
                                             ▼
                                     (loops back above)
                                             │
                                    max attempts exceeded
                                             ▼
                              ┌──────────────────────────┐
                              │  webhook.dlq Queue +      │
                              │  webhook_dlq_entries DB   │
                              │  → Dashboard / Replay     │
                              └──────────────────────────┘
```

### Layer Responsibilities

```
┌──────────────────────────────────────────────────────┐
│                   API Layer                           │  ← HTTP controllers, DTOs, Swagger
├──────────────────────────────────────────────────────┤
│              Background Workers Layer                 │  ← DeliveryProcessor, RetryProcessor
├──────────────────────────────────────────────────────┤
│           Shared Services (Queue + Signing)           │  ← QueueService, SigningService
├──────────────────────────────────────────────────────┤
│                   Core Layer                          │  ← Database module, entities
├──────────────────────────────────────────────────────┤
│                  Common Layer                         │  ← Enums, types, filters, interceptors
└──────────────────────────────────────────────────────┘
```

---
---

## 3. Quick Start

### Run with Docker

```bash
# Clone and enter project
git clone <repo-url>
cd webhook-delivery-system

# Copy env
cp .env.example .env

# Start everything (Postgres + Redis + App)
docker-compose up -d

# View logs
docker-compose logs -f app
```

App will be running at **http://localhost:3000**  
Swagger docs at **http://localhost:3000/api/docs**

### Run Locally

```bash
# Install dependencies
npm install

# Start Postgres + Redis only
docker-compose up -d postgres redis

# Copy and configure env
cp .env.example .env

# Start in development mode (hot reload)
npm run start:dev
```

---

## 4. API Reference

All requests require the `X-Tenant-ID` header for multi-tenant routing.  
Full interactive docs available at `/api/docs` (Swagger UI).

### Subscriptions

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/subscriptions` | Register a new webhook endpoint |
| `GET` | `/api/subscriptions` | List all subscriptions |
| `GET` | `/api/subscriptions/:id` | Get a single subscription |
| `PATCH` | `/api/subscriptions/:id/disable` | Disable an endpoint |
| `PATCH` | `/api/subscriptions/:id/enable` | Re-enable an endpoint |
| `DELETE` | `/api/subscriptions/:id` | Delete a subscription |

**Register a subscription:**
```bash
curl -X POST http://localhost:3000/api/subscriptions \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: tenant-abc" \
  -d '{
    "endpointUrl": "https://myapp.com/webhooks",
    "secret": "my-secret-key-at-least-16-chars",
    "events": ["contact.created", "deal.won"],
    "description": "My CRM integration"
  }'
```

### Events

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/events/publish` | Publish a domain event (internal) |

**Publish an event:**
```bash
curl -X POST http://localhost:3000/api/events/publish \
  -H "Content-Type: application/json" \
  -d '{
    "type": "contact.created",
    "tenantId": "tenant-abc",
    "data": {
      "id": "con_987xyz",
      "email": "jane@example.com",
      "name": "Jane Smith"
    }
  }'
```

### Deliveries

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/deliveries/subscription/:id` | Delivery log for a subscription |
| `GET` | `/api/deliveries/:deliveryId/attempts` | All retry attempts for a delivery |
| `GET` | `/api/deliveries/stats/summary` | Success/failure stats (last 24h) |

### Dead Letter Queue

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/dlq` | List all DLQ entries |
| `GET` | `/api/dlq/:id` | Get a single DLQ entry |
| `POST` | `/api/dlq/:id/replay` | Replay a single failed delivery |
| `POST` | `/api/dlq/replay/all` | Bulk replay all un-replayed entries |

---

## 5. Security — Payload Signing

Every outbound webhook is signed using **HMAC-SHA256**. The signature covers both the request body and a Unix timestamp, preventing both tampering and replay attacks.

### How it works

```
message = "${timestamp}.${rawBody}"
signature = HMAC-SHA256(secret, message)
```

### Outbound headers

| Header | Value | Purpose |
|--------|-------|---------|
| `X-Webhook-ID` | `whk_01HXY...` | Stable delivery ID (same across all retries) — use for idempotency |
| `X-Webhook-Timestamp` | `1708508400` | Unix timestamp at signing time |
| `X-Webhook-Signature` | `sha256=a3f9...` | HMAC-SHA256 of `timestamp.body` |
| `X-Webhook-Event` | `contact.created` | Event type string |
| `X-Webhook-Attempt` | `2` | Current attempt number (1-indexed) |
| `Content-Type` | `application/json` | Always JSON |


---

## 6. Retry Strategy & Backoff

Failed deliveries are automatically retried up to **7 attempts** using exponential backoff with ±20% random jitter (to prevent thundering herd). Check the file backoff.util.ts. I have added the code there for this implementation


### Retry schedule

| Attempt | Base Delay | With Jitter | Cumulative |
|---------|-----------|-------------|-----------|
| 1 (initial) | immediate | immediate | 0 min |
| 2 | 30 seconds | 24–36s | ~30 sec |
| 3 | 2 minutes | 1m 36s–2m 24s | ~2.5 min |
| 4 | 8 minutes | 6m 24s–9m 36s | ~10 min |
| 5 | 32 minutes | 25–38 min | ~42 min |
| 6 | ~2.1 hours | 1.7–2.5h | ~3 hr |
| 7 | ~8.5 hours | 6.8–10.2h | ~11 hr |
| → DLQ | — | — | ~24 hr total |

A delivery is considered failed if the endpoint returns a non-2xx response, times out (5s hard limit), or throws a network error.

---

## 7. Dead Letter Queue (DLQ)

After 7 failed delivery attempts, the event is moved to the Dead Letter Queue:
- Written to the `webhook_dlq_entries` PostgreSQL table
- Also enqueued to the `webhook.dlq` BullMQ queue for monitoring

Engineers and tenant admins can:
- **Inspect** failed events via `GET /api/dlq`
- **Replay** individual events via `POST /api/dlq/:id/replay`
- **Bulk replay** all pending entries via `POST /api/dlq/replay/all`

When replaying, the delivery attempt counter resets to 1 and the full retry cycle runs again.

---

## 8. Multi-Tenant Isolation

- All database queries are scoped by `tenantId`
- Events are partitioned by `tenantId` so one tenant's event storm cannot block others
- Each subscription-event pair is an independent queue job — a slow endpoint for Tenant A never delays Tenant B
- A per-tenant concurrency semaphore can be applied at the queue level (configurable in BullMQ worker options)

---

## 9. Configuration

All configuration via environment variables (see `.env.example`):

## 10. Running Tests

```bash
# Unit tests
npm run test

# With coverage
npm run test:cov

# Watch mode
npm run test:watch
```

Key test files:
- `src/shared/signing/signing.service.spec.ts` — HMAC signing, verification, replay protection
- `src/shared/queue/backoff.util.spec.ts` — Backoff formula correctness

---

## 12. Architecture Decisions

| Decision | Chosen | Rationale |
|----------|--------|-----------|
| **Retry storage** | BullMQ delayed jobs (Redis) | Native delay support, zero polling loop, no cron needed |
| **Fan-out model** | Separate job per subscription | Isolation — one slow endpoint can't block others |
| **Signing algorithm** | HMAC-SHA256 + timestamp | Industry standard (Stripe, GitHub). Fast, simple for receivers to verify |
| **DLQ storage** | BullMQ queue + PostgreSQL table | Queue enables redriving; Postgres enables dashboard queries and bulk replay |
| **Delivery semantics** | At-least-once | Exactly-once at HTTP level is impossible without receiver cooperation. Stable `X-Webhook-ID` enables receiver-side deduplication |
| **Multi-tenant isolation** | Per-tenant partition key + independent jobs | One tenant's event storm doesn't degrade others |
| **Auto-disable** | After N consecutive DLQ events | Prevents hammering permanently dead endpoints; re-enable via API or dashboard |

---

## Supported Event Types

| Event | Trigger |
|-------|---------|
| `contact.created` | New contact record inserted |
| `contact.updated` | Contact fields modified |
| `contact.deleted` | Contact removed |
| `pipeline.stage_changed` | Deal moves to new pipeline stage |
| `pipeline.created` | New pipeline created |
| `deal.won` | Deal marked as won |
| `deal.lost` | Deal marked as lost |
| `task.completed` | Task marked complete |
| `invoice.paid` | Payment received |

New event types can be added by updating the `EventType` enum — no changes needed to the Dispatcher, Subscription Store, or delivery workers.

---