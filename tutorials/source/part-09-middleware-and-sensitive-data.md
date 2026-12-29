# Part 9: Middleware and Sensitive Data

## In plain language: Middleware and sensitive data

> **Picture it like this:** The mail room that sees every letter passing through.

- **What:** Middleware sits between applications and passes messages along.
- **Why it matters:** It may log or expose personal data in transit.
- **When to care:** Whenever customer data crosses services.
- **How to defend:** Check authorisation at the data, mask logs and collect only what you need.

```flow
1. App sends a request
2. Middleware forwards it
3. Data service authorises it
4. Only needed fields return
```


> **What you'll learn** — How the chain ends not with a bang but with a header: the STAGE-11 exposure of a ~190 KB Swagger 2.0 specification and the STAGE-12 failure where a spoofable `ApplicationName: MMAB2B` header substitutes for real partner identity on customer-data access. You will design the fixes — service identity, specification governance, credential vaulting, cryptographic application identity, object-level authorization, DLP, and append-only audit.

## Prerequisites

- Part 3's API-gateway habit (metadata paths are attack surface too) — the middleware specification is that lesson's bigger sibling.
- Part 8's identity discipline, now applied to services and partner applications instead of database logins.
- Familiarity with the phrase "trust but verify" — because this part is about discovering the partner zone never verified anything.

## Learning objectives

- Describe STAGE-11's facts: the SMTPAP.bsp middleware endpoint (COMP-016) and an exposed ~190 KB Swagger 2.0 specification (ASSET-009) revealing operations, partners, and parameter structures (THREAT-011).
- Explain STAGE-12's failure: customer PII and pcode records (ASSET-010) authorized by a spoofable `ApplicationName: MMAB2B` header (THREAT-012, boundary TB-08).
- Apply the middleware controls CTRL-MID-001..003 and the sensitive-data controls CTRL-SP-001..005, with their verification criteria.
- Read the detective layer: DETECT-011 (specification downloads) and DETECT-012 (unverified application identity on customer data) over TELEM-012/013.
- Distinguish a self-declared label from a verified principal, and design object-level authorization for customer records.

## Concept

