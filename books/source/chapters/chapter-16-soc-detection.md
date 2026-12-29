# Chapter 16: SOC Monitoring and Detection Engineering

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


> **In this chapter** — Every one of the twelve stages in our case study left fingerprints that a security operations center (SOC) could have caught in minutes instead of weeks. This chapter shows you what to collect (the TELEM-001..014 event catalog), how to stitch scattered events into one story with `correlation_id`, how to turn a suspicion into a tested, versioned detection — and how to escape the noisy-rule trap that quietly blinds real SOC teams.

## Learning objectives

- List the fourteen synthetic telemetry event types in the registry and explain why each one matters.
- Describe how `correlation_id` turns isolated events into a single incident narrative.
- Write a detection hypothesis using the What/Why/When/How framework.
- Read the registry's SQL-like detection logic (DETECT-001..013) as teaching examples.
- Recognize Sigma-style rule structure and author a conceptual rule against synthetic lab events only.
- Run detections as versioned, CI-tested code (CTRL-MON-002) with fixtures from the synthetic scenarios.
- Diagnose alert fatigue and tune a noisy rule with baselines.

## Key concepts and terminology

- **SOC (Security Operations Center)** — the people and tooling that watch telemetry, triage alerts, and investigate anomalies.
- **SIEM (Security Information and Event Management)** — the platform that stores, normalizes, and queries event streams and runs detection rules.
- **Telemetry** — structured event records emitted by systems: one authentication, one tool call, one database login. The registry defines a synthetic catalog of fourteen event types, TELEM-001 through TELEM-014.
- **`correlation_id`** — a trace identifier shared by every event belonging to one logical activity, such as one sign-in flow or one agent session. It is the thread you pull to turn dots into a picture.
- **Detection hypothesis** — per the registry glossary, "a testable statement of what telemetry would look like if a given attack or failure occurred."
- **Sigma rule** — per the registry glossary, "a vendor-neutral YAML/JSON format for describing log detection rules that translate into SIEM queries."
- **Baseline** — the measured normal pattern of an event stream: who logs in at what hours, how many items a legitimate cache read returns, which agents call which tools.
- **False positive / alert fatigue** — a rule that fires on benign activity; enough of them and analysts stop reading alerts, which is exactly what an attacker wants.
- **Detection-as-code** — managing detection rules like software: versioned in a repository, tested in CI (continuous integration) against synthetic positive and negative fixtures, reviewed before release.

## Why it matters

Read the root causes of STAGE-01 in the registry and you will find this line: *"Monitoring treats IdP events as noise instead of high-signal security data."* That single sentence is why a forged session went unnoticed at the very root of the trust chain — and everything downstream inherited that blindness.

The pattern repeats. SIM-008 ("Control misconfiguration — DLP disabled") models bulk exports going unnoticed *because the detection layer itself was silently switched off during a migration*. The lesson is blunt: an enterprise that produces logs but does not engineer detections is not monitored, it is merely noisy. The good news in this book's case study is that every stage was observable. The registry's eight synthetic telemetry scenarios (TSCEN-001..008) describe exactly what the SOC *should* have seen: anomalous SAML assertions, a cloned workflow, sandbox egress, unauthenticated MCP tool calls, bulk session-key reads, one warehouse credential answering from multiple hosts, linked-server enumeration, and customer records leaving without a verified principal.

## When these controls apply

Two registry controls define this chapter:

- **CTRL-MON-001 — Correlated SOC telemetry pipeline** (detective). Collect identity, workflow, API, sandbox, cache, MCP, database, middleware, and data-access events *with shared correlation IDs*. The registry maps it to STAGE-01, STAGE-02, STAGE-04, STAGE-06, STAGE-08, STAGE-09, STAGE-10, and STAGE-12 — the stages that generate rich telemetry. Its verification test: "End-to-end correlation test links events across five sources."
- **CTRL-MON-002 — Detection-as-code lifecycle** (detective). Detections are versioned, tested against synthetic scenarios, and reviewed like software. Its verification: "Detection CI passes on scenario fixtures and fails on negatives."

