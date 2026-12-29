# Chapter 13: Cross-Database Trust and Data Governance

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


> **In this chapter** — Databases can trust each other: linked servers, distributed queries, and shared parameter tables let one system execute with the authority of another. In the case study's tenth stage, catalog views, distributed queries, and a family of parameter tables reveal a web of standing trust that expands an attacker's reach across the warehouse zone without a single new login (STAGE-10). This chapter covers governing that trust: linked-server inventory, distributed-query disablement, parameter-table change control, lineage, and blast-radius reduction (DETECT-010).

## Learning objectives

- Explain how linked servers and ad-hoc distributed queries create standing lateral trust between database systems.
- Build a governed inventory of linked servers with owner, purpose, and credential scope (CTRL-DATA-003).
- Disable ad-hoc distributed queries and replace OPENQUERY patterns with governed interfaces (CTRL-DATA-003).
- Place behavior-controlling parameter tables (the `fz_*` family) under change control with audit trails (CTRL-DATA-004).
- Document data lineage for cross-system flows so blast radius is knowable.
- Monitor metadata enumeration and distributed-query activity as reconnaissance signals (DETECT-010, TELEM-011).

## Key concepts and terminology

| Term | Definition |
| --- | --- |
| Linked server | A SQL Server configuration allowing one database server to execute queries against another, creating lateral trust. |
| Distributed query | A query touching data on more than one server, typically through a linked server. |
| Ad-hoc distributed queries | A server setting allowing one-off distributed queries by any sufficiently privileged session — a standing expansion of query authority. |
| OPENQUERY | A function executing a query directly on a linked server; authority runs remotely under the linked server's credential. |
| `sys.servers` | A catalog view listing configured linked servers; reading it enumerates the trust web. |
| Parameter table | A table that changes system behavior by its contents; the case study's `fz_*` tables are the synthetic example. |
| Change control | Technical gating of modifications: approval, versioning, and audit before a change takes effect. |
| Data lineage | Documented flows of data between systems: source, transformation, destination, credential used. |
| Standing trust | Authorization that exists continuously between systems, regardless of whether any current task needs it. |
| Blast radius | The set of systems, data, and users affected when a control fails. |

## Why it matters

Convenience creates the web. Linked servers exist because joining data across systems is genuinely useful; parameter tables exist because operations teams need tunables. The governance problem is that both create *standing* trust — authority that exists whether or not any task needs it — and standing trust silently multiplies blast radius.

Stage ten (STAGE-10) shows the mechanics. The linked-server catalog (`sys.servers`), distributed-query capability, and `fz_*` parameter tables reveal a web of trust between warehouse systems: a query on one server silently executes with authority on another, so reach expands across the warehouse zone without a single new login (THREAT-010). The registry's root causes read like a checklist of accumulated convenience: linked servers with privileged static credentials; OPENQUERY and ad-hoc distributed queries left enabled; parameter tables modified without governance; no lineage documentation of cross-system flows.

The business impact follows directly: blast radius grows far beyond the initially compromised system, lineage becomes unknowable, and segregation between banking datasets erodes. When every warehouse can act with the authority of every other, your four-warehouse estate is logically one warehouse with four names — and the access model you carefully built is bypassed by the trust web underneath it. This is why the registry maps the stage to NIST SP 800-53 AC-4 (Information Flow Enforcement, REF-003): the missing control is not another password, it is governance of flows between trust domains.

## When these controls apply

Apply cross-database trust governance wherever one database can execute against another: linked servers, distributed queries, replication links, federated query layers, and shared configuration tables that alter behavior. The controls bind at configuration time (no linked server without an inventory record), at architecture time (new cross-system flows get a governed interface design, not a shortcut), at change time (parameter tables move only through change control), and continuously (monitoring watches the catalog and query classes). They bind with particular force in regulated estates — banking data in the case study — where segregation between datasets is a compliance requirement, not a preference.

## How to implement

### See the web before you cut it (What)

Start with an inventory, because a trust web you cannot draw is a trust web you cannot govern. For every linked server on every warehouse, record source, target, owner, business purpose, credential used, and whether that credential is elevated.

