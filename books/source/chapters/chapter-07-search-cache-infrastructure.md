# Chapter 7: Search, Cache, and Infrastructure Information Security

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


> **In this chapter** — Search clusters and caches are the unglamorous plumbing of enterprise systems, which is exactly why they end up unauthenticated and forgotten. In the case study, one open search cluster handed over the enterprise's map, and one open cache handed over hundreds of live session tokens at scale. This chapter covers hardening both, minimizing what sessions leave behind, and governing the operational documents that describe it all.

## Learning objectives

- Harden caches and search clusters: authentication, TLS (Transport Layer Security), and network ACLs keyed to workload identity (CTRL-CACHE-001).
- Treat search clusters as Tier-1 services with dedicated zoning and explicit ingress (CTRL-CACHE-003).
- Minimize and encrypt session data in caches; eliminate plaintext long-lived tokens (CTRL-CACHE-002) — including the scenario fact of 746 active JWTs associated with 163 employees.
- Govern infrastructure documentation: classification, secret purging, access-controlled storage (CTRL-CACHE-004).
- Operate detections DETECT-006 (bulk session-key access) and DETECT-013 (unauthenticated internal service access).
- Connect cache compromise to mass revocation (CTRL-IAM-004) and the identity incident runbook (CTRL-IR-001).

## Key concepts and terminology

| Term | Working definition |
| --- | --- |
| Cache | An in-memory data store used for speed — sessions, lookups, computed results (in the reference architecture, COMP-008, the Redis session and cache cluster). |
| Search cluster | A full-text/structured search engine holding indexed documents (COMP-007, the Elasticsearch search cluster). |
| Session state | The server-side data that represents a logged-in user's session: identity, scopes, expiry. |
| JWT (JSON Web Token) | A signed token carrying claims; commonly used for sessions and API authorization. |
| TTL (time to live) | The lifetime of a cached item or session; after expiry the item is invalid or evicted. |
| Data zone | The trust zone holding shared data services — caches, search, configuration stores; entered from the application zone across TB-04. |
| Tier-1 service | A service whose compromise is treated as enterprise-critical, warranting the strongest controls and monitoring. |
| Runbook | Operational documentation for operating a service — and, unmanaged, a common home for live endpoints and credentials. |
| Infrastructure metadata | Documents describing hosts, ports, topology, and troubleshooting data (ASSET-005). |

## Why it matters

Two scenario facts from the registry frame the stakes.

**Fact one (STAGE-05):** the Elasticsearch cluster was reachable without authentication, and exposed troubleshooting documentation revealed internal hostnames, ports, credentials in runbooks, and topology — what the registry calls "a cartographer's map of the enterprise" handed to the attacker. Every subsequent attack step became cheaper and quieter.

**Fact two (STAGE-06):** the Redis cache was reachable and held session-related state — in the scenario, **746 active JWTs associated with 163 employees**. That figure is a scenario fact from the registry (asset ASSET-006), and its lesson is proportional: a cache holding long-lived bearer tokens in plaintext converts a data exposure into mass identity compromise in one step. The business impact listed for STAGE-06 includes mass session compromise, forced emergency rotation, regulatory notification considerations, and user-facing disruption from revocation.

The deeper point is architectural: caches and search clusters hold *aggregated* state. One compromised account might read one user's data; one compromised cache reads *everyone's*. Aggregation raises the value of the asset, so aggregation must raise the controls. And "internal" is not a control — STAGE-05's root cause states it plainly: internal services were assumed unreachable, but boundary drift exposed them.

## When these controls apply

- **From deployment day one** of any cache or search cluster: authentication and network restriction are initial configuration, not hardening backlog.
- **Whenever session state is designed**: schema, TTL, and encryption decisions happen before the first session is cached.
- **Whenever operational documentation is written**: runbooks containing live endpoints or credentials are findings, not conveniences.
- **When AI systems enter the picture**: search clusters frequently back RAG (retrieval-augmented generation) indexes; the same zoning and authentication apply, plus the RAG-specific controls covered in the AI part of this book.
- **During incident response**: a cache or search compromise triggers the identity incident runbook and mass-revocation machinery (CTRL-IR-001, CTRL-IAM-004).

## How to implement

### Data-zone defense in one diagram