When do they apply? From day one, in every environment described in this book — MCP servers, RAG pipelines, sandboxes, and warehouses all emit or *should* emit these events. Monitoring is not a phase-four project; a control you deploy in week one without telemetry is a control you cannot prove works.

## How to implement

### 16.1 What to monitor: the TELEM-001..014 catalog

**What** should you collect? **Why** each event? **When** is it high-signal? **How** do the pieces fit? Start with the catalog. All events below are the synthetic lab streams defined in the registry; each carries `event_id`, `correlation_id`, and `ts` (timestamp).

| Event | Synthetic source | Why it matters |
|---|---|---|
| TELEM-001 SAML authentication event | Identity provider (lab) | The root of trust: `signature_valid`, `audience`, `recipient`, `result`. Feeds DETECT-001/002. |
| TELEM-002 Administrative session event | Admin consoles | Who logs in, reads config, exports. Feeds DETECT-002/007. |
| TELEM-003 Workflow change audit | Orchestration platform | `clone`/`rename` of production workflows with `approved` flag. Feeds DETECT-003. |
| TELEM-004 API gateway access log | API gateway | Documentation/spec endpoint access and status codes. Feeds DETECT-004. |
| TELEM-005 Sandbox execution metadata | Sandbox runtime | The `nested_execution` flag — process containment evidence. |
| TELEM-006 Sandbox network egress | Egress proxy | Allowlist decisions and retry counts (`allowed`, `bytes_out`). |
| TELEM-007 Cache access event | Cache tier | Bulk `keys`/`scan`/`mget` commands and item counts. Feeds DETECT-006. |
| TELEM-008 MCP tool invocation | MCP server | `authorized`, `agent_identity` — who is really calling tools. Feeds DETECT-008. |
| TELEM-009 MCP credential issuance | Credential broker | `issuer_auth`, `ttl_seconds`, `audience`, `scope`. Long TTL = standing risk. Feeds DETECT-008. |
| TELEM-010 Database authentication event | Warehouses | Same `login_name` answering from many hosts. Feeds DETECT-009. |
| TELEM-011 Cross-database query metadata | Warehouses | `openquery`/`metadata` query classes and linked targets. Feeds DETECT-010. |
| TELEM-012 Middleware access log | Middleware | `spec_fetch`, `application_name` (an untrusted label), `authenticated`. Feeds DETECT-011. |
| TELEM-013 Customer data access | Data services | `principal` missing, `record_class`, `records_returned`, `purpose`. Feeds DETECT-012. |
| TELEM-014 Alert and DLP event | Detection/DLP layer | The meta-layer: if this stream goes quiet, your pipeline may be broken (the SIM-008 lesson). |

Notice the design: every stream that could participate in a multi-step incident carries the same `correlation_id` field. That is not an accident; it is the entire correlation strategy.

### 16.2 Correlation: one ID, one story

An event without correlation context is a dot. The `correlation_id` is the line between dots.

```
 Synthetic telemetry pipeline (CTRL-MON-001)

  IdP          Gateway      Sandbox      Cache       MCP        Warehouses
  TELEM-001    TELEM-004    TELEM-005/6  TELEM-007   TELEM-008/9  TELEM-010/11
     │             │            │            │            │            │
     └─────────────┴─────┬──────┴────────────┴────────────┴────────────┘
                         ▼
              [ normalize + enrich ]
              shared field schema,
              synthetic hosts only
                         │
                         ▼
              [ correlation layer ]
          join on correlation_id:
   sign-in ─ admin session ─ config read
        ─ credential issuance ─ tool call
                         │
                         ▼
              [ detection engine ]
          DETECT-001..013 + Sigma rules
                         │
                         ▼
        [ analyst triage at soc.lab.example ]
      SOCINV-001..008 investigation playbooks
```

**Practical example.** TSCEN-005 describes bulk reads of session keys from the cache *followed by* anomalous use of a dormant identity's session. Neither event alone is conclusive. Joined on `correlation_id`, they are an incident: a cache-level bulk read (TELEM-007, `command='keys'`, large `items`) followed by a TELEM-001/TELEM-002 sequence where a dormant user wakes up from an unusual `source_ip`. That is exactly the investigation SOCINV-005 ("Suspicious session behavior") exists to guide.

