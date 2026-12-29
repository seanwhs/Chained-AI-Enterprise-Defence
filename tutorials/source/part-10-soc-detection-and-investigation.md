# Part 10: SOC Detection and Investigation

## In plain language: Detection and the SOC

> **Picture it like this:** Security cameras and the guard who watches them.

- **What:** A security operations centre (SOC) watches logs and investigates alerts.
- **Why it matters:** Prevention can fail, so you need to notice.
- **When to care:** All the time, not only after an incident.
- **How to defend:** Collect logs, write rules for suspicious patterns, and follow the trail across systems.

```flow
1. Events are logged
2. A rule raises an alert
3. An analyst investigates
4. The team responds
```


> **What you'll learn** — How a security operations center (SOC) turns raw events into a defensible incident narrative. You will learn what the registry monitors (TELEM-001 through TELEM-014), why every event carries a `correlation_id`, how detection hypotheses become SQL-like analytics on the repo's synthetic lab dataset, and how to walk SOCINV-004 — the abnormal MCP investigation — end to end, then write it up as a Sigma-style rule and a known/assumed/unknown incident report.

## Prerequisites

- Parts 6 through 9, which produced the events you will now investigate — detection is much easier when you know what the systems *should* be doing.
- The registry glossary's definition of a *detection hypothesis*: "a testable statement of what telemetry would look like if a given attack or failure occurred."
- No SIEM (security information and event management) product experience required; the analytics here are ordinary SQL-shaped logic.

## Learning objectives

- Name the fourteen telemetry event types (TELEM-001..014), their sources, and the stages they watch.
- Explain why a shared `correlation_id` is the join key that turns separate logs into one incident.
- Write detection hypotheses in the registry's style and translate DETECT rules into SQL-like queries against `content/telemetry/soc-lab.ndjson` (457 synthetic events).
- Work SOCINV-004 from alert to findings using the lab's `corr-s4-0358` event chain.
- Structure a Sigma-style detection rule (the vendor-neutral YAML format the registry uses) and an incident report with known/assumed/unknown sections.

## Concept

**What** does the SOC actually watch? The registry defines fourteen event types, one per major source, each with a documented schema. Read the table as a map of the estate:

| ID | Event | Source | Stages |
|---|---|---|---|
| TELEM-001 | SAML authentication event | Identity provider | STAGE-01 |
| TELEM-002 | Administrative session event | Admin web interface / PAM | STAGE-01, 07 |
| TELEM-003 | Workflow change audit | Workflow platform | STAGE-02 |
| TELEM-004 | API gateway access log | API gateway | STAGE-03, 11 |
| TELEM-005 | Sandbox execution metadata | Sandbox orchestration | STAGE-04 |
| TELEM-006 | Sandbox network egress | Egress proxy | STAGE-04 |
| TELEM-007 | Cache access event | Redis/cache audit | STAGE-05, 06 |
| TELEM-008 | MCP tool invocation | MCP server | STAGE-08 |
| TELEM-009 | MCP credential issuance | Credential broker | STAGE-07, 08 |
| TELEM-010 | Database authentication event | MSSQL warehouse audit | STAGE-09 |
| TELEM-011 | Cross-database query metadata | Warehouse audit | STAGE-10 |
| TELEM-012 | Middleware access log | Middleware platform | STAGE-11, 12 |
| TELEM-013 | Customer data access | Data access layer | STAGE-12 |
| TELEM-014 | Alert and DLP event | SOC pipeline / DLP | STAGE-04, 06, 12 |

**Why** does each event matter? Because each one records a decision a control made — a signature that failed, a clone that was unapproved, an egress that was denied, an invocation that lacked identity. An event is *evidence of a decision*; a detection is a hypothesis about which decision patterns indicate trouble. And why the `correlation_id` on every record? CTRL-MON-001 says it outright: collect identity, workflow, API, sandbox, cache, MCP, database, middleware, and data-access events *with shared correlation IDs*, so one incident's events across five different systems can be joined into one timeline. Without the join key, you have fourteen disconnected logs; with it, you have one story.

**When** do hypotheses become detections? When they are written down as rules with logic, sources, and tested fixtures. CTRL-MON-002 — detection-as-code — treats rules like software: versioned, tested against synthetic scenarios, reviewed. The repo's SOC lab (`content/telemetry/soc-lab.ndjson`, with a `soc-lab.sqlite3` twin) exists precisely so detection CI can run rules against scenario fixtures and confirm they fire on anomalies and stay quiet on baselines.

**How** does an investigation run? The registry's eight guided investigations (SOCINV-001..008) each bundle a scenario (TSCEN), detections, objectives, and guided questions. The working loop: triage the alert (TELEM-014) → pull the `correlation_id` → assemble the timeline across event types → answer the guided questions with evidence → classify what you know, assume, and cannot yet know → recommend containment and fixes mapped to controls.

