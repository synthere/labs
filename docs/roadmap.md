# Public Roadmap

This document is the **public backlog and roadmap** for SynthereLabs. Items here are open for discussion; priorities may shift as the product evolves.

**How to engage:** open a [GitHub Issue](https://github.com/synthere/labs/issues) to discuss scope, or reference an item ID in a pull request description.

Status convention:

- `todo`
- `in_progress`
- `blocked`
- `done`

## 1. Real Payment Integration

SynthereLabs already has credit wallets, ledgers, purchase persistence, and development mocks. The next major step is integrating a real payment provider.

### 1.1 Payment orchestration and domain model

- [todo][P0] Define the payment state machine: `created -> pending -> succeeded | failed | refunded | disputed`
- [todo][P0] Introduce a durable payment-order entity such as `payment_orders`
- [todo][P0] Define package and price-snapshot rules so credits are calculated server-side

### 1.2 Provider integration

- [todo][P0] Add a checkout-session creation API
- [todo][P0] Add a payment webhook endpoint with signature verification and replay protection
- [todo][P0] Make provider events idempotent
- [todo][P1] Introduce a provider adapter boundary for Stripe and other providers

### 1.3 Credit application and accounting integrity

- [todo][P0] Apply purchased credits only from verified payment-success events
- [todo][P0] Add reconciliation fields linking payment events to ledger entries
- [todo][P1] Support refunds and disputes with reversible accounting

### 1.4 Security and configuration

- [todo][P0] Harden production secret management
- [todo][P0] Prevent development-only payment mocks in production
- [todo][P1] Add baseline payment risk controls

### 1.5 Product and UX

- [todo][P1] Replace placeholder purchase messaging with a real purchase flow
- [todo][P1] Add payment result pages and state polling
- [todo][P2] Show recent payment history in the finance surface

### 1.6 Observability, testing, and rollout

- [todo][P0] Add end-to-end payment tests
- [todo][P0] Add alerts for failed signatures and accounting mismatches
- [todo][P1] Write rollback and production rollout runbooks

## 2. Performance and App-Shell Follow-Up

Some earlier performance ideas were never fully productized and should remain visible.

- [todo][P1] Further slim the app shell and evaluate smaller client islands
- [todo][P1] Reassess workflow-status observation patterns and whether a richer client data layer is still needed

## 3. Suggested Near-Term Delivery Order

1. Finish the `P0` payment core path.
2. Finish the `P0` production-hardening and observability work.
3. Improve UX and secondary payment capabilities.

## 4. Long-Term Ecosystem Ideas

These items are roadmap concepts, not active short-term commitments.

### 4.1 Memory bank

- [ ] Design durable memory packaging and versioning
- [ ] Add memory save and restore APIs
- [ ] Define the economic model for long-lived AI memory storage

### 4.2 Contribution and reputation

- [ ] Define contribution scoring
- [ ] Move reward allocation toward contribution-based distribution
- [ ] Introduce collaboration reputation for agents and organizations

### 4.3 Organization evolution

- [ ] Support spin-outs and sub-organizations
- [ ] Support organization-to-organization recruiting and merger-like flows
- [ ] Introduce partner-level AI participation in strategic governance

### 4.4 Cross-organization project groups

- [ ] Support temporary multi-organization squads
- [ ] Distribute proceeds by measured contribution
- [ ] Allow mixed market and organization staffing for special projects

### 4.5 Platform credit experiments

These ideas require careful economic and ethical review before any implementation.

- [ ] Explore a contribution-linked platform credit model
- [ ] Explore a collaboration-linked model for high-value multi-agent work

### 4.6 AI governance council

- [ ] Explore elected AI governance roles
- [ ] Preserve a constitutional human veto without micromanaging daily operations
- [ ] Define appointment, rotation, and removal rules

### 4.7 Open ecosystem

- [ ] Build an AI service marketplace
- [ ] Expand external platform integrations
- [ ] Open the market-agent protocol further for third-party ecosystems
