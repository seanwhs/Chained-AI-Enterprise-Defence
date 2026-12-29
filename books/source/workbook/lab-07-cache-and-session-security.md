# Lab 7: Cache and Session Security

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


**Maps to:** STAGE-06 · **Registry IDs:** LAB-007, CTRL-CACHE-001, CTRL-CACHE-002, CTRL-IAM-004 · **Difficulty:** Intermediate

> The Redis configuration and session schema below are synthetic. Counts (746 tokens, 163 employees) come from the project's case-study registry. Nothing here may be executed against any real cache.

## Scenario

Northbank's Redis deployment (registry component COMP-008, the Redis session and cache cluster) does two jobs: caching hot application data and storing web sessions. In the case study's sixth stage, the cluster is reachable without authentication and holds plaintext session material — in the scenario's own numbers, **746 active JWTs belonging to 163 employees**. A *JWT* (JSON Web Token) is a signed bearer credential: whoever holds it acts as its subject until expiry, unless the application checks a revocation state it currently does not keep. You are the platform security engineer. Harden the deployment, redesign the session lifecycle, and design the mass-revocation drill CTRL-IAM-004 requires — the measure of a revocation control is how fast it works on a bad afternoon, not whether the code exists.

## Learning objectives

- Harden a cache: authentication, TLS, network ACLs keyed to workload identity, management-command restrictions (CTRL-CACHE-001).
- Redesign session storage for minimization, encryption at rest, and short TTLs, eliminating plaintext long-lived bearer tokens (CTRL-CACHE-002).
- Compute and interpret the sessions-per-employee ratio from the 746/163 fact.
- Design central revocation and a mass-revocation drill with a measurable SLA (CTRL-IAM-004).

## Prerequisites

- Vocabulary: *TTL* — seconds a stored item survives before deletion; *bearer token* — a credential presented by whoever holds it, without further proof; *network ACL* — rules restricting which networks and identities may connect; *workload identity* — cryptographic identity for a service, as in Lab 6.

## Required synthetic files and fixtures

**Fixture 1 — `redis.example.conf`** (synthetic, as-found):

```ini
# Northbank session/cache cluster — as found (SYNTHETIC)
bind 0.0.0.0
port 6379
protected-mode no
requirepass ""                # authentication disabled
tls-port 0                    # TLS disabled
aclfile ""                    # no per-client ACLs
# dangerous commands left enabled: KEYS, SCAN, FLUSHALL, CONFIG
appendonly no
# application writes:  SET sess:<jwt> <full-jwt-string> EX 86400
```

**Fixture 2 — inventory fact (from the registry):** 746 active JWTs across 163 employees, plaintext values, 24-hour expiry, no server-side session state.

## Instructions

1. Compute the sessions-per-employee ratio (746 ÷ 163); healthy figures hover near 1–2 (laptop plus phone). What do surplus sessions suggest — logout that does not invalidate, no idle timeout, tokens minted per request?
2. Walk Fixture 1 and list every line failing CTRL-CACHE-001. Rewrite the configuration hardened, binding access to the two legitimate workload identities (`svc:webapp`, `svc:admin-job`) and disabling bulk-scan commands.
3. Redesign the session record for CTRL-CACHE-002: minimal field set, encryption at rest, TTL policy — and state what replaces storing the raw JWT string.
4. Design the revocation model for CTRL-IAM-004: server-side session state, a revocation check the gateway performs on every request, and the API contract (input: user or session ID; effect: immediate, everywhere).
5. Write the drill plan: scope (all 746 synthetic sessions), trigger, steps, SLA (registry verification: 100% within the SLA — propose a number and justify it), measurement method.

## Expected observations

The ratio is 746 ÷ 163 ≈ **4.6 sessions per employee** — plausible only if sessions are never reclaimed: logout is cosmetic, there is no idle timeout, expiry is the only cleaner. The hardened config enables authentication (ACL per identity), TLS, data-zone binding, `protected-mode on`, disabled bulk-scan commands, durable persistence. Session records shrink to a server-side ID, encrypted, short-TTL; the raw JWT is never stored. Revocation becomes a gateway check against central state, verified by a measured drill.

## Questions

1. Why is storing the raw JWT strictly worse than storing a server-side session record, even if the cache were perfectly hardened?
2. Which two design decisions make "100% within 15 minutes" achievable — and what would make it impossible?
3. With TLS and ACLs in place, which remaining abuse does DETECT-006's pattern (bulk `KEYS`/`SCAN`/`MGET` returning > 50 items from a non-application host) still guard against?
4. Argue for an 8-hour TTL over the as-found 24 hours: what risk shrinks, what user pain appears, how is it mitigated?

## Deliverables

