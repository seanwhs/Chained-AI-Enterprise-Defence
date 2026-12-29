# Part 8: Database and Warehouse Security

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


> **What you'll learn** — Why one weak shared password across four MSSQL warehouses destroys both security and accountability, and how per-workload identities, least privilege, linked-server governance, and monitoring restore it. You will read the registry's STAGE-09 and STAGE-10 facts, hand-run the DETECT-009 correlation on synthetic login events, and sequence a credential rotation that does not break the business.

## Prerequisites

- Parts 5 and 6, which followed the `MCP_ADW_daily` credential out of the configuration store and through the MCP boundary — this part is where it lands.
- Part 2's identity habit generalized: everything that connects should prove *what it is*, databases included.
- Basic SQL vocabulary (login, schema, grant); no database administration experience required.

## Learning objectives

- State the STAGE-09 scenario fact: a weak shared password authenticates to all four bank MSSQL warehouses (COMP-012 through COMP-015), so no warehouse can tell which workload is connecting (THREAT-009).
- Apply CTRL-DATA-001 (one database identity per workload, vault-issued and rotated) and CTRL-DATA-002 (least privilege with separated read/write/admin planes).
- Explain the STAGE-10 trust-expansion problem — linked servers, OPENQUERY, and `fz_*` parameter tables — and its governance controls CTRL-DATA-003 and CTRL-DATA-004.
- Hand-execute the DETECT-009 correlation (one login from multiple hosts or warehouses) and the DETECT-010 signal (metadata and OPENQUERY activity by non-ETL logins) on TELEM-010/011 events.
- Sequence a credential rotation safely, the way SOCINV-006 asks: which order minimizes business impact?

## Concept

**What** is the warehouse zone? The case study's four bank warehouses — warehouse A, B, C, and D (COMP-012..015, `wh-a.sql.example` through `wh-d.sql.example` in the synthetic lab data) — hold analytics and operational data classified *confidential* (ASSET-008). They are critical-tier components, and the registry draws a distinct trust boundary around their web of interconnections: TB-05, *cross-warehouse trust*, where "linked servers and cross-database queries create lateral trust between warehouses; must be cataloged and firewalled."

**Why** does a shared password matter so much? Walk the registry's chain. STAGE-07 produced a harvested credential; STAGE-09's summary delivers the punchline: *the credential harvested in stage seven is a weak shared password reused across four bank MSSQL data warehouses. One secret now unlocks four critical systems, and none of them can tell which workload is actually connecting.* Two failures in one. First, blast radius: one leaked secret becomes four compromised warehouses (THREAT-009). Second, accountability: when every ETL job, BI tool, and integration logs in as the same login, audit trails cannot answer "who read this table?" — which is exactly the question an incident responder needs answered. The registry's root causes name the habits behind it: shared service accounts for convenience, weak password generation, no vault-managed rotation, no workload identity, and login monitoring that cannot flag the same credential from multiple sources.

**When** do the failures compound? STAGE-10 shows the answer: even with the front-door credential fixed, the warehouses trust *each other*. Linked servers (a SQL Server configuration letting one server execute queries against another), ad-hoc `OPENQUERY` distributed queries, and behavior-controlling `fz_*` parameter tables create standing lateral paths. The registry's summary: *a query on one server silently executes with authority on another, so the attacker's reach expands across the warehouse zone without a single new login.* THREAT-010 names it *cross-database lateral trust*.

**How** do we defend? Five controls, in dependency order:

1. **CTRL-DATA-001 — Unique per-workload database identities.** One identity per workload, issued by the vault and rotated automatically; shared passwords across systems are prohibited. Verification: a cross-warehouse credential-reuse test shows denial and alerting.
2. **CTRL-DATA-002 — Least-privilege database authorization.** Separate read/write/admin planes per workload; row- and column-level restrictions where sensitivity demands it. The registry maps this to NIST SP 800-53 Rev. 5 AC-6, Least Privilege.
3. **CTRL-SEC-001 — Secrets manager with rotation**, the vault that issues and rotates the identities above.
4. **CTRL-DATA-003 — Linked-server governance.** Inventory every linked server with owner and purpose; scoped credentials only; disable ad-hoc distributed queries. Verification: a baseline scan confirms ad-hoc distributed queries are disabled.
5. **CTRL-DATA-004 — Parameter-table governance.** Behavior-controlling `fz_*` tables go under change control with audit trails and owner sign-off. Verification: an unapproved parameter change is detected by drift report.

