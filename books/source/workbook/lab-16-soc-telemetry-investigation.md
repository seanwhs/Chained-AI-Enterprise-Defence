# Lab 16: SOC Telemetry Investigation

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


**Maps to:** STAGE-05 · STAGE-06 · STAGE-09 · STAGE-10 (Chapter 16) · **Registry IDs:** LAB-016, CTRL-MON-001, CTRL-DATA-005, CTRL-CACHE-001, CTRL-IAM-006 · **Difficulty:** Intermediate

> The dataset is the project's committed synthetic telemetry — every user, host, IP address, and credential in it is fabricated for education (`203.0.113.x` is a documentation-only range). Investigate it with ordinary text tools; never point any query, scan, or login at a real system.

## Scenario

It is Monday morning at Northbank's SOC, and the weekend's telemetry is waiting in the project's synthetic dataset: 457 events across fourteen schemas, a normal business baseline plus eight scripted investigation scenarios. Three alerts from the small hours are yours: a *bulk session-key read* from the cache, a *warehouse credential* that seems to have been everywhere at once, and a scatter of low-level events that individually look like noise but share one correlation ID. The registry calls these TSCEN-005 (suspicious session behavior), TSCEN-006 (unusual database access), and TSCEN-007 (cross-system reconnaissance and correlation) — investigations SOCINV-005, SOCINV-006, and SOCINV-007. Your job is to work them like a real analyst: filter, correlate on `correlation_id`, pivot across entities, and write findings that answer the guided questions — how big, from where, and what did the actor learn?

## Learning objectives

