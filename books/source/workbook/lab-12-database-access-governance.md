# Lab 12: Database Access Governance

## In plain language: Databases and warehouses

> **Picture it like this:** A records room holding everything, with links to other records rooms.

- **What:** Databases store live data. Warehouses gather large amounts for analysis.
- **Why it matters:** One broad account or cross-database link can expose far more than intended.
- **When to care:** Wherever services or agents query data.
- **How to defend:** Give each caller its own least-privilege account and review links between databases.

```flow
1. Caller authenticates
2. Role limits the tables
3. Query runs
4. Access is audited
```


**Maps to:** STAGE-09 · **Registry IDs:** LAB-012, CTRL-DATA-001, CTRL-DATA-002, CTRL-SEC-001 · **Difficulty:** Intermediate

> All hostnames, logins, and passwords in this lab are synthetic (`.example` hosts, fabricated credentials that authenticate nowhere). Every exercise is design work on paper plus queries against synthetic audit data. Never attempt any login, rotation, or scan against a real database.

## Scenario

Northbank's four MSSQL warehouses — `wh-a.sql.example` through `wh-d.sql.example` — grew up faster than their access model did. The platform team admits, sheepishly, that all four servers accept the *same* service password, `Warehouse2023!` (synthetic, of course — and weak by design), shared by every workload from ETL jobs to the BI platform. The case study calls this STAGE-09, shared warehouse credentials: one password authenticates to four servers, which destroys attribution (whose query was that?) and containment (rotating one workload's credential rotates everyone's). You are the data-platform security engineer. Your job is to design the replacement — per-workload identities issued from a vault, least-privilege roles per workload — and to write the correlation query that proves, on synthetic audit data, that the shared-credential era is over (DETECT-009).

## Learning objectives

- Explain how one shared warehouse credential breaks attribution, containment, and blast-radius math (THREAT-009).
- Design a per-workload identity map satisfying CTRL-DATA-001 and vault-based issuance satisfying CTRL-SEC-001.
- Design least-privilege roles with separated read/write/admin planes per workload (CTRL-DATA-002).
- Write and interpret the DETECT-009 cross-host correlation query over TELEM-010 database authentication events.
- Plan a rotation sequence that retires the shared password without an outage.

## Prerequisites

- Reading of Chapter 12 (Database Identity and Warehouse Security) or Lab 8 (secrets management) is helpful context.
- Vocabulary: *service account* — a login used by software, not a person; *vault* — a secrets manager issuing and rotating credentials automatically [REF-017]; *TELEM-010* — the registry's database-authentication event schema (fields: `login_name`, `server`, `client_host`, `result`, `correlation_id`, `ts`).
- Paper, editor, and the synthetic dataset `content/telemetry/soc-lab.ndjson` for the detection step.

## Required synthetic files and fixtures

**Fixture 1 — `warehouse-access-as-found.example.yaml`** (inventoried from the configuration store; fully synthetic):

```yaml
# Northbank warehouse credential inventory — AS-FOUND (SYNTHETIC)
shared_credential:
  login_name: wh_svc            # one login for everything
  password: "Warehouse2023!-SYNTHETIC"   # weak, reused, in a config file
  servers: [wh-a.sql.example, wh-b.sql.example, wh-c.sql.example, wh-d.sql.example]
workloads:
  - {name: etl-nightly,   hosts: [etl-01.corp.example, etl-02.corp.example], needs: read+write on staging schemas}
  - {name: bi-platform,   hosts: [bi-01.corp.example],                       needs: read on reporting marts}
  - {name: agent-platform,hosts: [sbx-4471.sandbox.example],                 needs: scoped daily query via MCP}
  - {name: app-orders,    hosts: [app-01.corp.example],                      needs: read+write on orders schema, wh-a only}
```

**Fixture 2 — the synthetic audit dataset** `content/telemetry/soc-lab.ndjson` (457 events, one line of JSON per event; TELEM-010 lines are database authentications). Filter with standard command-line tools; no database connection is needed or permitted.

## Instructions

