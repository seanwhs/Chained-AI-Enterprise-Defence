# Lab 17: Detection Hypothesis Development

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


**Maps to:** STAGE-01 · STAGE-04 · STAGE-08 (Chapter 16) · **Registry IDs:** LAB-017, CTRL-MON-002, CTRL-MCP-005, CTRL-SBX-002, CTRL-MCP-001 · **Difficulty:** Advanced

> Everything in this lab operates on the project's committed synthetic dataset (`content/telemetry/soc-lab.ndjson`) and its generator — fabricated events only. Rules are written and tested against files; they are never pointed at any real log source, and no exploitation is performed to "validate" them.

## Scenario

The SOC's detections used to arrive as one-line requests from incident debriefs: "alert when someone does that MCP thing again." Detection engineering is the discipline of doing better — a *detection hypothesis* is a testable statement of what telemetry would look like if a given attack or failure occurred, and a *detection-as-code* lifecycle (CTRL-MON-002) treats rules like software: versioned, tested against synthetic scenarios, reviewed, and released. Your assignment: author a hypothesis for DETECT-008-style MCP abuse — unauthenticated tool invocation or abnormally long-lived credential issuance on the agent-to-tool boundary (TB-06, STAGE-08) — express it as a Sigma-style rule (the vendor-neutral YAML detection format [REF-018]) operating *only* on the synthetic lab events, define the negatives that keep it quiet on legitimate traffic, and run it through the project's test cycle.

## Learning objectives