## Worked example

First, the machinery the whole part runs on — one pipeline, one join key:

```
   SOC PIPELINE (CTRL-MON-001/002)

   14 event sources          normalize +            detections as code
   TELEM-001..014     -->    stamp           -->    (DETECT-001..013,
   (IdP, admin, workflow,    correlation_id         Sigma-style, CI-tested
   gateway, sandbox,         (the JOIN KEY)         on soc-lab fixtures)
   egress, cache, MCP,         |                          |
   broker, warehouses,         |        matches?          v
   middleware, data,      alert record (TELEM-014) --> ANALYST
   SOC/DLP)                    severity, rule          | pull correlation_id
                                                       v
                                          TIMELINE across all sources
                                                       v
                              investigation (SOCINV-001..008):
                              guided questions -> findings ->
                              known / assumed / unknown report
                                                       v
                              containment + fixes mapped to CTRL IDs
```

The lab dataset contains scenario TSCEN-004, *abnormal MCP tool invocation*, under correlation `corr-s4-0358`. SOCINV-004 investigates it. Here is the full event chain, exactly as stored:

| ts (UTC) | Event | Key fields |
|---|---|---|
| 04:20 | TELEM-008 | `agent_identity: null`, tool `warehouse.query`, args `SELECT name FROM sys.servers`, `authorized: false`, session `mcp-sess-unbound` |
| 04:21 | TELEM-008 | `agent_identity: null`, tool `warehouse.exec`, args `OPENQUERY wh-b (redacted)`, `authorized: false` |
| 04:22 | TELEM-009 | credential `MCP_ADW_daily`, `audience: *`, scope `db_datareader+db_writer`, `ttl_seconds: 86400`, `issuer_auth: None` |
| 04:23 | TELEM-010 | login `mcp_adw_daily` success at `wh-a.sql.example` from `sbx-4471.sandbox.example` |
| 04:24 | TELEM-014 | rule `DETECT-008`, severity `critical`, "Unauthenticated MCP tool use and 24h credential issuance" |

And the alert logic that caught it — DETECT-008's hypothesis is that tool invocations *without agent identity*, or credentials issued with `authType=None` or a long TTL, indicate a broken MCP boundary. As SQL-like analytics over the two event streams:

```sql
-- DETECT-008, DETECT half: identity-less or unauthorized tool calls
SELECT tool, agent_identity, session_id
FROM   mcp_invocations          -- TELEM-008
WHERE  authorized = false OR agent_identity IS NULL;

-- DETECT-008, issuance half: broken broker or oversized lease
SELECT credential_name, audience, scope, ttl_seconds, issuer_auth
FROM   credential_issuance      -- TELEM-009
WHERE  issuer_auth = 'None' OR ttl_seconds > 3600;
```

Both halves hit. Now the investigation, following SOCINV-004's guided questions:

1. *Which invocations lack agent identity?* Both TELEM-008 records — 04:20 and 04:21 — with `agent_identity: null`. The session name `mcp-sess-unbound` is the corroborating fingerprint of a session not bound to any caller (CTRL-MCP-004 absent).
2. *What TTLs and audiences were issued, and to whom?* One TELEM-009 issuance: `ttl_seconds: 86400` (24 hours — twelve times DETECT-008's 3600-second threshold), `audience: *` (valid against every warehouse), writer scope included, issued by a broker whose `issuer_auth` is `None`. The "to whom" question has no answer — and that *is* the finding: the issuance is unattributable.
3. *Which config change started this behavior?* The issuance's `issuer_auth: None` points at the MCP server configuration — STAGE-08's `authType=None` — so the change to hunt is in the configuration store's change history (TELEM-002), and Part 6's linter would have blocked this config at admission (CTRL-MCP-001).

The findings write themselves into the report structure the registry uses for SOCINV-008 and every incident: **known** (with evidence: unauthenticated calls at 04:20–04:21, 24-hour wildcard-scope credential issued at 04:22, successful warehouse login at 04:23 from a sandbox host), **assumed** (the caller also used the credential beyond what telemetry shows; the config change enabling `authType=None` preceded the window), **unknown** (the caller's ultimate goal; whether any exfiltration followed — TELEM-011 for warehouse D shows no bulk_read class in this window). Containment maps to CTRL-IR-002 (pre-approved actions: disable the MCP server path, revoke the issuance, isolate the sandbox host), and the durable fix is the admission-policy change SOCINV-004 asks for — `authType=None` must fail deployment (CTRL-MCP-001).

Finally, the same detection as a Sigma-style rule — the vendor-neutral format the registry's glossary defines for log detection rules:

```yaml
title: Unauthenticated MCP invocation or long-TTL issuance
id: detect-008-mcp-boundary          # registry: DETECT-008
status: stable
logsource:
  product: caied-lab                 # soc-lab.ndjson fixtures
service: mcp
detection:
  sel_invocation:
    event_type: TELEM-008
    authorized: false
  sel_identity_null:
    event_type: TELEM-008
    agent_identity: null
  sel_issuance:
    event_type: TELEM-009
    issuer_auth: 'None'
  sel_issuance_ttl:
    event_type: TELEM-009
    ttl_seconds: '>3600'
  condition: 1 of sel_*              # any single pattern fires
tags:
  - attack.defense_evasion           # MITRE ATT&CK-style tagging
  - caied.stage-08
```

## Practice exercises

1. **Baseline vs anomaly.** Open `content/telemetry/soc-lab.ndjson` (457 events; open it read-only with any JSON-lines viewer, or use the `soc-lab.sqlite3` twin). Count TELEM-008 events with `authorized=false` and TELEM-009 events with `ttl_seconds > 3600`. Then state TSCEN-004's documented baseline ("authenticated agents invoke scoped tools; credentials short-lived with bound audience") and explain, line by line, why each matching event violates it.
2. **Correlation hunt.** Using the dataset, list every distinct `correlation_id` and the event types joined under it. Pick `corr-s6-0360` and write the one-paragraph narrative a SOC analyst would put in the *known* section of an incident report — every claim tied to a specific event ID.
3. **New rule.** Write a detection hypothesis for TELEM-007 (cache access events) in DETECT-006's style — bulk `keys`/`scan`/`mget` results above 50 items from hosts that are not application services — then express it as both a SQL-like query and a Sigma-style `detection:` block, with a condition line.

## Expected outcomes

You can name what each of the fourteen telemetry types watches and why its fields exist. You can explain correlation IDs as the join key that makes cross-system investigation possible, and turn a registry detection into runnable SQL-like analytics against the lab dataset. You can walk an alert to a completed SOCINV-004 investigation with guided questions answered from evidence, express the detection as a Sigma-style rule, and write an incident report whose known/assumed/unknown sections separate evidence from inference.

## Knowledge check

1. Why does DETECT-008 use `ttl_seconds > 3600` as its issuance threshold, and what design value does it encode?

   **Answer:** It encodes CTRL-MCP-003's broker design: dynamic credentials should live minutes, not hours. Anything over an hour means a standing secret has escaped the broker — exactly the 86,400-second lease in the lab data. The threshold turns a design principle ("short-lived, scoped, audience-bound") into a testable number.

2. An alert arrives with `correlation_id` `corr-s4-0358`. Why is that field the analyst's first query, before any keyword search?

   **Answer:** Because CTRL-MON-001's pipeline stamps every event in one flow with the same correlation ID, so pulling the ID retrieves the full cross-system timeline — MCP calls, issuance, database logins, and the alert itself — in schema order. Keyword searches find fragments; the correlation ID finds the story.

3. In a known/assumed/unknown report, why must every *known* item cite an event ID?

   **Answer:** Because the known section is your evidence chain: it must survive review, handoff, and (in real incidents) legal scrutiny. Citing `evt-...` identifiers ties each claim to an immutable record, distinguishes observation from inference, and is what makes the assumed/unknown sections honest rather than hedging.

4. CTRL-MON-002 says detections are "tested against synthetic scenarios." What two test outcomes must detection CI show for a rule to ship?

   **Answer:** It must fire on the scenario fixtures (the anomaly, e.g., TSCEN-004's events) and stay silent on the documented normal baseline (authenticated, scoped, short-TTL activity). A rule that fails either test is not a detection — it is noise or a blind spot.

## Summary

- The SOC pipeline watches fourteen event types (TELEM-001..014) spanning identity, workflow, API, sandbox, cache, MCP, warehouse, middleware, and customer data — each recording a control's decision.
- The shared `correlation_id` (CTRL-MON-001) is the join key that turns separate logs into one incident timeline; detection-as-code (CTRL-MON-002) keeps rules versioned and tested against synthetic fixtures.
- Detection hypotheses are testable statements about telemetry; DETECT-001..013 encode them as SQL-like logic over documented schemas in `content/telemetry/soc-lab.ndjson`.
- SOCINV-004's walkthrough shows the loop: alert (DETECT-008, critical) → correlation pull → timeline → guided questions → known/assumed/unknown report → containment (CTRL-IR-002) and admission-policy fix (CTRL-MCP-001).
- Sigma-style rules express the same logic in a vendor-neutral format, so one rule travels across SIEM products.

## What's next

Part 11 moves from detection to response: incident-response phases, the mass-revocation drill, and the zero-trust architecture that bounds every incident's blast radius.

## References

- [REF-018] Sigma — Generic Signature Format for SIEM Systems — SigmaHQ
- [REF-011] MITRE ATT&CK Knowledge Base — MITRE
- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
