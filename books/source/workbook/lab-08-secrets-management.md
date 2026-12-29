# Lab 8: Secrets Management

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


**Maps to:** STAGE-07 · **Registry IDs:** LAB-008, CTRL-SEC-001, CTRL-SEC-002, CTRL-SEC-003, CTRL-SEC-004 · **Difficulty:** Beginner

> The configuration below is synthetic. The username, hostname, and password are fictional and deliberately weak for classroom review; `"Hunter2ButSynthetic!"` is not a real credential and must never be used anywhere. No credential testing is involved — only design work on paper.

## Scenario

Northbank's STAGE-07 failure is a reading exercise gone wrong: through a live administrative session, someone reads an MCP configuration block from the administrative configuration store (COMP-009) and finds a plaintext password — weak, human-typed, and, as the case study reveals, reused across systems. *Configuration has become a credential store.* You are the security engineer migrating this credential into a proper secrets manager (a *vault*: central storage with per-consumer grants, automatic rotation, ownership metadata). Deliverables: risk analysis, vault design with rotation, a remediated configuration containing no secret, pipeline scanning (CTRL-SEC-002), and admin-session governance that would have caught the bulk read (CTRL-SEC-003, DETECT-007).

## Learning objectives

- Recognize plaintext service credentials in configuration as the T1552.001 pattern (unsecured credentials in files).
- Design a vault migration: path naming, per-consumer grants, ownership metadata, rotation with an on-incident trigger.
- Rewrite configuration to reference the vault at load time.
- Specify secrets scanning with canary verification, and admin-session monitoring using DETECT-007.
- Explain why workload identity federation (CTRL-SEC-004) removes the demand for static secrets.

## Prerequisites

- Vocabulary: *rotation* — scheduled replacement so any leaked copy dies on schedule; *per-consumer grant* — vault policy letting exactly one workload read exactly one path; *canary secret* — a fake credential planted to verify scanners fire; *service account* — a non-human identity for software.

## Required synthetic files and fixtures

**Fixture 1 — `mcpConfig/warehouse-a/daily.example.json`** (synthetic, as-found in the administrative configuration store):

```json
{
  "_synthetic": "Fictional training fixture. This credential does not exist and is deliberately weak.",
  "configId": "mcpConfig/warehouse-a/daily",
  "name": "MCP_ADW_daily",
  "target": "wh-a.northbank.example:1433/WarehouseA",
  "username": "svc_mcp_adw",
  "password": "Hunter2ButSynthetic!",
  "passwordPolicy": "typed by a.ferrari.example, Nov 2024, never rotated",
  "reuseNotes": "same username/password configured on wh-b, wh-c, wh-d",
  "consumers": ["warehouse-sql MCP server", "nightly reconciliation job"]
}
```

## Instructions

1. Risk analysis: list every lifecycle defect visible in the fixture — human-typed password, plaintext at rest, shared across four warehouses and two consumers, no rotation, no recorded owner. Note this is registry asset ASSET-007 (restricted).
2. Design the vault migration for CTRL-SEC-001: secret path, per-consumer grants, ownership metadata, rotation — 90 days scheduled (the STAGE-07 verification target) plus immediate rotation on incident. Explain why day-one rotation is mandatory here regardless of schedule.
3. Write the remediated configuration: password replaced by a vault reference plus a `secrets:` block declaring consumer identity.
4. Design CTRL-SEC-002: where the scanner runs (pre-commit, CI), what it flags, the canary test proving it works (verification: a canary secret is blocked in a CI run). State what applies to an *already committed* secret — scanning does not scrub history.
5. Design CTRL-SEC-003 plus DETECT-007: explain the rule `count(config_read) >= 10 within 30 minutes per correlation ID`, why a correlation ID beats the username as the unit, and write the five-step response runbook.

## Expected observations

Six defects map to four controls: plaintext human-typed secret, no rotation (CTRL-SEC-001); nothing in the pipeline would have blocked the commit (CTRL-SEC-002); an admin session could read configuration wholesale, unmonitored — the channel that exposed it (CTRL-SEC-003); a standing static secret shared by two consumers across four warehouses (CTRL-SEC-004). DETECT-007 exists because bulk configuration reads are the harvesting pattern: ten reads in thirty minutes in one session is not administration, it is shopping.

## Questions

1. Why does rotating immediately — before any investigation concludes — outrank investigating first?
2. What does a per-consumer grant change about the *blast radius* of a leaked consumer credential?
3. Why does DETECT-007 count per correlation ID rather than per username?
4. After full migration to federated identities, what remains in the vault, and why does something remain?

## Deliverables

