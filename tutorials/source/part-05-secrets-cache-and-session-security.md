# Part 5: Secrets, Cache, and Session Security

## In plain language: Secrets, caches and sessions

> **Picture it like this:** House keys, and the wristband that shows you already paid.

- **What:** Secrets are passwords and keys. A session remembers that you logged in, often in a cache.
- **Why it matters:** Whoever copies either one can act without logging in.
- **When to care:** Whenever software connects to software, or users stay signed in.
- **How to defend:** Use a secrets manager, short lifetimes, a protected cache and a way to revoke everywhere.

```flow
1. Credential is issued
2. It is stored securely
3. It expires quickly
4. It can be revoked at once
```


> **What you'll learn** — How caches and search clusters become identity breaches when left unauthenticated, why the scenario's 746 cached session tokens across 163 employees is a design flaw rather than a number, and how a secrets manager plus workload identity removes plaintext credentials from configuration. Covers STAGE-05, STAGE-06, and STAGE-07 with detections DETECT-006, DETECT-007, and DETECT-013.

## Prerequisites

- Part 2's session model: a session is identity; whoever holds it *is* the user until it expires or is revoked.
- Part 4's default-deny instinct — applied here to data-zone services instead of sandboxes.

## Learning objectives

- Harden Redis-style caches and Elasticsearch-style search clusters with authentication, TLS, and network ACLs (CTRL-CACHE-001/003) and zone them correctly (TB-04).
- Minimize session state: short TTLs, encrypted at rest, no long-lived bearer tokens in plaintext (CTRL-CACHE-002) — and explain the 746-JWT scenario fact.
- Move service credentials into a secrets manager with rotation and per-consumer grants (CTRL-SEC-001), scanned continuously in pipelines (CTRL-SEC-002).
- Govern administrative configuration reads (CTRL-SEC-003) and replace static workload keys with federated identity (CTRL-SEC-004).
- Interpret DETECT-006, DETECT-007, and DETECT-013 against their telemetry sources.

## Concept

**What** happened in stages five through seven? Three data-zone failures in sequence. *STAGE-05*: unauthenticated access to an Elasticsearch cluster plus exposed troubleshooting documentation revealed internal hostnames, ports, credentials in runbooks, and topology — what the registry calls a cartographer's map of the enterprise. *STAGE-06*: the Redis cache was reachable and held session-related state — in the scenario, **746 active JWTs associated with 163 employees**. *STAGE-07*: through a live administrative session, a configuration block (`MCP_ADW_daily`) containing **plaintext credentials — including a weak password reused elsewhere** was read. Configuration had become a credential store.

**Why** are these three one story? Because each converts *data exposure* into *identity or access*. A JSON Web Token (JWT — a signed token format) in a cache is not "cached data"; it is the ability to act as another person until expiry. A password in a configuration file is not documentation; it is a credential with a long shelf life. The registry's assets say it plainly: ASSET-006 (cached session tokens) is classified **restricted**, and ASSET-007 (MCP configuration and database credentials) likewise. Threat THREAT-006 is named *cache-based session theft* for exactly this reason: unprotected Redis converts data exposure into identity compromise.

**When** should caches and config stores be treated as Tier-1? Always — but the tells are structural. Boundary TB-04 ("Application to data zone") says service identity and network ACLs (access control lists) govern the crossing. CTRL-CACHE-001 requires authentication and TLS (Transport Layer Security) on caches, ACLs per workload identity, the management port disabled, and no public ingress — with a quarterly negative test: unauthenticated connections must fail *from every zone*. CTRL-CACHE-003 does the same for search clusters, which quietly hold infrastructure metadata (ASSET-005). And CTRL-CACHE-004 governs the documentation half of STAGE-05: classify infrastructure metadata, purge secrets from operational docs, keep runbooks in access-controlled systems.