### 16.3 From suspicion to hypothesis: the Four Questions

A detection hypothesis is a sentence you can test against data:

- **What** do we think could happen? (e.g., "The MCP server accepts callers without authentication and issues long-lived credentials.")
- **Why** would telemetry prove it? (TELEM-008 records `authorized` and `agent_identity`; TELEM-009 records `issuer_auth` and `ttl_seconds`.)
- **When** would it appear? (Immediately on invocation/issuance; sustained if the misconfiguration persists.)
- **How** do we test it? (A query or rule over the synthetic streams, with a threshold and a time window.)

### 16.4 Reading the registry's SQL-like analytics

The registry stores each detection as a SQL-like logic string over the synthetic lab streams. They are teaching examples, not production queries. Take **DETECT-001**:

```sql
SELECT user, assertion_id, source_ip
FROM   saml_events              -- TELEM-001, synthetic lab stream
WHERE  signature_valid = false OR result = 'anomaly'
GROUP  BY user, source_ip
HAVING count(*) >= 2 WITHIN 15m
```

Read it as anatomy: `FROM` names the synthetic stream; `WHERE` is the anomaly condition; `GROUP BY` clusters by *who* and *from where*; `HAVING ... WITHIN` adds a threshold inside a time window. Every detection in the registry uses this same grammar. **DETECT-006** shows why grouping matters — bulk reads are only suspicious when the client is *not* an application host:

```sql
SELECT client_ip, command, items
FROM   cache_events              -- TELEM-007, synthetic lab stream
WHERE  command IN ('keys','scan','mget') AND items > 50
       AND client_ip NOT IN app_service_hosts
```

That `NOT IN app_service_hosts` clause is baseline tuning, expressed inside the rule. Hold that thought for the pitfall lab.

### 16.5 Sigma-style rules for synthetic lab events

Sigma-style YAML is the vendor-neutral way to express the same idea. This conceptual rule operates **only** on the registry's synthetic MCP streams (hosts under `*.lab.example`) and mirrors DETECT-008:

```yaml
title: Unauthenticated MCP invocation or long-TTL issuance (lab teaching rule)
id: lab-detect-008
status: experimental
description: >
  Educational example for the Chained AI & Enterprise Defense SOC lab.
  Fires only on synthetic TELEM-008/TELEM-009 streams from the lab
  environment. Mirrors registry detection DETECT-008.
logsource:
  product: soc-lab-mcp-emulator
  service: mcp-telemetry
detection:
  sel_unauthorized:
    telem_stream: 'TELEM-008'
    authorized: false
  sel_no_identity:
    telem_stream: 'TELEM-008'
    agent_identity: null
  sel_auth_none:
    telem_stream: 'TELEM-009'
    issuer_auth: 'None'
  sel_long_ttl:
    telem_stream: 'TELEM-009'
    ttl_seconds|gt: 3600
  condition: 1 of sel_*
fields:
  - correlation_id
  - session_id
  - credential_name
  - tool
level: high
tags:
  - lab.defense
  - soc-lab-only
```

The structure is always: `logsource` (which synthetic stream), `detection` selections (field tests), a `condition` combining them, and `fields` the analyst should see in the alert.

### 16.6 Worked hypothesis: DETECT-008, end to end

**Hypothesis.** "If the MCP server accepts unauthenticated callers or its dynamic credential flow issues long-lived credentials, then TELEM-008 events will show `authorized = false` or a null `agent_identity`, and TELEM-009 events will show `issuer_auth = 'None'` or `ttl_seconds > 3600`."

**Why this hypothesis?** In the case study, STAGE-08's root causes include "MCP server deployed with authentication disabled" and "dynamic credential issuance without scoping, expiry, or audience binding." TELEM-008/TELEM-009 were designed to make precisely that failure visible. TSCEN-004 is the synthetic rehearsal: an unauthenticated client reaches the MCP server, invokes warehouse tools, and triggers credential issuance with long TTL.

**The detection** (registry logic):