- Risk table: defect, evidence (quoted key), control mapping.
- Vault design: path, grant matrix, metadata, rotation policy.
- Remediated configuration (complete JSON).
- Scanning design with canary test; DETECT-007 explanation and five-step runbook.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Risk analysis | All six defects with quoted evidence and control IDs | 4 |
| Vault design | Path, grants, metadata, 90-day + on-incident rotation | 5 |
| Remediated config | No embedded secret; clean vault reference | 3 |
| Scanning design | Pre-commit + CI, canary test, history caveat | 3 |
| DETECT-007 runbook | Logic, correlation-ID reasoning, response steps | 3 |
| Federation end-state | Standing password eliminated; residual use justified | 2 |
| **Total** | | **20** |

## Hints

1. The fixture's `reuseNotes` is the quiet catastrophe — count how many systems one typed password unlocks.
2. A remediated config containing any literal password fails the lab; the reference must be path plus consumer identity.
3. Correlation IDs group *one working session's* activity — the unit of suspicious behavior.

## Solution

**Reasoning.** STAGE-07's impact is blast-radius multiplication: one readable block unlocks four warehouses, and rotation is slow because owners are unknown [REF-011] (T1552.001, defensive framing), [REF-017]. Each control attacks one multiplier: vault grants per consumer (CTRL-SEC-001), scanning stops new plaintext (CTRL-SEC-002), admin monitoring catches harvesting (CTRL-SEC-003), federation ends standing secrets (CTRL-SEC-004).

**Risk table (model answer):** plaintext password at rest (CTRL-SEC-001/002); human-typed weak password ("Hunter2ButSynthetic!" — fictional but patterned like real weak choices) (CTRL-SEC-001); reused across wh-a–wh-d (CTRL-SEC-001, the seed of STAGE-09); never rotated since Nov 2024 (CTRL-SEC-001); two consumers, one identity (CTRL-SEC-004); readable wholesale through unmonitored admin sessions (CTRL-SEC-003).

**Vault design.** Path `vault/secret/northbank/warehouses/wh-a/svc-mcp-adw`; grants — the `warehouse-sql` MCP server and the `nightly-reconciliation` job each read only this path, no human principals; metadata: owner team, consumers, rotation cadence, last-rotated, incident link. Rotation: every 90 days (verification: all service credentials resolve from the secrets manager with 90-day rotation) *and immediately on exposure* — the fixture itself documents admin-session readability, and a needless rotation costs minutes while a skipped one costs four warehouses. The old value is retired; any further use of it is by definition an attacker.

**Remediated configuration:**

```json
{
  "_synthetic": "Remediated training fixture.",
  "configId": "mcpConfig/warehouse-a/daily",
  "name": "MCP_ADW_daily",
  "target": "wh-a.northbank.example:1433/WarehouseA",
  "secrets": {
    "provider": "northbank-vault",
    "path": "vault/secret/northbank/warehouses/wh-a/svc-mcp-adw",
    "consumerIdentity": "svc:warehouse-sql-mcp",
    "versionPin": "latest-within-rotation-window",
    "cacheTtlSeconds": 300
  }
}
```

**Scanning (CTRL-SEC-002).** Pre-commit hook plus CI job flag credential patterns in configs, docs, and code; CI plants a canary and the build must fail on it; findings open a rotation task, not a deletion — the secret is already in history.

**DETECT-007 (CTRL-SEC-003).** The rule counts `config_read` actions per correlation ID — one administrative session — within 30 minutes; ten or more trips because legitimate admin work is targeted while harvesting is bulk. A correlation ID beats the username: an admin account used all day by one person is normal; one session reading ten configs is not. Runbook: (1) page on-call; (2) freeze the recorded session (CTRL-SEC-003 requires recording); (3) list every object read; (4) rotate every credential contained; (5) review the reader's recent activity for staging a larger exfiltration.

**Federation end-state (CTRL-SEC-004).** Consumers authenticate as themselves (workload identity) and receive short-lived database credentials at connect time; the standing password disappears. The vault keeps bootstrap and break-glass roots — something must authenticate the first connection — but static service passwords reach the registry's target: zero.

**Answers.** Q1: the fixture's `passwordPolicy` proves an admin session could read the block; investigating misuse takes days, rotation takes minutes — asymmetric cost dictates order. Q2: a leaked consumer credential now opens one path for one consumer, instead of four warehouses for two consumers plus whatever else the memorable password matches. Q3: the harvesting unit is a session, not an account — per-account counting misses rapid bulk reads and false-alarms normal admin days. Q4: bootstrap and break-glass roots remain; the goal is zero *static service* credentials, not an empty vault.

## Common pitfalls

- "Deleting" the plaintext and calling it remediated — the value is in history and every checkout; rotation is the fix.
- Granting the vault path to a *team* instead of a consumer identity; grants follow workloads.
- Writing the DETECT-007 alert without a runbook; an unowned alert is detection theater.
- Confusing scanning (stops new plaintext) with rotation (kills old plaintext) — both, in reverse order of urgency.

## Further challenges

1. Draft the canary-secret CI test as five lines of pseudocode, asserting the build fails.
2. Split the reconciliation job into read-only and write jobs — which vault paths and grants change?
3. Write the auditor note explaining why day-one rotation preceded the investigation's close.