**How** do sessions and secrets get small? Session minimization (CTRL-CACHE-002): store the minimum session state, encrypt it at rest in the cache, use short time-to-live (TTL) values, and never keep long-lived bearer tokens in plaintext — verified by cache inspection showing no plaintext long-lived tokens. Secrets (CTRL-SEC-001): a managed vault with automatic rotation, per-consumer grants, and ownership metadata — the verification goal is *zero static service credentials outside the vault*. CTRL-SEC-002 scans commits, builds, configs, and docs for credential patterns, blocking and alerting (with a canary secret that must be caught in CI). CTRL-SEC-003 records administrative sessions and alerts on unusual bulk reads. CTRL-SEC-004 replaces static workload keys with short-lived federated identities, driving the static-key inventory to zero — the same workload-identity idea you saw in Part 4, now applied to data-zone access.

## Worked example

The scenario's numbers make the design lesson concrete. 163 employees became **746 active JWTs** in the cache — roughly 4–5 sessions per person. Two structural questions follow: *why so many concurrent sessions per user*, and *why are they readable in bulk*? Here is the boundary the design should have had, drawn as a flow:

```
   APPLICATION TIER                        DATA ZONE (TB-04 crossing)
   (services with workload identities)     Redis (COMP-008) / Elasticsearch (COMP-007)
        |                                        ^
        | 1. connect with workload cert          |
        |    (CTRL-SEC-004: short-lived,         |  4. refuse: no certificate,
        |    federated identity)                 |     unauthenticated, off-zone
        |--------------------------------------->|     (CTRL-CACHE-001/003)
        |                                        |
        | 2. session write: MINIMAL state        |
        |    { user, roles, expiry }             |
        |    encrypted at rest, TTL = 15 min     |
        |    NO long-lived bearer tokens         |  5. admin bulk reads?
        |    (CTRL-CACHE-002)                    |     recorded (CTRL-SEC-003);
        |                                        |     DETECT-007: >=10 config
        | 3. session reads only by owning        |     reads in 30 min -> alert
        |    service identity, per-key ACLs      |
        |                                        |  6. DETECT-013: any request
        |                                        |     reaching data zone with
        |                                        |     authenticated=false -> alert
        |
        v
   SESSION TOKENS NEVER BULK-READABLE
   (DETECT-006: keys/scan/mget returning >50 items from a
    non-app host -> session-harvesting alert)
```

Contrast with the scenario: no authentication on the cache, sessions stored as plaintext JWTs with long lifetimes, and a single shared service account connecting from anywhere in the "trusted" network. The fix is layered. **Layer 1 — network and auth (CTRL-CACHE-001/003):** TLS everywhere, ACLs per workload identity, management ports disabled, negative tests quarterly. **Layer 2 — session design (CTRL-CACHE-002):** minimal claims, encrypted at rest, short TTL, central revocation checks per Part 2 (CTRL-IAM-004), and an explicit prohibition on long-lived tokens at rest, enforced by scanning. **Layer 3 — secrets (CTRL-SEC-001/002):** any credential the application needs lives in the vault with rotation; nothing static in configuration; pipelines block patterns that look like credentials. **Layer 4 — people and machines (CTRL-SEC-003/004):** administrative bulk reads are recorded and anomalous ones alert; machines authenticate as themselves with short-lived federated identities.

Three detections watch this zone. **DETECT-006 (bulk session-key access in cache)** fires on `keys`/`scan`/`mget` style commands returning large item counts (>50) from hosts that are not application services — the signature of session harvesting against TELEM-007 (cache access events, which record `command`, `key_pattern`, `items`, `authenticated`). **DETECT-007 (administrative configuration bulk read)** counts `config_read` actions in TELEM-002 per correlation ID and alerts at ten or more reads within 30 minutes — the signature of credential harvesting from config stores. **DETECT-013 (unauthenticated internal service access)** alerts when any request reaches search or other internal services with `authenticated=false` and a data-zone target — its hypothesis calls it what it is: *boundary drift*.

The stage-07 lesson deserves its own sentence: after the vault migration (CTRL-SEC-001), the answer to "where is `MCP_ADW_daily` defined?" must be *in the vault, issued per consumer, rotated on schedule* — never in a configuration block an admin session can read. Part 6 picks up exactly that credential as it crosses into MCP.