- Filter and inspect a JSONL telemetry file with standard command-line tools.
- Correlate events across schemas using `correlation_id` (CTRL-MON-001's design intent).
- Pivot between entities — source address, login name, user account — to assemble one narrative from three scenarios.
- Interpret DETECT-006, DETECT-007, DETECT-009, DETECT-010, and DETECT-013 results against a baseline.
- Produce analyst findings with quantified exposure and concrete control recommendations.

## Prerequisites

- Reading of Chapter 16 (SOC Monitoring and Detection Engineering); familiarity with the TELEM field schemas from the registry.
- Vocabulary: *correlation ID* — a trace identifier shared by all events in one activity thread; *pivot* — using one event's attribute as the filter for a new search; *baseline* — the normal pattern a detection is tuned against.
- Tools: `grep`, `jq` (or any JSON line reader), a text editor. The dataset and its generator are in the repository — no SIEM is required.

## Required synthetic files and fixtures

**Fixture — the committed dataset and generator (in this repository, no download needed):**

```text
content/telemetry/soc-lab.ndjson        # 457 synthetic events, one JSON object per line
services/telemetry-generator/generate.py  # deterministic generator (default seed 20261229)

# Schema reminder (from the registry's TELEM definitions):
#   TELEM-001 SAML auth (user, signature_valid, result, source_ip)
#   TELEM-002 admin session (user, action, target)
#   TELEM-007 cache access (client_ip, command, key_pattern, items, authenticated)
#   TELEM-010 db auth (login_name, server, client_host, result)
#   TELEM-011 db query meta (server, login_name, query_class, linked_server, tables)
#   TELEM-012 middleware (application_name, authenticated, operation, spec_fetch)
#   TELEM-013 customer data (application_name, principal, record_class, records_returned)
#   TELEM-014 alerts (rule, severity, summary)
```

Regenerate any time with: `python3 services/telemetry-generator/generate.py --out /tmp/soc-lab.ndjson` — same seed, same events.

## Instructions

1. **Orient.** Count events per type: `jq -r .event_type content/telemetry/soc-lab.ndjson | sort | uniq -c`. Confirm 457 total and note which schemas are rare (TELEM-011 has only 4 lines; rare schemas deserve a look).
2. **Work the alerts (TELEM-014).** Print all nine alert lines: `jq -c 'select(.event_type=="TELEM-014")' …`. Note each alert's rule, severity, and `correlation_id` — the correlation ID is your thread into the raw events.
3. **TSCEN-005 — bulk session-key read (SOCINV-005).** Pull the thread `corr-s5-0359`: `jq -c 'select(.correlation_id=="corr-s5-0359")' …`. You should find: at 04:35 an unauthenticated cache `keys sess:*` from `203.0.113.73` returning **746 items** (DETECT-006's critical alert at 05:06 quantifies it); at 04:50 a SAML event for `jtan.example` — signature valid, but assertion `asr-replayed-746-13` and `result: anomaly`, replaying a harvested session from the same external address; from 04:52 to 05:05, fourteen `config_read` events by `archive-sync.example` walking `cfg-mcp/MCP_ADW_daily#00`–`#13` (DETECT-007's high alert). Quantify the exposure (746 sessions) and connect the three steps into one narrative.
4. **TSCEN-006 — credential reuse (SOCINV-006).** Pull `corr-s6-0360`. You should find four successful `mcp_adw_daily` authentications: 05:00 to wh-a from `sbx-4471.sandbox.example`, 05:05 to wh-b from `app-01.corp.example`, 05:10 to wh-c from `bi-01.corp.example`, 05:15 to wh-d from `203.0.113.73` — four hosts, four warehouses, fifteen minutes (DETECT-009's critical alert at 05:21). Now run DETECT-009's logic manually: group all TELEM-010 by `login_name` and count distinct `client_host`. Note that `etl_rw` *also* spans three hosts and four warehouses — decide from the timestamps, hosts, and the alert stream which is baseline noise and which is the incident.
5. **TSCEN-007 — the recon chain (SOCINV-007).** Pull `corr-s7-0361` and sort by `ts`. Reconstruct the sequence: 05:15 unauthenticated `GET /api/openapi.json` (200); 05:30 `sys.servers` metadata enumeration on wh-a as `mcp_adw_daily`; 05:32–05:34 `OPENQUERY` probes to wh-b/c/d against `dbo.fz_params`; 05:40 unauthenticated middleware spec download (`GET /bsp/specification`); 05:45 unauthenticated cache `scan topo:*` returning 88 items; 05:50 DETECT-013 fires. Answer the guided question: in what order did reconnaissance proceed, and what does the actor now know?
6. **Pivot across scenarios.** Filter the whole file for the shared entity: `jq -c 'select(.client_ip=="203.0.113.73" or .source_ip=="203.0.113.73")' …` and separately for `login_name=="mcp_adw_daily"` and `user=="archive-sync.example"`. Map which scenarios share which entities, and state which single pivot attribute ties the most events together.
7. **Write findings.** For each scenario produce: summary (two sentences), timeline (event list with UTC timestamps), exposure quantification, root-cause control gap (map each to a CTRL ID), and immediate recommendation. Close with one combined finding: what the three scenarios, read together, say about the enterprise.

## Expected observations

The alerts thread cleanly: TSCEN-005 exposes **746 session keys** read unauthenticated from `203.0.113.73`, followed by a *replayed* harvested session (`jtan.example`, `asr-replayed-746-13`) and fourteen configuration reads of the MCP credential store — cache exposure converting into identity and credential compromise. TSCEN-006 shows `mcp_adw_daily` — a login that should exist only as short-lived broker grants — authenticating successfully to **all four warehouses from four different hosts**, including the external-range address; `etl_rw`'s multi-host pattern is the baseline false-positive that teaches you detections need baselines. TSCEN-007 assembles five events on one correlation ID into a reconnaissance chain spanning the API gateway, warehouse metadata, parameter tables, middleware specification, and cache topology — the actor ends the hour holding an architecture map. Every scenario points back to as-found gaps: CTRL-CACHE-001 (unauthenticated cache access), CTRL-DATA-001 (shared/broker-misused credential), CTRL-MON-001 (the correlation ID did its job — the pipeline worked; the *controls* were missing).

## Questions

1. The 04:50 SAML event has `signature_valid: true` but `result: anomaly`. What exactly is anomalous, and which DETECT rule family covers it?
2. Both `mcp_adw_daily` and `etl_rw` fail a naive DETECT-009 query. What distinguishes them, and how should the detection be tuned to fire on only one?
3. The recon chain's first and last events are unauthenticated reads of *documentation and topology*. Why do information-exposure failures (STAGE-03/05/11) belong in the same investigation as database failures (STAGE-09/10)?
4. Your findings recommend mass session revocation. Which responsive control executes it, and why is 746 the number that justifies it?

## Deliverables

- Per-scenario finding sheets (summary, timeline, exposure, control gap, recommendation) for SOCINV-005/006/007.
- The DETECT-009 manual grouping output showing both flagged logins and your baseline reasoning.
- The pivot map: entity → scenarios → event counts.
- One combined cross-scenario finding with three control recommendations mapped to CTRL IDs.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Tooling and filtering | Correct jq/grep use; per-type and per-correlation extracts | 4 |
| TSCEN-005 analysis | 746 items, replayed assertion, 14 config reads linked in one narrative | 4 |
| TSCEN-006 analysis | Four-host timeline reconstructed; etl_rw correctly classified as baseline | 4 |
| TSCEN-007 analysis | Five-step chain ordered by time; knowledge-gained stated | 4 |
| Entity pivoting | Pivot map with counts; shared entities identified | 2 |
| Findings quality | Quantified, control-mapped, recommendations concrete | 2 |
| **Total** | | **20** |

## Hints

1. Always sort each correlation thread by `ts` before reading — the *order* of the recon chain is most of its meaning.
2. A result of `success` on every warehouse authentication is itself the finding: the shared credential didn't just try everywhere, it *worked* everywhere.
3. When a detection flags two logins, don't average your response — classify each against its baseline, then respond differently.

## Solution

**Why each step matters.** This lab practices the SOC workflow the registry's monitoring controls assume: alerts give you threads (`correlation_id`), raw events give you facts, pivots connect threads into campaigns (CTRL-MON-001's "shared correlation IDs" exist precisely so this works), and findings exist to drive control changes — an investigation that ends without CTRL mappings is a story, not a fix.

**SOCINV-005 (model answer).** Timeline: 04:35 — TELEM-007, `keys sess:*`, client `203.0.113.73`, `authenticated: false`, **746 items** (the anomaly: bulk session reads from a non-application host; baseline is application hosts with small counts). 04:50 — TELEM-001, `jtan.example`, assertion `asr-replayed-746-13`, signature valid but result anomaly: a harvested session is *replayed* — signature validity is not legitimacy, which is why CTRL-IAM-006 watches assertion patterns, not just signatures. 04:52–05:05 — TELEM-002, `archive-sync.example` reads fourteen MCP credential objects (`cfg-mcp/MCP_ADW_daily#00`–`#13`): the session foothold converts into credential harvest (DETECT-007; THREAT-007's class). Exposure: 746 sessions presumed replayable; response: CTRL-IAM-004 mass revocation. Root causes: unauthenticated cache access (CTRL-CACHE-001 gap), bulk-readable sessions (CTRL-CACHE-002 gap), bulk config reads (CTRL-SEC-003 gap).

**SOCINV-006 (model answer).** Timeline: `mcp_adw_daily` succeeds at wh-a/sbx-4471 (05:00), wh-b/app-01 (05:05), wh-c/bi-01 (05:10), wh-d/203.0.113.73 (05:15). A login scoped to one daily workload authenticated to the entire warehouse zone from a sandbox host and an external range; the credential harvested in TSCEN-005's config reads is plausibly *this* credential — that is how the scenarios chain. Contrast: `etl_rw` spans three ETL/BI hosts across four warehouses in business hours with no alert — the as-found shared-service design (Lab 12's finding), not an incident. Tuning: DETECT-009 fires on both, so it needs a per-login baseline (allowlist `etl_rw`'s host set until the identity migration lands). Root causes: shared/misused credential (CTRL-DATA-001), no broker-enforced short TTL (CTRL-MCP-003); the detection itself worked (CTRL-DATA-005, fired 05:21).

**SOCINV-007 (model answer).** Ordered chain on `corr-s7-0361`: (1) 05:15 `/api/openapi.json` 200 unauthenticated — learns API surface (STAGE-03 gap). (2) 05:30 `sys.servers` on wh-a — learns the full server list (CTRL-DATA-003 gap). (3) 05:32–34 OPENQUERY probes to wh-b/c/d on `dbo.fz_params` — proves cross-server execution works and sees behavior-controlling tables (CTRL-DATA-004 gap). (4) 05:40 unauthenticated middleware spec download — learns partner flows and parameters (CTRL-MID-002 gap). (5) 05:45 `scan topo:*` on the cache, 88 items — learns topology keys (CTRL-CACHE-003 gap). (6) 05:50 DETECT-013 alerts. Knowledge gained: the architecture map — servers, links, parameter tables, partner contracts, topology keys. This is why information-exposure stages belong in the same investigation: the chain never touches a *record*, yet every later attack is cheaper because of it.

**Pivot map (model answer).** `203.0.113.73` ties together TSCEN-005's cache read and replay, TSCEN-006's wh-d login, and all of TSCEN-007's unauthenticated events — the single most productive pivot (external range across all three scenarios). `mcp_adw_daily` ties TSCEN-006 to TSCEN-007's warehouse events. `archive-sync.example` ties the forged-assertion scenario to the config reads. Combined finding: one actor, one hour (03:12–05:51 in the full dataset), moving from identity forgery through cache harvest to warehouse and middleware reconnaissance — the *chained failure* the book is named for.

**Question answers.** Q1: the signature is genuine but the assertion is a *replay* of a harvested session — the anomaly is a previously-used assertion/identity pair returning from the attacker's range; the DETECT-001/CTRL-IAM-006 family covers assertion-pattern anomalies. Q2: stability and purpose — `etl_rw` shows a fixed three-host pattern in business hours (design flaw to fix via CTRL-DATA-001), while `mcp_adw_daily`'s pattern is new, includes a sandbox and an external range, and precedes zone-wide access; tune with a per-login baseline allowlist that shrinks as the identity migration completes. Q3: because they are the same kill chain at different layers — exposure of documentation and topology is what makes the database steps precise; a detection program that only watches record access misses the cheaper half of reconnaissance. Q4: CTRL-IAM-004 — central session revocation; 746 is the count of *presumed-compromised live sessions*, and the stage's own verification (mass revocation of synthetic sessions within SLA) is the drill that makes the response executable in minutes, not hours.

## Common pitfalls

- Treating each alert separately and missing that the scenarios share entities — the pivot step is the difference between three anecdotes and one incident.
- Flagging `etl_rw` as the incident because it spans more warehouses; check hosts, hours, and the alert stream before naming the intruder.
- Reading `signature_valid: true` as "legitimate" — replayed sessions authenticate perfectly well; that is why they were worth stealing.
- Writing findings without CTRL mappings; the deliverable is the control change, not the narrative.

## Further challenges

1. Investigate the remaining threads (`corr-s1-0355` forged assertions, `corr-s4-0358` unauthenticated MCP use) and merge them into the pivot map — how many distinct footholds does one external range hold?
2. Write the missing detection the pipeline lacks: replayed-but-valid assertions (`signature_valid: true` with `result: anomaly`) as a Sigma-style rule (preview of Lab 17).
3. Compute the alert-to-event latency for each scenario (event time minus alert time) and propose SLA targets per severity.