```
 BEFORE (standing trust web, STAGE-10 pattern)   AFTER (governed flows)

   wh-a ──linked──► wh-b                        ┌─────────┐  governed, scoped,
     ▲                │                         │ wh-a    │  logged interface ──► wh-b
     │                ▼                         │         │   (no OPENQUERY, no ad-hoc
   wh-d ◄──linked── wh-c                        │         │    distributed queries,
     │                ▲                         └─────────┘    no elevated static creds)
     └──── sys.servers, OPENQUERY,                   │ every flow
           fz_* parameter tables ──►  known, owned,  ▼ reversible
           reachable from any node              ┌─────────┐
                                                │ wh-c/d  │
   blast radius: the whole web                  └─────────┘
                                                blast radius: one governed hop
```

### Inventory and scope linked servers (CTRL-DATA-003)

Every linked server gets an approved record: owner, purpose, and credential scope. Where a link has no record and no owner, retire it — an orphaned link is standing trust nobody chose. Where a link is genuinely needed, scope its credential to the minimum: a dedicated low-privilege login for the specific databases and operations required, never a privileged static credential. The registry's verification is concrete: every linked server has an approved record with scoped credentials, proven by inventory reconciliation.

### Disable ad-hoc distributed queries; replace OPENQUERY (CTRL-DATA-003)

Ad-hoc distributed queries let any sufficiently privileged session improvise cross-server work. Disable the setting across the estate — the registry's verification is a configuration baseline scan. Then replace OPENQUERY patterns with governed interfaces: a scoped view, a stored procedure with audited parameters, or a scheduled extract. The design intent: authority flows through a named, owned, logged path rather than improvised at runtime. Migration is incremental — TELEM-011 classifies queries as `openquery` and `linked_insert` precisely so you can find the patterns, engage owning teams, and retire them on a schedule.

### Put parameter tables under change control (CTRL-DATA-004)

The `fz_*` tables change system behavior by their contents, so an unauthorized change is an unauthorized architecture change. Treat them like code: named owners, approval before change, versioned history, and audit trails recording who changed what and when. Reconcile contents against the approved baseline on a schedule — the same drift-checking pattern Chapter 4 applies to workflow definitions. Behavioral tables are especially dangerous because they are invisible in code review: nobody diffs a table's rows during a release.

### Document lineage (Why it changes the incident)

Maintain lineage for every cross-system flow: which data moves, from where, to where, transformed how, under which credential. Lineage makes blast radius *knowable* — during an incident it answers "which other systems could be affected?" in minutes instead of weeks, turning containment from guesswork into a short list.

### Monitor the trust web (DETECT-010, CTRL-DATA-005)

Enumeration is reconnaissance: reading `sys.servers` and linked-server catalogs, and bursts of OPENQUERY activity, are exactly what an attacker does while mapping the web. DETECT-010 watches the warehouse audit stream (TELEM-011, query classes `metadata` and `openquery`) and alerts when non-ETL logins perform them — the registry's hypothesis calls this "reconnaissance for cross-database propagation." It is the defensive counterpart of MITRE ATT&CK T1213 (Data from Information Repositories, REF-011): repository-to-repository harvesting is a technique, and its setup phase is visible. *Trade-off:* governed interfaces are slower to build than a linked server. The registry's answer is prioritization: disable the *capability* (ad-hoc distributed queries) immediately — a configuration flip — and migrate the *patterns* on a schedule; capability disablement alone collapses most of the improvise-at-runtime risk.

## Case-study connection

STAGE-10 is this chapter's stage. Its facts are the registry's: the `sys.servers` catalog, OPENQUERY patterns, and `fz_*` parameter tables reveal standing trust between warehouse systems (THREAT-010), expanding the reach gained in STAGE-09 across the warehouse zone (assets ASSET-008 and ASSET-010, boundary TB-05). Preventive controls: CTRL-DATA-003 (linked-server governance), CTRL-DATA-004 (parameter-table governance), CTRL-DATA-002 (least privilege), CTRL-ZT-001 (segmentation). Detective controls: CTRL-DATA-005 and CTRL-MON-001, realized as DETECT-010 over TELEM-011. AI threats THREATAI-002 (confused deputy) and THREATAI-007 (over-scoped tool authority) apply because agents inheriting the web apply its authority on requesters' behalf. Framework mappings: NIST SP 800-53 AC-4 (REF-003), OWASP A01:2021 Broken Access Control (REF-007), MITRE ATT&CK T1213 (REF-011). Workbook lab LAB-013 (cross-database trust review), tutorial TUTORIAL-008, telemetry scenario TSCEN-007, and investigation SOCINV-007 rehearse the stage.

## Common mistakes