Underneath it all, **CTRL-DATA-005** watches: database access monitoring for logins (host, credential, failure bursts), metadata reconnaissance, and bulk reads across warehouses — feeding detections DETECT-009 and DETECT-010.

## Worked example

The lab dataset (`content/telemetry/soc-lab.ndjson`) contains scenario TSCEN-006: one login, four hosts, four warehouses, inside fifteen minutes. Here is the shape — before and after the fix:

```
  BEFORE (as-found): one login, total reach

     sbx-4471.sandbox.example ---> wh-a.sql.example   \
     app-01.corp.example      ---> wh-b.sql.example    \  all as
     bi-01.corp.example       ---> wh-c.sql.example    /  login:
     203.0.113.73 (untrusted) ---> wh-d.sql.example   /  mcp_adw_daily

     Four warehouses cannot distinguish a sandbox task from a BI
     server from an unknown external host. DETECT-009 fires only
     because the SAME login_name appears from >1 host and >1 server.

  AFTER (CTRL-DATA-001/002): one identity per workload

     etl-svc        -> identity etl_wh_a_reader   -> wh-a (schema: sales_ro)
     bi-svc         -> identity bi_wh_c_reader    -> wh-c (schema: bi_ro)
     mcp agent task -> broker lease (aud=wh-a)    -> wh-a only, 900s TTL
     (each identity has ONE designated client host; any other
      host = anomaly = DETECT-009 fires with precise attribution)
```

Now run the detection by hand on the synthetic events (times UTC, 2026-12-14):

| ts | login_name | server | client_host | result |
|---|---|---|---|---|
| 05:00 | mcp_adw_daily | wh-a.sql.example | sbx-4471.sandbox.example | success |
| 05:05 | mcp_adw_daily | wh-b.sql.example | app-01.corp.example | success |
| 05:10 | mcp_adw_daily | wh-c.sql.example | bi-01.corp.example | success |
| 05:15 | mcp_adw_daily | wh-d.sql.example | 203.0.113.73 | success |

DETECT-009's logic groups authentications by `login_name` per one-hour bucket and alerts when `count(DISTINCT client_host) > 1 OR count(DISTINCT server) > 1`. Count them: four distinct hosts, four distinct servers, one login. The alert fires — the lab's TELEM-014 record at 05:21 marks it *critical*: "Warehouse credential used from four hosts across four warehouses" (correlation `corr-s6-0360`).

That alert raises SOCINV-006's rotation question. Sequencing matters because rotating a shared credential blindly breaks every workload using it *and* can lock you out mid-incident. The safe order: (1) map every current user of the shared login from TELEM-010 history and the configuration store; (2) contain the untrusted sources first — block the untrusted host at the network layer so the attacker's sessions die regardless of rotation; (3) rotate per warehouse with a coordinated window per workload, moving each workload to its new vault-issued identity (CTRL-DATA-001) rather than a new shared secret; (4) verify with CTRL-DATA-005 that old-credential logins show *failures* and no new successes anywhere; (5) record the whole sequence as evidence before and during the change, per CTRL-IR-003's evidence-before-remediation habit.

The STAGE-10 half completes the defense: after identities are unique, prune the lateral web. A linked-server inventory row looks like: `wh-a -> wh-b, owner: finance-data-eng, purpose: nightly settlement feed, credential: scoped settlement_ro, ad-hoc OPENQUERY: disabled`. Anything without an owner and purpose is a candidate for removal, and any `sys.servers` enumeration by a login outside the ETL allowlist is DETECT-010's reconnaissance signal — the lab data shows exactly that probe arriving via the MCP path in scenario TSCEN-004 (`SELECT name FROM sys.servers`, `authorized=false`).

## Practice exercises