- Write a detection hypothesis with explicit population, condition, and baseline (DETECT-008 as the worked example).
- Express the hypothesis as a Sigma-style YAML rule over TELEM-008/TELEM-009 fields from the synthetic dataset.
- Define negative test cases from baseline traffic so the rule passes on normal and fails on anomalies (CTRL-MON-002's verification).
- Describe the detection-as-code cycle: repo, CI on synthetic fixtures, review, release, tuning.
- Transfer the method to two adjacent hypotheses (STAGE-01 replayed assertions, STAGE-04 sandbox egress retry).

## Prerequisites

- Reading of Chapter 16; Lab 16's filtering skills (you will re-derive the anomalies by hand before writing the rule).
- Vocabulary: *Sigma rule* — YAML describing log detection logic that translates into SIEM queries [REF-018]; *selection* — a matched-condition block; *false positive* — an alert on legitimate behavior; *negative test* — a fixture the rule must *not* match.
- Tools: text editor, `jq`, Python 3. The dataset is committed at `content/telemetry/soc-lab.ndjson`.

## Required synthetic files and fixtures

**Fixture 1 — the synthetic anomalies your rule must catch** (verified extracts from `content/telemetry/soc-lab.ndjson`, correlation `corr-s4-0358`):

```json
{"event_type":"TELEM-008","ts":"2026-12-14T04:20:00+00:00","correlation_id":"corr-s4-0358","agent_identity":null,"tool":"warehouse.query","arguments_summary":"SELECT name FROM sys.servers","authorized":false,"session_id":"mcp-sess-unbound"}
{"event_type":"TELEM-008","ts":"2026-12-14T04:21:00+00:00","correlation_id":"corr-s4-0358","agent_identity":null,"tool":"warehouse.exec","arguments_summary":"OPENQUERY wh-b (redacted)","authorized":false,"session_id":"mcp-sess-unbound"}
{"event_type":"TELEM-009","ts":"2026-12-14T04:22:00+00:00","correlation_id":"corr-s4-0358","credential_name":"MCP_ADW_daily","audience":"*","scope":"db_datareader+db_writer","ttl_seconds":86400,"issuer_auth":"None"}
```

**Fixture 2 — synthetic baseline events your rule must NOT catch** (typical legitimate traffic from the same dataset):

```json
{"event_type":"TELEM-008","ts":"2026-12-14T08:30:00+00:00","correlation_id":"corr-agent-0107","agent_identity":"agent-reporting.example","tool":"warehouse.query","arguments_summary":"SELECT region FROM sales_marts (redacted)","authorized":true,"session_id":"mcp-sess-0107"}
{"event_type":"TELEM-009","ts":"2026-12-14T08:29:30+00:00","correlation_id":"corr-agent-0107","credential_name":"broker_grant_8f2","audience":"wh-a.sql.example","scope":"db_datareader:sales_marts","ttl_seconds":600,"issuer_auth":"OAuth2"}
```

## Instructions

1. **Derive before you write.** Confirm the anomalies: `jq -c 'select(.event_type=="TELEM-008")' content/telemetry/soc-lab.ndjson` and the same for TELEM-009. The dataset holds exactly two TELEM-008 events and one TELEM-009 event — all from `corr-s4-0358`. List every field value separating them from Fixture 2's baseline.
2. **Write the hypothesis.** One sentence in the form *if* <population+condition> *, then* <failure is occurring>.
3. **Map to registry logic.** Compare your hypothesis with DETECT-008's registered logic (`authorized = false OR agent_identity IS NULL` unioned with `issuer_auth = 'None' OR ttl_seconds > 3600`). Note anything your version adds, drops, or should borrow — the registry is the floor, not the ceiling.
4. **Author the Sigma-style rule.** Write it in a `detections/` scratch folder (do not modify project tooling), operating only on the two synthetic schemas:

```yaml
title: MCP boundary abuse - unauthenticated invocation or long/unbound issuance
id: det-mcp-008-lab
status: experimental
description: >
  Lab rule for the synthetic SOC dataset. Fires on MCP tool invocations
  lacking agent identity or authorization, and on credential issuance with
  no issuer auth, wildcard audience, or TTL above one hour (DETECT-008 class).
logsource:
  product: northbank-synthetic
  service: telem-008-009
detection:
  selection_invocation:
    event_type: TELEM-008
    filter_legitimate:
      authorized: 'true'
      agent_identity: '|not_null'
  selection_issuance:
    event_type: TELEM-009
    filter_legitimate:
      issuer_auth: '|not_none'
      ttl_seconds: '|le(3600)'
      audience: '|not_wildcard'
  condition: selection_invocation or selection_issuance
falsepositives:
  - Break-glass maintenance sessions (should carry an on-call identity, not none)
  - Broker canary tests from the CI subnet (exclude by correlation prefix)
tags: [STAGE-08, DETECT-008, TB-06]
```

   Express each clause against concrete field values so the rule translates mechanically to `jq`-style tests.
5. **Write the negatives.** From Fixture 2 and your step-1 field list, enumerate at least four negative cases the rule must not fire on: authorized invocation with a named agent; issuance with real audience, `OAuth2`, TTL 600; a *failed* invocation from an authenticated agent (authorization failure by a named principal is a policy event, not this detection — justify or reject that choice); issuance with TTL 3,600 exactly (boundary value — decide which side of it fires).
6. **Implement the test harness.** A ~15-line Python script: load the dataset, apply the rule's conditions, assert the rule fires exactly on the three `corr-s4-0358` events and on nothing else, and assert your synthetic negative fixtures produce zero matches. Run it.
7. **Describe the lifecycle (CTRL-MON-002).** Write the cycle for this rule as it would live in a detection repo: commit with hypothesis and fixtures → CI tests on the committed synthetic dataset (pass on scenario events, clean on negatives) → peer review of thresholds and false-positive notes → release with version and changelog → scheduled re-test whenever the generator or schemas change. Map each stage to CTRL-MON-002's wording and its verification ("detection CI passes on scenario fixtures and fails on negatives").
8. **Transfer the method.** Sketch (hypothesis sentence only) two adjacent rules from the same dataset: STAGE-01 replayed-but-valid assertions (`signature_valid: true` with `result: anomaly`, DETECT-001's family), and STAGE-04 sandbox egress retries (repeated `allowed: false` to one destination within ten minutes, DETECT-005's family).

## Expected observations

The rule fires on exactly three events — the two `agent_identity: null` invocations and the `issuer_auth: None` / `audience: "*"` / `ttl_seconds: 86400` issuance of `corr-s4-0358` — and stays silent on all 454 other lines including every legitimate invocation and the 600-second broker grant. The boundary-value discussion should land on: TTL 3,600 does *not* fire (`> 3600` is the registry's condition), and the DETECT-008 critical alert at 04:24 in the dataset confirms the scenario's classification. The `authorized: false`-with-named-identity negative forces a real design decision: it indicates a permission misconfiguration worth its own lower-severity rule, not this one — separation keeps each rule's response path clean.

## Questions

1. Why must the hypothesis be written before the rule, rather than the rule growing organically from the query editor?
2. Your rule reads `agent_identity` from the event. What does a *null* identity actually mean on an MCP server that enforces authentication — and why can that field be null at all in the synthetic data?
3. The rule fires on issuance events even when no invocation anomaly exists in the same correlation. Why is issuance-without-invocation still worth a critical alert?
4. Which part of your test harness breaks if the telemetry generator's seed changes, and what does that tell you about fixture management under CTRL-MON-002?

## Deliverables

- Hypothesis sentence with population, condition, and baseline.
- Sigma-style rule file with selections, filters, and false-positive notes.
- Negative-case table (at least four cases with expected non-fire and reasoning).
- Test harness script and its passing output.
- Lifecycle description mapping each stage to CTRL-MON-002.
- Two transferred hypothesis sentences for STAGE-01 and STAGE-04.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Hypothesis quality | Testable population/condition/baseline; registry alignment | 3 |
| Rule correctness | Fires on exactly the three fixture anomalies in the dataset | 5 |
| Negative definition | Four-plus negatives with boundary-value reasoning | 4 |
| Test harness | Runs clean; asserts fire-set and non-fire set | 3 |
| Lifecycle mapping | Every CTRL-MON-002 stage covered incl. verification wording | 3 |
| Transferred hypotheses | Two adjacent rules with correct populations | 2 |
| **Total** | | **20** |

## Hints

1. Build the field-value table from step 1 first; every clause of your Sigma rule should trace to a row of that table, or it is decoration.
2. The hardest part of detection engineering is the *quiet* set: for each clause ask "what legitimate traffic looks almost like this?" and encode the difference.
3. Boundary values (TTL exactly 3,600) are where rules drift from their hypotheses — pick a side, document it in `falsepositives`, and test it.

## Solution

**Why each step matters.** The hypothesis-first order is not ceremony: a rule written in the query editor encodes whatever the analyst happened to sample, while a hypothesis forces you to state the *population* (all TELEM-008/009 events), the *condition*, and the *baseline* (Fixture 2) — which is what makes negatives derivable rather than invented. CTRL-MON-002 then exists because unmanaged rules rot: schemas change, thresholds get hand-tuned in production, and nobody can say what a rule still detects.

**Model rule walkthrough.** Invocation selection: `event_type == TELEM-008 AND (authorized == false OR agent_identity == null)` — matches both fixture invocations. Issuance selection: `event_type == TELEM-009 AND (issuer_auth == "None" OR ttl_seconds > 3600 OR audience == "*")` — matches the 04:22 issuance. Condition `or` between selections. Against the full dataset: three matches, all `corr-s4-0358`, zero elsewhere — the harness asserts exactly this. The dataset's own DETECT-014-style alert at 04:24 ("Unauthenticated MCP tool use and 24h credential issuance", critical) is the ground truth that the scenario designer considered all three events one critical incident.

**Negatives (model answer).** (1) Authorized invocation by `agent-reporting.example` — legitimate agent traffic; fires nothing because both filters pass. (2) Broker grant with audience `wh-a.sql.example`, `issuer_auth: OAuth2`, TTL 600 — the CTRL-MCP-003 design working as intended; this event must stay silent or the rule trains analysts to ignore it. (3) `authorized: false` with a *named* agent identity — excluded by design: it signals a scope misconfiguration for a different, lower-severity rule, keeping this rule's response (boundary failure, page) proportionate. (4) TTL exactly 3,600 — the registry condition is strictly `> 3600`; the rule honors it and the choice is documented, because a silent boundary change to `>=` in a refactor would double the rule's sensitivity without anyone deciding to. Documented false positives: break-glass maintenance (should carry on-call identity) and CI canaries (excluded by correlation prefix) — writing these down is part of the review, not an afterthought.

**Harness (model answer).** Load all 457 lines; evaluate both selections; `assert matches == {evt-…04:20, evt-…04:21, evt-…04:22}` and `assert negative_fixtures ∩ matches == ∅`. Under a changed generator seed the *event IDs* change but scenario content does not — which is why the harness should key its assertions on `correlation_id` and field values, not event UUIDs; that is the fixture-management lesson: test on semantic fixtures, not brittle identifiers.

**Lifecycle (model answer).** (1) Commit: rule, hypothesis, and fixtures (the three anomalies plus negatives) live together in the detection repo. (2) CI: tests run on every change — pass on scenario events, fail on negatives; the committed `soc-lab.ndjson` and its deterministic generator (seed 20261229) are the fixtures. (3) Review: thresholds, exclusions, and false-positive notes peer-reviewed like any code change. (4) Release: versioned with changelog; the SIEM deploys the compiled form. (5) Maintenance: schema or generator changes re-run CI automatically — a rule that stops matching its own fixtures fails the build instead of silently dying in production. Each stage maps onto CTRL-MON-002 ("versioned, tested against synthetic scenarios, and reviewed like software") and its verification ("detection CI passes on scenario fixtures and fails on negatives").

**Question answers.** Q1: because the rule's *scope* — which events it may judge — must exist before any clause; hypothesis-first rules get negatives and false-positive notes for free, query-first rules get them retrofitted after the first noisy week. Q2: a null identity on a properly enforcing server is impossible — it means either the server runs without enforcement (the as-found STAGE-08 failure) or the telemetry pipeline failed to enrich the event; both are worth detecting, which is why the registry's logic treats `agent_identity IS NULL` as a signal rather than discarding it. Q3: because issuance is the *capability grant* — the long-TTL wildcard-audience credential can be used later, from anywhere, even if the unauthenticated invocations were blocked; DETECT-008 unions the two precisely so boundary failure cannot hide behind a blocked first step. Q4: nothing breaks if assertions are field-based — and that is the point: fixtures must be semantic (scenario, correlation, fields), not syntactic (event UUIDs), or every regeneration invalidates the suite; CTRL-MON-002's "tested against synthetic scenarios" presumes fixtures stable in meaning.

## Common pitfalls

- Writing clauses no fixture exercises — every selection needs at least one positive and one negative event in the suite, or coverage is untested.
- Matching `authorized: false` regardless of identity, collapsing a permission-review event into a boundary-breach page.
- Keying tests to event IDs or timestamps that regenerate; the suite should survive a seed change.
- Skipping the false-positive field — undocumented exclusions are how rules get muted, which is SIM-008's lesson applied to detection.

## Further challenges

1. Implement the two transferred hypotheses as full rules with fixtures, and add all three to one CI suite that fails if any rule matches a negative.
2. Add a threshold rule for DETECT-007 (fourteen config reads in one correlation exceeded the registered threshold of ten) and justify your grouping window.
3. Draft the review checklist a detection peer review should use under CTRL-MON-002: hypothesis present, negatives derived, boundary values tested, false positives documented, SLA noted.