- Ratio calculation with interpretation.
- Hardened `redis.example.conf` (complete).
- Session record design: field table, encryption, TTL policy.
- Revocation design paragraph and drill plan (steps, SLA, measurement, evidence).

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Ratio analysis | Correct 4.6, correct lifecycle interpretation | 3 |
| Hardened config | All CTRL-CACHE-001 failures fixed concretely | 5 |
| Session redesign | Minimization, encryption, short TTL, no raw JWT | 4 |
| Revocation design | Central state, gateway check, API contract | 3 |
| Drill plan | Scope, steps, justified SLA, measurement | 4 |
| Detective line | Harvesting pattern and watching control named | 1 |
| **Total** | | **20** |

## Hints

1. "Bearer" means possession is authorization — ask what possession costs an attacker under each storage design.
2. CTRL-IAM-004's verification is your SLA in the registry's words: "revokes 100% of synthetic sessions within the SLA."
3. Disabling `KEYS`/`SCAN` for application identities makes bulk reads an anomaly instead of a capability.

## Solution

**Reasoning.** Sessions are the currency of the enterprise: whoever holds a valid session inherits the employee's reach. The three controls chain — keep attackers out of the cache (CTRL-CACHE-001), make what is inside worthless quickly (CTRL-CACHE-002), invalidate everything at once when prevention fails (CTRL-IAM-004) [REF-016], [REF-004].

**Ratio:** 4.6 per employee. Surplus sessions are credentials outliving their devices — logout deletes nothing, no idle timeout exists, expiry is the only cleaner. Each surplus is a live credential nobody would miss until a drill counts them.

**Hardened configuration:**

```ini
bind 10.40.0.11                    # data-zone interface only
port 0
tls-port 6379                      # TLS only [REF-016]
protected-mode yes
aclfile "/etc/redis/users.acl"     # per-workload-identity ACLs
# users.acl (synthetic):
#   user svc:webapp    on ><vault-random> ~sess:*    +get +set +del -keys -scan -config
#   user svc:admin-job on ><vault-random> ~metrics:* +get +mget -keys -scan -config
appendonly yes                     # durable session state
maxmemory-policy noeviction        # never silently drop sessions
```

**Why.** Per-identity ACLs mean a compromised component cannot read another's key space and bulk-scan commands are denied at the ACL layer; TLS protects the boundary crossing; binding plus `protected-mode` remove network-position trust (verification: unauthenticated connections fail from every zone).

**Session redesign (CTRL-CACHE-002).** Keep `session_id` (random 128-bit), a user/roles snapshot, and `created_at`/`last_seen` for idle timeouts; drop the raw JWT. Encrypt at rest at the cache layer; TTL 8 hours with a 30-minute idle timeout; token-at-rest scanning verifies no plaintext long-lived tokens remain. The client's JWT becomes a *reference* the gateway validates against server-side state — possession without the server's cooperation is inert.

**Revocation (CTRL-IAM-004).** Central session store owned by the identity layer; the gateway checks a revocation flag on every request; the API accepts a user or session ID and flags immediately, propagating to every gateway within seconds; "revoke all sessions for user X" is one call, tested quarterly.

**Drill plan.** Scope: all 746 synthetic sessions in staging. Trigger: quarterly exercise and any identity incident. Steps: snapshot count → mass revocation → sweep gateways for residual acceptance → recount → record duration and evidence. SLA: 100% within 15 minutes — the design needs one flag write plus fast propagation, so any slower result is a defect. **Detective line:** DETECT-006 — bulk `keys`/`scan`/`mget` returning > 50 items from a non-application host indicates harvesting; CTRL-IAM-006 watches it.

**Answers.** Q1: a stored JWT stays *valid* if stolen — self-contained and trusted elsewhere; a server-side record dies when revocation flags it, so the cache stops storing live currency. Q2: achievable because revocation is a central flag, not a per-token rewrite, and gateways poll fast; impossible if JWTs are accepted with no revocation check — only key rotation works, taking hours and breaking everyone. Q3: misuse by an *authorized* client; the ACL blocks unknown hosts, DETECT-006 catches known ones misbehaving. Q4: 8 hours shrinks the window a stolen session is useful and matches a workday; the pain is mid-shift re-login, mitigated by sliding renewal on activity.

## Common pitfalls

- Enabling `requirepass` but leaving `KEYS` open — authentication is not authorization; ACLs are the control.
- Encrypting the cache but keeping 24-hour TTLs; minimization and lifetime are separate dials.
- Designing revocation only the webapp honors — every consumer must check too.
- Declaring drill success by "the API returned 200" instead of sweeping gateways for residual acceptance.

## Further challenges

1. Extend the drill: revoke one role's sessions and prove zero over-revocation by sampling unaffected users.
2. Design the cache telemetry schema so DETECT-006 is expressible, with its alert threshold.
3. Argue where `allkeys-lru` would be acceptable and why `noeviction` is required for session keys.