```sql
SELECT tool, agent_identity
FROM   mcp_invocations          -- TELEM-008
WHERE  authorized = false OR agent_identity IS NULL
UNION
SELECT credential_name, ttl_seconds
FROM   credential_issuance      -- TELEM-009
WHERE  issuer_auth = 'None' OR ttl_seconds > 3600
```

**How an analyst works the alert.** Take the `correlation_id` from the firing event and pull everything sharing it: the invocation (TELEM-008), the issuance it triggered (TELEM-009), and any downstream database logins (TELEM-010) with the same correlation thread. This is the SOCINV-004 playbook ("Abnormal MCP tool invocation"). Then verify the *control* story: CTRL-MCP-001 (server authentication requirement), CTRL-MCP-002 (tool-scope authorization), and CTRL-MCP-003 (dynamic credential broker with minutes-level expiry) should each make a branch of this rule go quiet. When you deploy them, the rule itself becomes your regression test — detection CI (CTRL-MON-002) should show the rule firing on the TSCEN-004 fixture and staying silent on benign-agent fixtures.

### Pitfall Trap Lab 16.1: The Noisy Rule Trap

**The trap.** A new analyst ships DETECT-006 with `items > 5` instead of `items > 50`, and forgets the `app_service_hosts` allowlist entirely. Every legitimate application warm-up fires the rule. Day one: 4,000 alerts. Day three: analysts route the rule to a junk folder. Week five: a real bulk session-key read — the TSCEN-005 rehearsal — fires into that same folder and is missed.

**Why it happens.** Alert fatigue is an engineering failure, not a human one. The rule had no baseline, no allowlist, and no owner watching its false-positive rate.

**The fix — tune with baselines.**

1. **Measure before you threshold.** Replay two weeks of benign synthetic traffic through the rule. Set thresholds above the measured normal range (for cache reads, real application reads cluster well under 50 items; exploratory bulk reads do not).
2. **Encode the baseline in the rule.** The `NOT IN app_service_hosts` clause in DETECT-006 *is* a baseline. Keep allowlists in version control, reviewed like code.
3. **Track signal, not volume.** For each rule, record alerts raised versus confirmed incidents. A rule with hundreds of firings and zero confirmations gets tuned or retired — a decision made by data, not by whoever is most annoyed.
4. **Test negatives in CI.** CTRL-MON-002 requires detection CI to "fail on negatives": if a benign fixture fires the rule, the release fails. This turns Pitfall Trap 16.1 into an impossible-to-ship mistake.
5. **Watch the meta-stream.** TELEM-014 is the alert stream itself. If it goes silent after a migration, your detections are off, not your threats — the exact scenario SIM-008 models.

## Case-study connection

This chapter is the defensive lens over the whole chain. CTRL-MON-001 and CTRL-MON-002 are the enabling controls; TELEM-001..014 are the raw material; DETECT-001..013 are the analytics; TSCEN-001..008 are the rehearsal scripts. The stages with the densest telemetry coverage are STAGE-01 (identity anomalies, DETECT-001/002, TSCEN-001), STAGE-04 (sandbox execution and egress, DETECT-005, TSCEN-003), STAGE-06 (bulk cache reads, DETECT-006, TSCEN-005), STAGE-08 (MCP invocations and issuance, DETECT-008, TSCEN-004), STAGE-09 (credential reuse across hosts, DETECT-009, TSCEN-006), STAGE-10 (linked-server activity, DETECT-010, TSCEN-007), and STAGE-12 (customer data volume without a principal, DETECT-012, TSCEN-008). In tabletop wave TTXW-1, the SOC's anomalous-SAML alert is the starting inject — the entire exercise begins with a detection working correctly.

## Common mistakes

- **Collecting logs without correlation IDs.** Five event sources with no shared key cannot be joined; you get five silos, not one narrative. CTRL-MON-001's verification is a five-source correlation test for a reason.
- **Writing rules before hypotheses.** If you cannot state what failure the rule detects, you are thresholding noise.
- **Treating identity events as noise.** The explicit root cause of STAGE-01. IdP streams are the highest-signal data you own.
- **Thresholds set once, never revisited.** Environments drift; yesterday's tuned rule is next quarter's firehose.
- **Testing only positive fixtures.** A rule that fires on the bad fixture but also on all benign traffic fails the negatives gate in CTRL-MON-002.
- **No monitoring of the monitoring.** SIM-008 shows bulk exfiltration going unnoticed because DLP analytics were silently disabled. Control health checks are themselves controls.