1. **Detection by hand.** Using the table above, compute DETECT-009's two counts per one-hour bucket. Then write the *baseline* version of the same table for a healthy estate — which columns stay constant per login, and which column's variation is the signal? Finally, sketch the SQL-like query you would run against TELEM-010 to produce both tables.
2. **Identity design.** Three workloads share warehouse C today: a nightly ETL job (read/write on staging schemas), a BI service (read-only on reporting schemas), and a support tool (occasional row-level fixes on customer records). Design the per-workload identities, their privilege planes, and each one's designated client host — then state what the DETECT-009 alert looks like when the support tool's identity is used from the BI server.
3. **Linked-server inventory.** Draft the registry row for a linked server you would *reject*: no owner, privileged static credential, `OPENQUERY` allowed. Cite the CTRL-DATA-003 verification criterion that a baseline scan would apply, and the CTRL-DATA-004 change that governs a row inserted into an `fz_*` routing table.

## Expected outcomes

You can explain, in one paragraph each, why shared warehouse credentials destroy attribution and why linked servers expand reach without new logins. You can hand-run DETECT-009's correlation and recognize DETECT-010's reconnaissance signal. You can design a per-workload identity model with separated privilege planes, govern the `fz_*` tables that steer warehouse behavior, and sequence an incident-time rotation that contains first, rotates with the business, and verifies with telemetry.

## Knowledge check

1. STAGE-09 says none of the four warehouses "can tell which workload is actually connecting." Which control restores that answer, and how?

   **Answer:** CTRL-DATA-001 — one vault-issued identity per workload. With unique identities, every session's login name maps to exactly one workload on one designated host, so audit trails answer "who read this table," and any cross-host or cross-warehouse reuse of a login becomes a precise DETECT-009 anomaly instead of background noise.

2. Why does the registry treat `fz_*` parameter tables as a security control target (CTRL-DATA-004), not just a data-quality concern?

   **Answer:** Because they are *behavior-controlling*: a row change can reroute processing, alter validation, or change what a workflow does — business logic edited through data. Without change control, audit trails, and owner sign-off, a single unapproved row insert silently changes system behavior, which is why the verification is a drift report that detects unapproved parameter changes.

3. DETECT-010 watches for metadata and OPENQUERY activity by logins *outside* the ETL service allowlist. What is the defensive reasoning?

   **Answer:** Enumerating `sys.servers` and bursting `OPENQUERY` calls are reconnaissance for cross-database propagation — mapping the lateral trust web before expanding through it. Legitimate ETL uses linked servers routinely, so the allowlist suppresses noise; the same activity from any other login is a high-signal early warning that someone is charting TB-05's paths.

4. During SOCINV-006's rotation, why contain the untrusted source *before* rotating the shared credential?

   **Answer:** Because rotation alone does not evict an attacker who already holds the secret's sessions — and an unsequenced rotation breaks every legitimate workload at once, creating pressure to revert or share the new password again. Containment first stops the misuse; workload-by-workload rotation with vault-issued identities then restores attribution without an outage.

## Summary

- STAGE-09's fact: one weak shared password unlocks all four MSSQL warehouses — a blast-radius failure (THREAT-009) and an attribution failure at once.
- The fix is identity: CTRL-DATA-001 issues one vault-rotated identity per workload; CTRL-DATA-002 separates read/write/admin planes per least privilege (NIST SP 800-53 AC-6).
- STAGE-10's fact: linked servers, ad-hoc OPENQUERY, and `fz_*` parameter tables form standing lateral trust (TB-05) — governed by CTRL-DATA-003 inventories, CTRL-DATA-004 change control, and disabled ad-hoc distributed queries.
- DETECT-009 (one login, many hosts/warehouses) and DETECT-010 (metadata/OPENQUERY reconnaissance by non-ETL logins) on TELEM-010/011 are the tripwires, exercised by TSCEN-006 in the lab data.
- Rotation is a sequenced operation: map users, contain untrusted sources first, rotate per workload, verify old credentials fail everywhere, and preserve evidence throughout.

## What's next

Part 9 crosses the partner boundary: middleware, the exposed Swagger specification, and the spoofable application header standing between partners and customer data.

## References

- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls for Information Systems and Organizations — NIST
- [REF-017] OWASP Secrets Management Cheat Sheet — OWASP Foundation
- [REF-013] CIS Critical Security Controls, Version 8 — Center for Internet Security