## Practice exercises

1. **Session census (paper).** For a service you know: list what a session record contains today, estimate concurrent sessions per user, and compute a "746/163 ratio" for it. Then redesign the record for CTRL-CACHE-002: what stays, what is encrypted, what TTL applies, and which fields must never exist (long-lived tokens?).
2. **Negative-test plan.** Write the quarterly verification test for CTRL-CACHE-001: from which zones do you attempt unauthenticated connections (all synthetic hosts, e.g. `redis.data.example`), what result proves the control, and what does a "pass" look like in TELEM-007 records?
3. **Secrets migration.** Take a hypothetical config file with a database password, an API key, and a service account note. Map each to its vault-based replacement (vault path, per-consumer grant, rotation schedule) and name the pipeline control (CTRL-SEC-002) that would have caught the original commit — including the canary check that proves the scanner works.

## Expected outcomes

You can explain why cache and search services are identity-critical infrastructure rather than "performance plumbing," and state the hardening baseline: authentication, TLS, per-workload ACLs, no public ingress, quarterly negative tests. You can design a session schema that minimizes and encrypts state, and explain how the 746-JWT fact is a symptom of missing TTL policy and token-at-rest prohibitions. You can describe the vault-based secrets lifecycle — rotation, per-consumer grants, zero static credentials — and the three detections that turn this zone's telemetry into alarms.

## Knowledge check

1. Why is a cached JWT classified "restricted" rather than "internal," and what threat does the registry attach to it?

   **Answer:** Because a session token is live identity — presenting it *is* being the user (ASSET-006, restricted). THREAT-006 (cache-based session theft) covers exactly this: unprotected caches convert data exposure into identity compromise.

2. What does CTRL-CACHE-002 require for session state, and what is its verification test?

   **Answer:** Minimal session state, encrypted at rest in the cache, short TTLs, and never long-lived bearer tokens in plaintext. Verification: cache inspection shows no plaintext long-lived tokens.

3. Which detection fires when a non-application host runs bulk key-listing commands against the cache, and which telemetry feeds it?

   **Answer:** DETECT-006 (bulk session-key access in cache), fed by TELEM-007 cache access events — `keys`/`scan`/`mget` returning more than 50 items from a host that is not an application service.

4. A config store hands an administrator 15 configuration objects in one session. Which control governs that read, and which detection watches it?

   **Answer:** CTRL-SEC-003 (administrative session governance — recorded sessions, restricted bulk reads) and DETECT-007 (administrative configuration bulk read), which alerts at ten or more `config_read` actions within 30 minutes in TELEM-002.

## Summary

- STAGE-05/06/07 chain data exposure into access: search clusters leak topology, caches leak live sessions (746 JWTs / 163 employees in the scenario), and configuration stores leak plaintext reused secrets.
- Data-zone services are Tier-1: authentication plus TLS plus per-workload ACLs, management ports off, no public ingress, quarterly negative tests from every zone (CTRL-CACHE-001/003, TB-04).
- Session minimization (CTRL-CACHE-002): minimal claims, encrypted at rest, short TTLs, no plaintext long-lived tokens — with central revocation from Part 2 closing the loop.
- Secrets live in a vault with rotation and per-consumer grants (CTRL-SEC-001), pipelines scan and block credential patterns (CTRL-SEC-002), admin bulk reads are recorded (CTRL-SEC-003), and static workload keys are replaced by short-lived federated identities (CTRL-SEC-004).
- DETECT-006/007/013 turn the zone's telemetry (TELEM-007, TELEM-002, internal service logs) into session-harvesting, config-harvesting, and boundary-drift alarms.

## What's next

Part 6 follows the harvested `MCP_ADW_daily` credential to its consumer — the MCP SQL server configured with `authType=None` — and rebuilds the agent-to-tool boundary properly.

## References

- [REF-016] Redis Security Guide — Redis
- [REF-017] OWASP Secrets Management Cheat Sheet — OWASP Foundation
- [REF-004] NIST SP 800-63B: Digital Identity Guidelines — Authentication and Lifecycle Management — NIST