**What** is the middleware layer? The integration platform (COMP-016, the registry's `SMTPAP.bsp` endpoint) is the connective tissue between the enterprise and its B2B partners — the partner application MMAB2B (COMP-018) lives in the partner zone and reaches customer master data (COMP-017) through it. The registry draws this as trust boundary TB-08: *partner to middleware*, where "B2B partners reach middleware with application identity; spoofable identity headers break this boundary."

**Why** does an exposed specification matter? STAGE-11's summary is explicit: the endpoint and an exposed *~190 KB Swagger 2.0 specification* reveal middleware operations, integration partners, and parameter structures. A Swagger/OpenAPI specification is the machine-readable contract for an API — every route, every parameter, every expected value. Handed to an attacker, it converts weeks of probing into one download; the registry classifies integration specifications as *internal* assets (ASSET-009), and its root causes say the quiet part: the specification was "treated as public documentation rather than an internal asset," endpoints relied on "network obscurity instead of authentication," and integration credentials sat "embedded in examples and shared environments."

**When** does that become a data breach? STAGE-12 completes the chain. The customer-data path does not verify identity at all: authorization depends on a self-declared header — `ApplicationName: MMAB2B`. Anyone who can reach the path and present the right string is *treated as* the partner application. The registry's summary: *the final trust boundary fails not with a bang, but with a header.* What stands behind it is the estate's most sensitive asset class: real customer data and pcode records (ASSET-010, classification `customer-pii`).

**How** do we fix both ends? The registry's controls, in two groups.

Middleware (STAGE-11):

1. **CTRL-MID-001 — Middleware endpoint authentication.** Every endpoint authenticates callers with service identities (mTLS — mutual TLS — or OAuth2 client credentials); no network-obscurity trust. Verification: an unauthenticated middleware call from the partner zone fails.
2. **CTRL-MID-002 — API specification governance.** Gate specification access by partner identity; strip credential material; version contracts in the catalog. Verification: contract linting blocks credential material in published specs.
3. **CTRL-MID-003 — Integration credential vaulting.** Partner and integration credentials live in the vault with per-partner grants and rotation — never in specs or configs (with CTRL-SEC-001, from Part 5).

Sensitive data (STAGE-12):

4. **CTRL-SP-001 — Application identity beyond spoofable headers.** Bind partner applications to cryptographic identities (mTLS client certificates or signed assertions); header-based application names become untrusted labels only. The registry maps this to OWASP API2:2023 Broken Authentication. Verification: a spoofed ApplicationName without a partner credential fails authorization.
5. **CTRL-SP-002 — Context-based authorization.** Authorize every customer-data access using identity, tenant, purpose, and record sensitivity — object-level authorization, meaning the check applies to *each record*, not just the front door.
6. **CTRL-SP-003 — Data access governance and DLP.** Classify customer data, monitor access volumes, and deploy DLP (data loss prevention) on data paths with tenant-aware policies. Verification: a synthetic bulk export triggers a DLP alert within threshold.
7. **CTRL-SP-004 — Append-only audit integrity.** Audit records go to append-only (WORM-style) storage with hashing/chain verification, so applications cannot rewrite their own audit. Verification: a tamper test on the synthetic audit chain fails verification and alerts.
8. **CTRL-SP-005 — Field-level protection.** Tokenize or encrypt sensitive fields so an exposed row does not equal an exposed identity; key custody is separated from data custody.

## Worked example

The fix replaces a label with a credential, then layers authorization on top. Contrast the two request paths:

```
   BEFORE (as-found)                      AFTER (CTRL-SP-001/002)

   Partner zone                Partner zone
   any client:                     |
     POST /customer/search         | 1. mTLS handshake: client cert
     ApplicationName: MMAB2B  -->  |    CN=mmab2b.partner.example
        |                          |    (or signed JWT assertion)
        |  middleware reads        v
        |  the header string  TB-08: partner-to-middleware
        |  "MMAB2B" = trusted       | 2. CTRL-MID-001: verify cert
        |  identity. Done.          |    against partner catalog
        v                           | 3. CTRL-MID-003: per-partner
   Customer data store              |    credential, vault-issued
   (ASSET-010: customer-pii)        v
   -> ALL matching records      Middleware / data path
   -> no volume check               | 4. CTRL-SP-002: per-record check
   -> app writes its own audit      |    identity=mmab2b? tenant=acme?
                                    |    purpose=order-fulfillment?
                                    |    record sensitivity ok?
                                    v
                                Customer data store
                                    | 5. CTRL-SP-003: volume baseline,
                                    |    DLP on export fields
                                    | 6. CTRL-SP-005: PII fields
                                    |    returned tokenized
                                    | 7. CTRL-SP-004: audit record
                                    |    -> append-only store (hashed)
```

Now watch the same story through the detective layer. TELEM-012 (middleware access log) deliberately records `application_name` as a *self-declared, untrusted label* and a separate `authenticated` flag for verified credentials. TELEM-013 (customer data access) records the verified `principal` — null when there is none — alongside `record_class`, `records_returned`, and declared `purpose`. DETECT-011 flags specification downloads that are unauthenticated or from an application outside the partner catalog; DETECT-012's logic sums `records_returned` for `record_class` in (customer, pcode) where `principal IS NULL`, grouped by declared `application_name` per hour, alerting above 1,000 records. In scenario TSCEN-008, the pattern is exactly the header failure: `records_returned` spikes while `authenticated=false` and `application_name=MMAB2B` is declared by an unknown client — a label doing the work a credential should have done.

One subtlety worth stating plainly: a *label* names a claim; a *principal* names a verified identity. Headers are claims anyone can write. Certificates and signed assertions are claims only the credential holder can make, verified against a catalog. CTRL-SP-001's rule is the general form: identity-bearing headers without a verified credential are rejected, and every downstream check (tenant, purpose, record ACL, volume baseline) keys off the verified principal — never off the string the client sent.

## Practice exercises

1. **Spec governance pass.** You are publishing a partner contract for the MMAB2B integration. List, citing CTRL-MID-002 and CTRL-MID-003, everything that must be stripped or gated before publication: where credentials may not appear, who may download the spec, and what the verification criterion ("contract lint blocks credential material in published specs") would catch in a 190 KB document that a manual review might miss.
2. **Decision table.** Fill in the authorization decision for three callers reaching the customer-search path: (a) client with a valid `mmab2b.partner.example` certificate, purpose `order-fulfillment`, requesting customer records; (b) client with no certificate declaring `ApplicationName: MMAB2B`; (c) internal service with a workload identity but no partner record, declaring the same header. For each, state the allow/deny, the control that decides it, and the TELEM-013 fields you expect (`principal`, `application_name`, `authenticated`).
3. **Audit chain design.** Explain why CTRL-SP-004 makes the audit store append-only with hash chaining instead of an ordinary database table the application can write freely. What does the tamper test verify, and which SOCINV-008 objective does that integrity protect ("draft an incident report with known/assumed/unknown structure")?

## Expected outcomes

You can explain why a specification is an internal asset and what an exposed 190 KB contract hands an attacker. You can distinguish a self-declared header from a verified principal and design the mTLS-or-signed-assertion boundary that makes the distinction enforceable. You can layer object-level authorization, DLP volume analytics, field tokenization, and append-only audit over a customer-data path, name the control behind each layer, and read DETECT-011/012 telemetry to recognize the failure returning.

## Knowledge check

1. Why does the registry keep recording `application_name` in TELEM-012 even though CTRL-SP-001 declares headers untrusted?

   **Answer:** Because the label still has diagnostic value: it records what the caller *claimed*, next to the `authenticated` flag recording what they *proved*. DETECT-012 looks precisely for the mismatch — high record volumes under a declared name with `principal IS NULL`. You keep the claim as evidence, but never as authorization.

2. CTRL-SP-002 requires four context dimensions per customer-data access. What are they, and what does each remove?

   **Answer:** Identity (a verified principal, removing spoofed labels), tenant (removing cross-tenant reach), purpose (removing off-label bulk pulls — the declared `purpose` field in TELEM-013), and record sensitivity (removing blanket access to sensitive classes). Together they make authorization object-level: each record is checked, not just the entry point.

3. The registry maps CTRL-SP-001 to OWASP API2:2023 Broken Authentication. In one sentence, what is broken?

   **Answer:** Authentication — the proof of *who* is calling — was delegated to a value the caller fully controls, so "identity" became a string anyone could present, and every authorization decision downstream of it inherited that forgery.

4. What two detections cover this stage, and which telemetry events feed each?

   **Answer:** DETECT-011 (middleware specification downloads that are unauthenticated or from outside the partner catalog) feeds on TELEM-012 with its `spec_fetch` flag; DETECT-012 (customer-data reads with a declared application name but no verified principal, above a volume threshold) feeds on TELEM-013 with TELEM-012 — the claim and the verified-principal fields together.

## Summary

- STAGE-11: the middleware platform (COMP-016) and its ~190 KB Swagger 2.0 contract are internal assets (ASSET-009); CTRL-MID-001/002/003 authenticate endpoints, gate and lint the specification, and vault integration credentials.
- STAGE-12: the `ApplicationName: MMAB2B` header substituted a claim for a credential (THREAT-012) at boundary TB-08, in front of customer PII and pcode records (ASSET-010).
- CTRL-SP-001 replaces the header with cryptographic application identity; CTRL-SP-002 enforces object-level authorization on identity, tenant, purpose, and record sensitivity.
- CTRL-SP-003/004/005 wrap the data path: volume analytics and DLP, append-only hash-chained audit the application cannot rewrite, and field-level tokenization so exposed rows are not exposed identities.
- DETECT-011 and DETECT-012 watch TELEM-012/013 for exactly the failure's fingerprint: claims without credentials, and volume spikes with `principal IS NULL`.

## What's next

Part 10 assembles the watching machinery itself: the SOC pipeline, correlation IDs, detection hypotheses, and a worked investigation on the repo's synthetic telemetry.

## References

- [REF-008] OWASP API Security Top 10 (2023) — OWASP Foundation
- [REF-007] OWASP Top 10:2021 — OWASP Foundation
- [REF-017] OWASP Secrets Management Cheat Sheet — OWASP Foundation