## Defensive checklist

- [ ] All fourteen TELEM-001..014 synthetic stream types have a real production source feeding the SIEM.
- [ ] Every source populates `correlation_id`, and a five-source end-to-end correlation test passes (CTRL-MON-001).
- [ ] Each DETECT-001..013 concept has a deployed equivalent rule with a named owner.
- [ ] Every rule in the detection repository has a written hypothesis and a link to its registry detection ID.
- [ ] Detection CI runs positive fixtures (from TSCEN scenarios) and negative (benign) fixtures per CTRL-MON-002.
- [ ] Allowlists and baselines are versioned and reviewed quarterly.
- [ ] Alert-volume and confirmation-rate metrics exist per rule, reviewed monthly.
- [ ] IdP authentication events are routed to the SOC as high-signal data with anomaly baselines (not archived as noise).
- [ ] TELEM-014 (alert/DLP) stream health is itself monitored for silence and gaps.
- [ ] Retention and access rules for telemetry are documented, and the SOC operates on synthetic or authorized data only.
- [ ] TTXW-1-style drills start from a real detection firing, not from a verbal scenario.

## Knowledge checks

1. What single field design lets one SOC investigation join events from the IdP, gateway, sandbox, cache, and MCP server?
   **Answer:** A shared `correlation_id` on every event stream (TELEM-001..014 all carry it), enabling join-by-activity instead of join-by-host.
2. In DETECT-001's logic, what do the `GROUP BY user, source_ip HAVING count(*) >= 2 WITHIN 15m` clauses add over a simple `WHERE signature_valid = false` filter?
   **Answer:** Clustering and a time window: two anomalies from the same user and source within 15 minutes indicate a pattern, not a stray typo — reducing false positives from one-off validation warnings.
3. Which two telemetry streams must you join to detect the STAGE-08 MCP failure, and what fields carry the signal?
   **Answer:** TELEM-008 (`authorized = false` or null `agent_identity`) and TELEM-009 (`issuer_auth = 'None'` or `ttl_seconds > 3600`), joined by `correlation_id` — exactly the DETECT-008 logic.
4. Your cache rule fires 3,000 times a day on legitimate application warm-ups. Name the first two tuning steps.
   **Answer:** Measure a baseline of benign traffic and set the item threshold above it; encode the allowlist (`app_service_hosts`) in the rule, then verify against negative fixtures in detection CI.
5. SIM-008 models bulk exports going unnoticed. What failed, and what would have caught it?
   **Answer:** The detection layer itself — DLP and volume analytics were silently disabled during a migration. Control health monitoring (including watching the TELEM-014 alert stream for silence) is the compensating control.

## Chapter summary

- The registry defines a complete synthetic observability layer: TELEM-001..014 event streams, TSCEN-001..008 rehearsal scenarios, and DETECT-001..013 analytics — a full teaching pipeline for detection engineering.
- `correlation_id` is the backbone: detections and investigations are built on joining events across sources, not staring at single logs.
- Author detections as hypotheses first (What/Why/When/How), then express them as SQL-like analytics or Sigma-style rules operating only on synthetic lab events.
- CTRL-MON-002 makes rules software: versioned, reviewed, CI-tested against positive and negative fixtures.
- DETECT-008 shows the full arc — hypothesis, fields, rule, triage via correlation, and controls (CTRL-MCP-001/002/003) that make the alert retire.
- Alert fatigue is an engineering defect: baselines, allowlists, and signal-rate metrics are the cure (Pitfall Trap 16.1).

### References and further reading

- [REF-018] Sigma — Generic Signature Format for SIEM Systems — SigmaHQ
- [REF-011] MITRE ATT&CK Knowledge Base — MITRE
- [REF-012] MITRE ATLAS: Adversarial Threat Landscape for AI Systems — MITRE
- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