```text
 APPLICATION ZONE                        DATA ZONE (TB-04: service identity + ACLs)
 ---------------   mTLS + identity  +--------------------------------------+
 | workflow,   | -----------------> | cache-01.data.example.internal       |
 | admin app   |    per workload    |  Redis: auth ON, TLS ON, ACLs per    |
 | (COMP-004,  |                    |  identity, mgmt port DISABLED        |
 |  COMP-003)  |                    |  session keys: minimal + encrypted,  |
 ---------------                    |  short TTL; NO plaintext JWTs        |
        |                           +--------------------------------------+
        | mTLS + identity            +--------------------------------------+
        +--------------------------> | es-01.data.example.internal          |
                                     |  Elasticsearch: authN/Z ON,          |
      NO INGRESS from                |  dedicated zone, ingress ACLs,       |
      internet/partner zones         |  audit -> SOC (Tier-1 treatment)     |
                                     +--------------------------------------+
 RUNBOOKS & DOCS: classified, secret-free, access-controlled (CTRL-CACHE-004)
 DETECTIONS: DETECT-013 (unauthenticated access anywhere) DETECT-006 (bulk
             session-key access: keys/scan returning large counts)
```

### Harden the cache and the cluster (CTRL-CACHE-001, CTRL-CACHE-003)

The baseline from the registry applies to both:

- **Authentication enabled** — no anonymous connections from any zone. The verification test is satisfyingly absolute: unauthenticated connections fail from *every* zone, including "internal" ones.
- **TLS on the wire** between clients and the data services, and for cluster-internal replication.
- **Network ACLs keyed to workload identity**: only named services may connect, per purpose — the workflow platform to the session cache, the search service to its index. Default-deny everything else at TB-04.
- **Management ports disabled** or restricted to the management zone.
- **No public ingress, ever** — search clusters are Tier-1 services in the registry's words (CTRL-CACHE-003), placed in the data zone with explicit ingress rules and audit logging to the SOC.
- The Redis Security Guide is the vendor baseline for the cache (mapped in the registry as REF-016); quarterly negative tests are the verification.

### Minimize sessions and encrypt what remains (CTRL-CACHE-002)

Design the session cache as if it will be read by an attacker one day:

- **Store minimal session state**: user ID, scope, expiry — not full profile dumps or permission forests.
- **Encrypt at rest at the cache layer**, with keys managed outside the cache.
- **Short TTLs** aligned with your re-authentication policy; a session's cached lifetime should match its server-side lifetime.
- **Never keep long-lived bearer tokens in plaintext.** This is the 746-JWT lesson: those tokens were the currency of the whole enterprise sitting in one bucket. Wherever possible, cache a *reference* to server-side session state instead of the token itself, and let the central session service (Chapter 3's CTRL-IAM-004) be the authority.
- **Verification, per the registry**: a cache inspection shows no plaintext long-lived tokens — a scheduled scan, not a one-time look.

### Govern the maps and the manuals (CTRL-CACHE-004)

Infrastructure documentation needs the same discipline as the systems it describes:

- **Classify infrastructure metadata** (ASSET-005) so handling rules are explicit — hostnames, ports, and topology are *internal* assets, not public filler.
- **Purge secrets from operational documents.** Runbooks with live endpoints and credentials were a named root cause in STAGE-05; a doc scanner in CI (the same scanning posture as Chapter 5's CTRL-API-003 and Chapter 8's CTRL-SEC-002) catches them before publication.
- **Store runbooks in access-controlled systems** with quarterly review. Verification per the registry: the scanner finds no live endpoints or secrets in operational docs.
- **Monitor for the failure mode**: DETECT-013 alerts on any unauthenticated request that *reaches* search or other internal services — the boundary-drift tripwire, fed by TELEM-007 (cache access events) and data-zone access logs.

### Prepare for the day the cache is exposed

Prevention can fail; the response must not improvise. If session material is exposed: revoke at scale (CTRL-IAM-004's mass revocation drill — 100 percent of synthetic sessions within SLA — exists for exactly this morning), rotate the affected credential families, and follow the identity incident runbook (CTRL-IR-001): revoke, rotate, scope the exposure, communicate. Teams that rehearse this turn a crisis into a busy afternoon; teams that do not discover their session architecture during an incident.

## Case-study connection

STAGE-05 and STAGE-06 share trust boundary TB-04 (application zone to data zone) and share a root cause family: aggregation of valuable state behind services assumed unreachable. The registry pairs them with THREAT-005 (unauthenticated search and infrastructure exposure) and THREAT-006 (cache-based session theft), and the control set maps cleanly: CTRL-CACHE-001 and CTRL-CACHE-003 for zoning and authentication, CTRL-CACHE-002 for the 746-JWT problem (its asset, ASSET-006, is classified *restricted*), CTRL-CACHE-004 for the runbooks, DETECT-006 and DETECT-013 for the SOC tripwires, and CTRL-IAM-004 plus CTRL-IR-001 for the response path. Note the chain position, too: the same administrative interface that failed in STAGE-01 (COMP-003) depends on this cache (COMP-008) — identity and data-zone failures are entangled, which is why both stages appear on the same boundary.

## Common mistakes

- **Deploying caches with defaults**: no auth, no TLS, management port open — because "it's a private subnet."
- **Caching bearer tokens because it is convenient** for the application, baking mass-compromise potential into the design.
- **Treating search as an internal utility** rather than a Tier-1 service, so it lacks authentication, zoning, and audit.
- **Runbooks as secret stores**: "the on-call person needs the password" — the on-call person needs the vault, not the document.
- **No TTL discipline**, so expired sessions and stale tokens accumulate indefinitely.
- **Never rehearsing mass revocation**, then discovering during an incident that sessions live in four systems and only one of them can revoke.

## Defensive checklist

- [ ] Authentication and TLS enabled on every cache and search cluster; unauthenticated connections fail from all zones (CTRL-CACHE-001).
- [ ] Network ACLs at TB-04 allow only named workload identities, default-deny otherwise.
- [ ] Cache management port disabled or restricted to the management zone.
- [ ] Search clusters treated as Tier-1: dedicated zone, explicit ingress, audit logging to SOC (CTRL-CACHE-003).
- [ ] Session cache stores minimal, encrypted state with short TTLs (CTRL-CACHE-002).
- [ ] No plaintext long-lived tokens in any cache; scheduled inspection confirms it.
- [ ] Quarterly negative tests prove anonymous access is impossible from every zone.
- [ ] Infrastructure documentation classified; doc scanner blocks live endpoints and secrets in runbooks (CTRL-CACHE-004).
- [ ] Operational runbooks live in access-controlled systems with quarterly review.
- [ ] DETECT-006 (bulk session-key access) and DETECT-013 (unauthenticated internal access) enabled on TELEM-007 and data-zone logs.
- [ ] Mass-revocation drill completed within SLA; identity incident runbook rehearsed (CTRL-IAM-004, CTRL-IR-001).

## Knowledge checks

1. In the scenario, how many active JWTs were associated with how many employees, and why does the ratio matter?
   **Answer:** 746 active JWTs associated with 163 employees (a scenario fact from the registry). The ratio — several live tokens per person — shows token sprawl: sessions accumulate without TTL or revocation discipline, so one cache exposure compromises far more than one session per user.

2. What is the verification test for CTRL-CACHE-001, and what does its absoluteness prove?
   **Answer:** Unauthenticated connections fail from every zone. Testing *internal* zones too proves the control does not depend on network position — the core zero-trust lesson applied to data services.

3. Why should a session cache hold a reference to server-side session state rather than the token itself?
   **Answer:** A reference is useless without the authoritative session service, which can check revocation; a bearer token copied into a cache is a portable credential that works anywhere until it expires. Minimization plus central state makes cache theft far less consequential (CTRL-CACHE-002 with CTRL-IAM-004).

4. What does DETECT-013 detect, and which case-study stage does it guard against repeating?
   **Answer:** Any unauthenticated request reaching search or other internal services — the boundary-drift tripwire. It guards against STAGE-05 repeating, where an unauthenticated search cluster exposed the enterprise map.

5. Your cache was exposed and may have been read. List the first three response actions, with the control IDs.
   **Answer:** (1) Mass-revoke all potentially exposed sessions via central revocation within the SLA (CTRL-IAM-004); (2) rotate affected credential and key material per the identity incident runbook (CTRL-IR-001); (3) scope the exposure — inspect cache telemetry for bulk key access (DETECT-006) to determine whether data was actually read — before communicating and closing out.

## Chapter summary

- Caches and search clusters aggregate enterprise state, so they need Tier-1 controls: authentication, TLS, identity-keyed ACLs, dedicated zoning (CTRL-CACHE-001, CTRL-CACHE-003).
- The scenario's 746 active JWTs across 163 employees is the canonical argument for session minimization, encryption, short TTLs, and no plaintext long-lived tokens (CTRL-CACHE-002).
- "Internal" is not a control: boundary drift made both STAGE-05 and STAGE-06 reachable, so negative tests must prove denial from every zone.
- Infrastructure documentation is an asset (ASSET-005): classify it, scan it for secrets, and keep runbooks access-controlled (CTRL-CACHE-004).
- Response readiness — mass revocation drilled to SLA, runbook rehearsed — is what converts a cache exposure from catastrophe to incident (CTRL-IAM-004, CTRL-IR-001).

### References and further reading

- [REF-016] Redis Security Guide — Redis
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls for Information Systems and Organizations — NIST
- [REF-018] Sigma — Generic Signature Format for SIEM Systems — SigmaHQ
