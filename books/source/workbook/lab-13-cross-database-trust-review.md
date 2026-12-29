# Lab 13: Cross-Database Trust Review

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


**Maps to:** STAGE-10 · **Registry IDs:** LAB-013, CTRL-DATA-003, CTRL-DATA-004, CTRL-DATA-005 · **Difficulty:** Advanced

> Every server, login, table, and row in this lab is synthetic (`.example` hosts, fabricated data). Linked-server configurations and OPENQUERY statements appear as inert text for review only — run nothing against any real database, ever.

## Scenario

Last quarter, an audit note observed that "the warehouses trust each other," and nobody could produce the list of exactly how. You are the database security architect tasked with finding out. A *linked server* is a SQL Server configuration that lets one server execute queries against another, creating lateral trust between databases; combined with `OPENQUERY` (a pass-through query executed on the remote server) and behavior-controlling parameter tables (the enterprise's `fz_*` convention), a compromise of one warehouse can quietly become an authority over all of them. This is STAGE-10, cross-database trust expansion (THREAT-010), and it sits behind trust boundary TB-05. Your job: inventory the as-found trust web from the synthetic export below, design the governed model (every link owned, scoped, and approved; parameter tables under change control; ad-hoc distributed queries disabled), and define the monitoring that watches the boundary (DETECT-010).

## Learning objectives

- Inventory linked servers, OPENQUERY usage, and `fz_*` parameter tables from a synthetic configuration export.
- Explain how lateral trust converts a single-warehouse compromise into a warehouse-zone compromise.
- Design the governed trust model for CTRL-DATA-003 (linked-server governance) and CTRL-DATA-004 (parameter-table governance).
- Express the DETECT-010 detection over TELEM-011 events and set its baseline.
- Draft a configuration baseline that disables ad-hoc distributed queries everywhere.

## Prerequisites

- Reading of Chapter 13 (Cross-Database Trust and Data Governance) and Lab 12's identity model (your governed links will use scoped per-workload credentials).
- Vocabulary: *linked server* — registry definition, a configuration creating lateral trust; *OPENQUERY* — executes a pass-through query on a linked server; *parameter table* — a table whose rows change application or job behavior without a code change; *drift report* — a comparison of live configuration against the approved record.
- The synthetic audit dataset `content/telemetry/soc-lab.ndjson` (TELEM-011 lines) for the monitoring step.

## Required synthetic files and fixtures

**Fixture 1 — `warehouse-trust-as-found.example.sql`** (configuration export; inert, synthetic):

```sql
-- Northbank warehouse trust export — AS-FOUND (SYNTHETIC, .example hosts)
-- On wh-a.sql.example:
EXEC sp_addlinkedserver @server='wh-b.sql.example';
EXEC sp_addlinkedserver @server='wh-c.sql.example';
EXEC sp_addlinkedserver @server='wh-d.sql.example';
-- Link logins: all three links use login 'wh_svc' (the shared credential from Lab 12)
-- Ad hoc distributed queries: ON  (allows inline ad-hoc names like wh-b...db.table)
-- Observed queries last month:
SELECT * FROM sys.servers;                                    -- metadata enumeration
SELECT * FROM OPENQUERY([wh-b.sql.example], 'SELECT param,value FROM dbo.fz_etl');
SELECT * FROM OPENQUERY([wh-c.sql.example], 'SELECT param,value FROM dbo.fz_route');
INSERT INTO OPENQUERY([wh-d.sql.example], 'SELECT param,value FROM dbo.fz_route')
  VALUES ('nightly_cutoff','23:00');

-- fz_* parameter tables (rows control job behavior; note the unaudited change):
-- wh-b.dbo.fz_etl:  batch_size=10000, retry=3, window_start='22:00'
-- wh-c.dbo.fz_route: route=A, fallback=B, nightly_cutoff='02:00'  (changed 3 days ago; no approval record)
-- wh-d.dbo.fz_route: nightly_cutoff='23:00'                       (written via OPENQUERY from wh-a, above)
```

**Fixture 2 — synthetic audit events**: TELEM-011 lines in `content/telemetry/soc-lab.ndjson` (fields: `server`, `login_name`, `query_class` ∈ `metadata|openquery|linked_insert|bulk_read`, `linked_server`, `tables`, `correlation_id`, `ts`).

## Instructions

1. **Build the inventory.** From Fixture 1, produce a table of every trust edge: originating server, target linked server, login used, query classes observed, business purpose (inferred — mark inferences as assumptions). Your table should show wh-a holding three outbound links and no documented owner for any of them.
2. **Trace the authority flow.** In three sentences, explain what a compromise of wh-a grants: reads on three more warehouses via the shared `wh_svc` link credential, visibility of `fz_*` behavior rows, and — as the fixture's INSERT shows — the ability to *write* behavior changes on wh-d remotely.
3. **Design the governed trust model (CTRL-DATA-003).** Rewrite the trust model: every linked server gets an approved registry record (owner, purpose, scope, expiry); link credentials are replaced with scoped per-workload identities from Lab 12's map (never the shared `wh_svc`); unapproved links are removed on a schedule; exceptions carry expiry dates. Add the configuration baseline: *ad hoc distributed queries disabled on all warehouses* — the control's own verification is a baseline scan proving it.
4. **Design parameter-table governance (CTRL-DATA-004).** Put `fz_*` tables under change control: a change workflow with owner sign-off, audit triggers on the tables, and a daily drift report comparing live rows against the approved record, sent to data owners. Apply this to the fixture's unaudited `nightly_cutoff='02:00'` change on wh-c — write the finding and the corrective action.
5. **Express DETECT-010 (CTRL-DATA-005).** Using TELEM-011 fields, write the detection: flag `query_class IN ('metadata','openquery')` where `login_name` is not an approved ETL service login. Run the equivalent filter over the synthetic dataset and list flagged events, grouping by `correlation_id`.
6. **Interpret the timeline.** The synthetic dataset contains a five-event chain (05:15–05:45, correlation `corr-s7-0361`): API docs fetch, `sys.servers` metadata enumeration from wh-a, three OPENQUERY probes against `dbo.fz_params` on wh-b/c/d, an unauthenticated middleware spec download, and a cache topology scan. Summarize what the adversary learned and which governed-model control would have interrupted each step.
7. **Write the boundary policy.** State TB-05's crossing rules in four lines: which identities may cross, which query classes are permitted for which logins, what is denied by default, and what fires an alert.

## Expected observations

The inventory shows three undocumented links from wh-a, all riding the shared `wh_svc` credential, with ad-hoc distributed queries enabled — so the zone is one shared password deep. The parameter tables contain one unaudited behavior change (`nightly_cutoff` on wh-c) plus a remote write into wh-d from wh-a. The DETECT-010 filter over the synthetic dataset flags the `corr-s7-0361` chain: one `metadata` event (`sys.servers`) and three `openquery` events against `dbo.fz_params` on wh-b/c/d, all by `mcp_adw_daily` — a login that is not an approved ETL service login. Legitimate scheduled ETL links (approved logins, known windows) stay quiet, demonstrating the tuned baseline.

## Questions

1. Why is a linked server with a scoped credential still riskier than an application-level integration with the same credential?
2. The INSERT into wh-d's `fz_route` succeeded. Which two controls should have stopped it, at which layers?
3. Why does DETECT-010 exclude approved ETL logins, and what does that exclusion cost you?
4. What changes in your inventory's risk rating once ad-hoc distributed queries are disabled, and why doesn't the risk drop to zero?

## Deliverables

- Trust-edge inventory table with owners, purposes, and assumptions marked.
- Authority-flow narrative (three sentences) for a wh-a compromise.
- Governed trust model: registry record schema, credential scoping, removal schedule, baseline statement.
- Parameter-table governance design: workflow, audit triggers, drift report.
- DETECT-010 query text, flagged-event output, and the five-event narrative.
- TB-05 boundary policy (four lines).

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Inventory completeness | All trust edges captured; assumptions flagged | 4 |
| Authority-flow reasoning | Correctly chains link credential, reads, and remote write | 3 |
| Governed model (CTRL-DATA-003) | Registry, scoped credentials, baseline, exceptions with expiry | 4 |
| Parameter governance (CTRL-DATA-004) | Workflow, triggers, drift report; fixture finding addressed | 3 |
| DETECT-010 analysis | Correct logic; flagged chain interpreted into knowledge-gained | 4 |
| Boundary policy | Default-deny rules with explicit alert conditions | 2 |
| **Total** | | **20** |

## Hints

1. The scariest artifact is not the SELECT — it is the INSERT. Reads leak knowledge; writes change behavior. Sort your findings by which ones let a remote server *act*.
2. For the baseline, the control's verification text is your spec: "Baseline scan confirms ad-hoc distributed queries disabled."
3. When interpreting `corr-s7-0361`, order the events by time and ask after each one: what does the adversary now know that they did not know before?

## Solution

**Why each step matters.** Cross-database trust is invisible until inventoried, because it lives in configuration rather than in application code — and each link quietly multiplies the blast radius of the weakest server in the chain (TB-05, THREAT-010). The governance pattern mirrors the whole book: inventory first, scoped identity second, change control for behavior-bearing data third, and detection to verify the invariant continuously.

**Inventory (model answer).** Edges: wh-a→wh-b, wh-a→wh-c, wh-a→wh-d; all use `wh_svc` (shared, over-privileged by construction); purposes unknown (assumption: ETL coordination, given `fz_etl`/`fz_route` usage); no owners on record; ad-hoc distributed queries enabled, permitting inline cross-server names beyond even the registered links. Risk: a wh-a compromise is a warehouse-zone compromise, and SIM-005's failure description says exactly this.

**Governed model (model answer).** Registry record per link: id, originating server, target, owner, purpose, scoped credential (per-workload identity from Lab 12, minimum planes), approval date, expiry. Anything without a record is removed after notice; exceptions are time-boxed. Configuration baseline: `ad hoc distributed queries = OFF` on all warehouses, enforced by the baseline scan and drift-checked in CI. Result: inline cross-server names fail at the engine, and each surviving link does only what its scoped identity allows — the trust graph shrinks from "everything to everything" to a short, owned, one-directional list.

**Parameter governance (model answer).** `fz_*` rows are behavior, not data: whoever can write them changes what jobs *do* without touching code. Control set: change workflow (proposal → owner sign-off → scheduled change row), audit triggers writing every insert/update/delete with actor and timestamp, daily drift report diffing live rows against approved values, routed to data owners. Fixture findings: the wh-c `nightly_cutoff='02:00'` change has no approval record (raise, review, revert or approve retroactively with sign-off); the wh-d write arrived *via OPENQUERY from wh-a*, bypassing the workflow entirely — fixed by CTRL-DATA-003 (scoped link credentials lacking write grants on `fz_*`) plus CTRL-DATA-004 (the trigger fires on the row write regardless of path, so the drift report catches it within a day).

**DETECT-010 (model answer).** `SELECT server, login_name, query_class, linked_server, ts FROM db_query_meta WHERE query_class IN ('metadata','openquery') AND login_name NOT IN (approved_etl_logins)` — alert, grouped by `correlation_id`. On the synthetic dataset this yields exactly the `corr-s7-0361` chain: `sys.servers` metadata at 05:30, then OPENQUERY probes against `dbo.fz_params` on wh-b (05:32), wh-c (05:33), wh-d (05:34), all by `mcp_adw_daily` — not an approved ETL login. Knowledge gained: the full server list, proof that cross-server execution works, and sight of the parameter tables controlling job behavior; with the 05:15 docs fetch and 05:40 spec download in the same correlation, the adversary holds the warehouse zone's architecture map. Interruptions: per-workload link credentials (no cross-server authority to abuse), disabled ad-hoc queries (the probe class fails at the engine), and the drift report (any `fz_*` touch outside the workflow surfaces within a day).

**Boundary policy (model answer).** Crossings only for registered links with scoped identities; `openquery` limited to approved ETL logins in approved windows; `metadata` and `linked_insert` denied for all non-ETL logins; default deny for everything else; any `sys.servers` read or `fz_*` access by a non-ETL login pages the SOC (DETECT-010).

**Question answers.** Q1: because the link authorizes a *server-to-server* relationship that survives application changes and is easy to forget — an app integration dies with its deployment, while a link silently outlives its purpose; that is why CTRL-DATA-003 demands expiry-dated approvals. Q2: CTRL-DATA-003 at the network/engine layer (the link identity lacks write grants; ad-hoc queries disabled) and CTRL-DATA-004 at the data layer (change workflow + audit trigger on `fz_route`). Q3: the exclusion suppresses known-good noise, at the cost of blindness to an abused *approved* login — which is why the exclusion is per-login and the drift report still covers `fz_*` changes even from ETL logins. Q4: the easy propagation path dies, so the zone is no longer one-password deep — but registered links remain intentional trust, so residual risk is the set of approved edges themselves; governance manages them, it does not pretend they are zero-risk.

## Common pitfalls

- Inventorying only the `sp_addlinkedserver` calls and missing ad-hoc distributed queries, which permit cross-server names with no registration at all.
- Treating `fz_*` tables as ordinary data — they are executable behavior in table clothing, and their change path is an attack surface.
- Scoping link credentials to "another sysadmin account" — scope means minimum planes on minimum objects, or you have only renamed the shared credential.
- Reading DETECT-010's output as an attack without the correlation grouping — a single probe is a curiosity; the chain, in one `correlation_id`, is a campaign.

## Further challenges

1. Add CTRL-DATA-002 depth: design the column-level rule that keeps tokenized customer identifiers unreadable through any registered link.
2. Write the drift report's diff format (table, column, old, new, actor, approval ref) and its escalation path when a change has no approval record.
3. Simulate the governed model against SIM-005: with per-workload identities and disabled ad-hoc queries, why does one compromised warehouse stay one?