- Treating linked servers as plumbing rather than policy — each is a standing authorization between trust domains needing an owner and a scoped credential (CTRL-DATA-003).
- Leaving ad-hoc distributed queries enabled "because some reports need it" — capability enablement makes every privileged session a potential cross-server actor.
- Governing code but not data: parameter tables change behavior, and without change control and drift checks they are an unaudited configuration channel (CTRL-DATA-004).
- Assuming the linked server's credential is someone else's problem — elevated static credentials on links undo Chapter 12's per-workload identity work.
- Skipping lineage because "we know the flows" — the case-study impact line is blunt: lineage became unknowable, and with it, blast radius.
- Watching only data queries — metadata queries are the reconnaissance signal; DETECT-010 watches both classes.

## Defensive checklist

- [ ] Every linked server has an approved inventory record: owner, purpose, target, credential scope (CTRL-DATA-003).
- [ ] Linked-server credentials are dedicated, least-privilege, and vault-managed — no elevated static credentials (CTRL-DATA-003, CTRL-SEC-001).
- [ ] Ad-hoc distributed queries are disabled on every warehouse, proven by configuration baseline scan (CTRL-DATA-003).
- [ ] OPENQUERY patterns are tracked and migrate to governed interfaces on a schedule.
- [ ] Parameter tables (`fz_*` pattern) have owners, approval-gated changes, versioned history, and audit trails (CTRL-DATA-004).
- [ ] Parameter-table contents are reconciled against an approved baseline on a schedule.
- [ ] Lineage exists for every cross-system data flow, including the credential each flow uses.
- [ ] DETECT-010 is deployed over TELEM-011 and alerts on metadata or OPENQUERY activity by non-ETL logins.
- [ ] Cross-warehouse zone crossings are default-deny at the network layer (CTRL-ZT-001, TB-05).
- [ ] The incident playbook uses lineage to enumerate affected systems before containment (CTRL-IR-002).

## Knowledge checks

1. What makes a linked server a governance problem rather than a convenience feature?
   **Answer:** It creates standing lateral trust — one server can execute queries against another under a configured credential, continuously and regardless of task need. Without inventory, scoped credentials, and flow rules, it multiplies blast radius and bypasses the per-database access model (THREAT-010, CTRL-DATA-003).

2. Why is reading `sys.servers` treated as a reconnaissance signal in DETECT-010?
   **Answer:** The catalog view enumerates the trust web — every configured linked server is a lateral path. An attacker mapping the web reads these catalogs before propagating, so metadata query-class activity by non-ETL logins is a high-signal early warning (TELEM-011, DETECT-010).

3. What control does the `fz_*` parameter-table family require, and why is it not covered by code review?
   **Answer:** Change control with owners, approval, versioning, and audit trails (CTRL-DATA-004). Code review examines code, not table contents; behavioral tables change system behavior through data, so they need data-level governance plus scheduled reconciliation against an approved baseline.

4. Your team needs cross-server reporting. What is the governed pattern?
   **Answer:** Keep ad-hoc distributed queries disabled; expose the needed data through a named, owned, logged interface — a scoped view, an audited stored procedure, or a scheduled extract — using a dedicated least-privilege credential recorded in the linked-server inventory (CTRL-DATA-003).

5. How does lineage documentation change incident response in the warehouse zone?
   **Answer:** It makes blast radius knowable: responders enumerate which downstream systems a compromised warehouse could affect, in minutes, and contain accordingly (CTRL-IR-002) — instead of discovering the trust web during the incident, which is the STAGE-10 failure.

## Chapter summary

- Linked servers, ad-hoc distributed queries, and behavioral parameter tables create standing trust that quietly fuses separately governed databases into one logical estate (STAGE-10, THREAT-010).
- Governance has four moves: inventory every link with scoped credentials (CTRL-DATA-003), disable ad-hoc distributed queries, put parameter tables under change control (CTRL-DATA-004), document lineage.
- Disable the capability first — a configuration flip — and migrate the patterns on a schedule; prioritization beats perfection.
- Metadata and OPENQUERY activity are visible reconnaissance; DETECT-010 over TELEM-011 turns the trust web's own catalog into an early-warning sensor.
- The registry maps the lesson to AC-4 (information flow enforcement): what must be governed is the flow between trust domains, not just the login at each end.

### References and further reading

- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls — NIST
- [REF-007] OWASP Top 10:2021 — OWASP Foundation
- [REF-011] MITRE ATT&CK Knowledge Base — MITRE
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