1. **Name the damage.** For the as-found model, write three bullets: one on attribution (all four servers log the same `login_name`, so an investigation cannot tell workloads apart), one on containment (rotation is all-or-nothing), and one on blast radius (one leaked password equals four warehouses — SIM-005's premise).
2. **Design the identity map (CTRL-DATA-001).** Replace `wh_svc` with one identity per workload from Fixture 1: `etl_rw_a`, `etl_rw_b`, `bi_ro`, `agent_daily_broker`, `orders_app_rw`. For each, record: owning workload, source host allowlist, target warehouse(s), issuing vault, rotation window (90 days maximum, automatic). Rule: no identity authenticates to more than one warehouse.
3. **Route issuance through the vault (CTRL-SEC-001).** Describe how each workload obtains its credential at startup from the vault with a per-consumer grant — no human-readable passwords, no credentials in config files — and how rotation happens without redeployment. Note where the AI platform differs: its warehouse credential should be broker-issued per session with audience and expiry (CTRL-MCP-003), not a standing secret.
4. **Design least-privilege roles (CTRL-DATA-002).** For each workload, define three planes — read, write, admin — and grant only the planes the workload needs. `bi_ro` gets read on reporting marts only; `orders_app_rw` gets its own schema on wh-a only; nobody gets admin except a JIT-elevated DBA role. Add row- or column-level restrictions for any customer-identifying columns.
5. **Write the DETECT-009 correlation query.** Using the TELEM-010 field names, express the detection against the synthetic dataset (pseudo-SQL is fine):
   group authentication events by `login_name` per hour bucket and alert when `count(DISTINCT client_host) > 1` **or** `count(DISTINCT server) > 1`.
   Run the equivalent filter over `content/telemetry/soc-lab.ndjson` with command-line tools and list the flagged logins.
6. **Interpret the results.** The query flags `etl_rw` (three ETL/BI hosts across four warehouses) *and* `mcp_adw_daily` (four hosts including an external-range address). Decide, with reasons, which is a design flaw still to be fixed and which is an active incident, and note that DETECT-009 needs a per-login baseline to stay precise.
7. **Plan the migration.** Sequence the cutover: create identities → grant roles → move workloads one at a time → verify each old login shows zero successes → revoke `wh_svc` → confirm the cross-host query is quiet. State the verification from the stage's own checklist: *no credential authenticates successfully to more than one warehouse*.

## Expected observations

Step 5 flags two logins. `etl_rw` appears from `etl-01.corp.example`, `etl-02.corp.example`, and `bi-01.corp.example` across all four warehouses — the as-found shared pattern surviving as a "service" login; under the new design this becomes several single-warehouse identities, so the alert would go quiet. `mcp_adw_daily` authenticates from `sbx-4471.sandbox.example`, `app-01.corp.example`, `bi-01.corp.example`, and the synthetic external address `203.0.113.73` — four hosts, four warehouses, within 05:00–05:15 — an active reuse incident (TSCEN-006), which the dataset's own DETECT-009 alert at 05:21 confirms. Baseline rows (single host per login, business hours) stay quiet, showing the detection is usable.

## Questions

1. Why does a shared credential defeat attribution even when every warehouse logs faithfully?
2. In step 6, both flagged logins look similar to the query. What property distinguishes a mis-designed-but-legitimate shared login from a stolen one, and which control fixes the former?
3. Why should the agent platform have *no* standing warehouse credential at all, even a unique one?
4. What is the operational meaning of the stage verification "no credential authenticates successfully to more than one warehouse," expressed as a query result?

## Deliverables

- Damage assessment (three bullets).
- Identity map table: identity, workload, host allowlist, warehouse scope, vault issuer, rotation window.
- Role matrix with read/write/admin planes per workload.
- DETECT-009 query text plus the flagged-login output from the synthetic dataset.
- Migration plan with the cutover sequence and its verification criterion.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Damage assessment | Attribution, containment, blast radius each argued from the fixture | 3 |
| Identity map | One identity per workload, no cross-warehouse identity, vault-issued | 5 |
| Role matrix | Least-privilege planes, sensible restrictions, JIT admin only | 4 |
| DETECT-009 query | Correct fields and thresholds; runs against synthetic data | 4 |
| Interpretation | Distinguishes design flaw from incident; notes baseline need | 2 |
| Migration plan | Safe ordering; ends with the stage's verification criterion | 2 |
| **Total** | | **20** |

## Hints

1. The query is easy; the *tuning* is the lesson. Ask what each flagged row would look like after your identity map lands — that is how you prove the design works.
2. For the agent platform, revisit CTRL-MCP-003: credentials should be short-lived, audience-bound, and broker-issued, with issuance logged.
3. When sequencing rotation, rotate the *least* privileged, most-used workload first to find gaps in your role design while the shared password still works as a fallback.

## Solution

**Why each step matters.** Shared credentials are not primarily a password-strength problem — they are an *identity* problem. Four warehouses accepting one login means the audit trail has a resolution of "someone," rotation is a coordinated outage, and the blast radius of any single leak is the entire warehouse zone (THREAT-009; SIM-005 shows one warehouse becoming four). The fix is architectural: unique identities (CTRL-DATA-001), least privilege (CTRL-DATA-002), vault custody with automatic rotation (CTRL-SEC-001), and a detection that verifies the property continuously (CTRL-DATA-005 via DETECT-009).

**Identity map (model answer).** `etl_rw_a` → etl-01/etl-02 → wh-a staging, read+write, vault-issued, 90-day automatic rotation; `etl_rw_b` → same hosts → wh-b, same planes; `bi_ro` → bi-01 → reporting marts on wh-d, read-only; `orders_app_rw` → app-01 → wh-a orders schema only, read+write, column-restricted on customer identifiers; `agent_daily_broker` → no standing credential at all — the MCP broker issues a scoped, audience-bound, minutes-TTL credential per session (CTRL-MCP-003). Every row satisfies the invariant: one identity, one warehouse, one host allowlist.

**Role matrix (model answer).** Read plane: `bi_ro` (marts), `agent_*` (scoped tables). Write plane: `etl_rw_*` (staging only), `orders_app_rw` (orders schema). Admin plane: none standing; JIT-elevated DBA with session recording. Sensitive columns (customer identifiers) are tokenized at the warehouse layer so read plane access does not equal identity access — the tie-in to CTRL-SP-005.

**DETECT-009 (model answer).** `SELECT login_name, date_bucket, count(DISTINCT client_host) AS hosts, count(DISTINCT server) AS warehouses FROM db_auth GROUP BY login_name, hour(ts) HAVING hosts > 1 OR warehouses > 1` — alert on any result. On the synthetic dataset this flags `etl_rw` (3 hosts × 4 warehouses, baseline pattern) and `mcp_adw_daily` (4 hosts × 4 warehouses, 05:00–05:15, including `203.0.113.73` → wh-d). Interpretation: `etl_rw` is a *design* finding — the as-found shared pattern — fixed by the identity map, after which the query must be quiet for it. `mcp_adw_daily` is an *incident*: a login that should exist only as broker-issued, short-lived grants is authenticating interactively across the zone from an external-range host. Same detection, two different responses — which is why DETECT-009 pairs with per-login baselines rather than firing blindly.

**Migration plan (model answer).** (1) Create identities and roles in parallel; (2) cut over `orders_app_rw` first (small blast radius, validates the pattern); (3) cut over ETL identities schema by schema; (4) move BI reads; (5) retire the agent platform's standing credential for broker issuance; (6) watch each old login's success count reach zero; (7) revoke `wh_svc` everywhere; (8) confirm DETECT-009 fires only on genuine anomalies. Verification, quoted from the stage block: *no credential authenticates successfully to more than one warehouse* (the cross-host query on synthetic audit data); *credentials rotate automatically within policy window* (the vault rotation report).

**Question answers.** Q1: because the audit trail records the *login*, not the workload — four teams share one identity, so no query can be attributed, and an attacker using the same login is indistinguishable from all of them. Q2: legitimacy is a *pattern property* (stable host set, business hours, known purpose) while theft shows new hosts/ranges and rapid cross-warehouse spread; the former is fixed by CTRL-DATA-001's one-identity-per-workload rule, after which the pattern property becomes an invariant. Q3: a standing credential, however unique, is a persistent secret that can leak and outlive its task; broker-issued dynamic credentials expire in minutes, bind to an audience, and make every issuance attributable (CTRL-MCP-003, THREAT-008's lesson carried into STAGE-09). Q4: the query returns zero rows for every legitimate login — the invariant is now continuously enforced rather than assumed.

## Common pitfalls

- Designing unique identities but letting them share one *role* with broad rights — you fixed attribution, not privilege (CTRL-DATA-002 is separate).
- Flagging `etl_rw` and calling it an incident without checking the baseline; detections need tuned baselines or they train analysts to ignore them.
- Revoking the shared credential first "to be safe," causing an outage — sequence cutover before revocation.
- Leaving the agent platform with a unique-but-standing credential; the modern fix is broker issuance, not a better static password.

## Further challenges

1. Extend the identity map to cover break-glass DBA access with CTRL-IAM-005 (just-in-time elevation, approval, expiry, session recording).
2. Write the vault rotation report format that satisfies CTRL-SEC-001's verification, and the quarterly reconciliation that proves zero static service credentials outside the vault.
3. Take TSCEN-006's timeline (05:00–05:15) and sequence the *incident* response: which credential rotates first, and in what order do the warehouses re-authenticate workloads?
