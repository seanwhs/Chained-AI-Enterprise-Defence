# Lab 18: Incident Response

## In plain language: Incident response and zero trust

> **Picture it like this:** A fire drill, plus doors that check your badge every time.

- **What:** Incident response is the plan for a breach. Zero trust means verifying each request.
- **Why it matters:** Improvising under pressure loses time and evidence.
- **When to care:** Prepare before an incident; verify continuously.
- **How to defend:** Name owners, contain, preserve evidence, recover, and check access per request.

```flow
1. Detect
2. Contain
3. Recover
4. Learn and improve
```


**Maps to:** STAGE-01 · STAGE-06 · STAGE-12 (Chapter 17) · **Registry IDs:** LAB-018, CTRL-IR-001, CTRL-IR-002, CTRL-IR-003, CTRL-IR-004, CTRL-IAM-004 · **Difficulty:** Advanced

> This is a tabletop exercise on the project's committed synthetic dataset — fabricated events only. Every action (revocation, containment, rotation) is performed on paper. Never execute containment actions, credential rotation, or revocation APIs against any real system during this lab.

## Scenario

You are the incident commander on duty at Northbank when two critical alerts land minutes apart: DETECT-006 — a bulk session-key read from the cache (746 sessions, unauthenticated) — and DETECT-012 — thousands of customer and `pcode` records returned with no verified principal under the declared application name MMAB2B. The two share a source address in the synthetic telemetry, which turns them from separate tickets into one incident with an identity half and a data half. The clock is real, the evidence is synthetic: your decisions will be judged on *order* — evidence preserved before containment destroys it, containment before recovery, validation before close-out. You will execute the response flow on paper using the registry's controls, then write the incident report in the known/assumed/unknown structure that keeps speculation out of the record.

## Learning objectives

- Run the incident flow in the correct order: detection triage → evidence preservation (CTRL-IR-003) → containment (CTRL-IR-002) → mass session revocation (CTRL-IAM-004) → recovery validation (CTRL-IR-004).
- Preserve evidence with chain-of-custody discipline before remediation overwrites it.
- Scope containment across two failure layers (cache/session and customer-data path) without breaking legitimate business.
- Draft a mass-revocation decision and its SLA-bound execution (CTRL-IAM-004's drill standard).
- Write an incident report that separates known facts, working assumptions, and unknowns (SOCINV-008's reporting objective).

## Prerequisites

- Reading of Chapter 17 (Incident Response and Containment); Lab 16's dataset skills (you will re-open the same events as evidence).
- Vocabulary: *chain of custody* — the documented handling record proving evidence was not altered; *containment* — actions that stop ongoing damage without destroying evidence; *revocation SLA* — the committed time to invalidate sessions everywhere; *WORM storage* — write-once storage used for forensic copies.
- Tools: text editor and the dataset at `content/telemetry/soc-lab.ndjson`. A printed or digital incident timeline worksheet helps.

## Required synthetic files and fixtures

**Fixture 1 — the two triggering alerts and surrounding evidence** (verified extracts from `content/telemetry/soc-lab.ndjson`):

```json
{"event_type":"TELEM-007","ts":"2026-12-14T04:35:00+00:00","correlation_id":"corr-s5-0359","client_ip":"203.0.113.73","command":"keys","key_pattern":"sess:*","items":746,"authenticated":false}
{"event_type":"TELEM-014","ts":"2026-12-14T05:06:00+00:00","correlation_id":"corr-s5-0359","rule":"DETECT-006","severity":"critical","summary":"Bulk session-key read from cache (746 items, unauthenticated)"}
{"event_type":"TELEM-013","ts":"2026-12-14T05:40:00+00:00","correlation_id":"corr-s8-0362","application_name":"MMAB2B","principal":null,"record_class":"customer","records_returned":812,"purpose":"unspecified"}
{"event_type":"TELEM-014","ts":"2026-12-14T05:51:00+00:00","correlation_id":"corr-s8-0362","rule":"DETECT-012","severity":"critical","summary":"Customer/pcode records returned with no verified principal (declared app: MMAB2B)"}
```

**Fixture 2 — incident declaration (fill in as you work):**

```text
Northbank synthetic incident worksheet (TABLETOP ONLY)
Incident ID: INC-2026-1214-01
Detected at: 05:06 UTC (first alert)     Declared at: ____
Layers affected: [ ] identity/session  [ ] warehouse  [ ] customer-data  [ ] other
Evidence items seized: ____
Containment actions authorized: ____
Revocation decision: ____ sessions, SLA: ____
Recovery validation checks: ____
```

## Instructions

1. **Triage and declare (DETECT-006 + DETECT-012).** Read both alerts and their correlation threads (`corr-s5-0359`, `corr-s8-0362`). Confirm the linking fact — the shared external-range source `203.0.113.73` — by pivoting on it as in Lab 16. Declare the incident, record the declaration time (05:51, the second alert), and write one sentence of scope: identity/session layer plus customer-data layer.
2. **Preserve evidence FIRST (CTRL-IR-003).** Before any containment action, seize: both correlation threads copied and hashed to WORM storage; the six TELEM-013 rows; the TELEM-007 cache audit rows; the TELEM-001/002 events showing the replayed assertion (`asr-replayed-746-13`) and the fourteen MCP config reads; the customer-data audit chain snapshot (per CTRL-SP-004). Record chain of custody: item, hash, collector, time, storage location. State *why* first: containment disables accounts and rotates credentials, which ends the attacker's writes — and ends your ability to observe them.
3. **Authorize containment (CTRL-IR-002).** From the playbook's pre-approved catalog, select and sequence actions per layer. Identity/session: freeze the `archive-sync.example` account; block `203.0.113.73` at the edge. Customer-data: disable the middleware route the unverified reads traversed; require verified partner credentials on the customer-data path (deny `principal IS NULL` reads). Cache: deny unauthenticated connections to the session cache. For each action record: authorization basis (pre-approved catalog entry), expected side effect on business, and rollback note.
4. **Decide mass revocation (CTRL-IAM-004).** Write the decision memo: revoke **all 746 exposed sessions** (and the replayed `jtan.example` session), not just the one observed in use — exposure, not observation, is the revocation threshold. The control's standard: one service revokes any session everywhere within minutes; verification is a drill revoking 100% of synthetic sessions within the SLA. Set the SLA (minutes, per the control) and note what forces users to re-authenticate (an acceptable, explained disruption).
5. **Plan recovery validation (CTRL-IR-004).** Build the checklist before closing: rotations complete (all fourteen harvested `MCP_ADW_daily#*` values); customer-data path re-enabled *only* with verified-credential enforcement (Lab 15's spoofing negative test); cache requires authenticated connections; monitoring green (DETECT-006/012 quiet on synthetic replay, no new anomalies); sign-off by service owner and security. Check each clause of the control's own wording — rotations, signed-version restores, monitoring green — and why it matters here.
6. **Write the incident report (known/assumed/unknown).** *Known* (from evidence only): 746 session keys read unauthenticated at 04:35 from `203.0.113.73`; a replayed valid-signature assertion for `jtan.example` at 04:50; fourteen MCP config reads by `archive-sync.example` 04:52–05:05; six customer/pcode reads 05:40–05:48 totaling 3,200 records with `principal: null` under a spoofed MMAB2B label; both critical alerts. *Assumed* (working beliefs, flagged as such): the actor replayed at least one harvested session; the config reads yielded the warehouse credential that appears in the same hour; the declared MMAB2B reads were the same actor spoofing the label. *Unknown* (open questions): whether sessions beyond the replayed one were actually used; whether any exfiltration channel other than the six recorded reads existed; whether the harvested credential was used outside the four recorded warehouse logins. Mark every assumed item with what evidence would confirm it.
7. **Debrief against the runbook (CTRL-IR-001).** Identify which parts of the identity-incident runbook your tabletop just exercised (revoke, rotate, scope, communicate) and one improvement each: evidence step placed before containment in the runbook (CTRL-IR-003's verification asks exactly this), revocation API wired into the runbook, and the comms template for notification assessment (Lab 15's deliverable feeds it).

## Expected observations

The order is the lesson. Evidence seized first preserves the six TELEM-013 rows and the full cache audit — containment first would have ended the attacker's writes and *your* visibility simultaneously. Containment is layer-specific: freezing `archive-sync.example` affects one synthetic account; the route disable affects the spoofed path, not the real partner (whose credential still works — verify this in the plan). Revocation covers 746+ sessions at a minutes-scale SLA, matching CTRL-IAM-004's drill standard. Recovery gates closure on *tests*, not assertions. The report keeps the 3,200-record figure in *known* while "same actor" stays in *assumed* — defensible reporting depends on that separation.

## Questions

1. The two alerts are 45 minutes apart (05:06 and 05:51). Why declare one incident rather than two, and what evidence supports the merge?
2. Which containment action, if executed before evidence preservation, would have destroyed the most evidentiary value — and exactly what would have been lost?
3. Why revoke all 746 sessions rather than only the one observed replayed? What principle sets the threshold?
4. Your unknowns list includes "exfiltration beyond the six reads." What telemetry gap produced this unknown, and which registry control, fully deployed, would have closed it?

## Deliverables

- Completed incident worksheet (Fixture 2) with declaration time and scope sentence.
- Evidence seizure list with chain-of-custody table (item, hash placeholder, collector, time, location).
- Containment action table per layer: action, authorization basis, business side effect, rollback.
- Revocation decision memo (count, SLA, control reference).
- Recovery validation checklist mapped to CTRL-IR-004's clauses.
- Incident report in known/assumed/unknown structure, with confirmation-evidence noted per assumption.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Flow ordering | Evidence → containment → revocation → recovery, argued explicitly | 5 |
| Evidence preservation | Complete seizure list with chain-of-custody discipline | 4 |
| Containment design | Layer-specific, pre-authorized, side effects and rollback noted | 4 |
| Revocation decision | 746+ with exposure-based threshold and SLA per CTRL-IAM-004 | 3 |
| Recovery validation | Test-based checklist covering all CTRL-IR-004 clauses | 2 |
| Report structure | Known strictly evidence-based; assumptions flagged with confirmers | 2 |
| **Total** | | **20** |

## Hints

1. Ask of every action in sequence: "what can I still observe after this?" — when the answer drops to zero, you have gone one step too far without seizing evidence.
2. The containment catalog is *pre-approved* for a reason: in a real event you will not have time to negotiate authorizations; note which of your actions came from the catalog versus needed escalation.
3. For the report, quote event IDs and timestamps in the known section; the moment you find yourself writing "likely" there, move the sentence to assumed.

## Solution

**Why each step matters.** Incident response fails symmetrically: acting so fast that evidence is destroyed and the report cannot support notification decisions, or documenting so carefully that the attacker finishes the job. The IR controls encode the balance — CTRL-IR-003 exists because remediation *does* destroy evidence, CTRL-IAM-004 because 746 exposed sessions are live credentials until revoked, CTRL-IR-004 because "we fixed it" without tests is how incidents reopen.

**Triage and declaration (model answer).** Declared at 05:51 (second critical alert). Merge justification: both threads share source `203.0.113.73`, and the cache read (04:35) precedes and enables the data reads (05:40+) — harvested sessions purchased access; one actor, one chain, one incident. Scope: identity/session layer (STAGE-01/06) plus customer-data layer (STAGE-12).

**Evidence preservation (model answer).** Seizure order: (1) the `corr-s5-0359` thread (cache read, replayed assertion, 14 config reads), hashed to WORM; (2) the `corr-s8-0362` thread (six TELEM-013 rows, 3,200 records, all `principal: null`); (3) TELEM-007 cache audit rows; (4) the CTRL-SP-004 audit chain snapshot, so the six reads cannot be disputed or edited later; (5) the alerts themselves. Custody: sequential item numbers, SHA-256 placeholders, collector, UTC times, location. Why first: the route-disable ends the spoofed reads' audit stream and account freezes end the config writes — fine *after* seizure, lossy before.

**Containment (model answer).** From CTRL-IR-002's catalog: (a) freeze `archive-sync.example` (compromised-identity entry; one account's duties pause; unfreeze post-rotation). (b) Block `203.0.113.73` at the edge (no legitimate side effect — documentation-only range). (c) Disable the unverified-identity middleware route; enforce verified credentials (any integration still relying on header trust fails — that is the *finding*, not collateral; no rollback). (d) Deny unauthenticated cache connections (legacy unauth clients break — inventory them; control stays). All four are pre-approved catalog actions — the point of CTRL-IR-002 is that the game-day approves them once so the incident executes them in minutes.

**Revocation (model answer).** Memo: revoke all 746 exposed sessions plus the replayed `jtan.example` session, effective immediately, minutes-scale SLA (CTRL-IAM-004; drill standard 100% within SLA). Threshold principle: *exposure counts, not observed use* — a stolen session is a live credential whether or not you watched it work. Cost: 746 forced re-authentications — acceptable, communicated, and the drill makes it routine.

**Recovery validation (model answer).** Checklist mapped to CTRL-IR-004: rotations complete — the fourteen harvested `MCP_ADW_daily#*` values rotated (vault migration scheduled per Lab 12); workflows restored from signed versions — the route returns only in its reviewed, credential-enforcing configuration; monitoring green — DETECT-006/012 replayed on the window produce the two known alerts and nothing new; negative tests pass — spoofed `ApplicationName: MMAB2B` denied, unauthenticated cache connection denied from each zone; sign-off — service owner plus security. Each clause is a *test with an expected result*, not a status meeting.

**Report (model answer).** Known items exactly as listed in step 6, each backed by an event ID. Assumptions, each with its confirmer: "replay succeeded" — downstream session-authorization logs for `jtan.example`; "config reads yielded the warehouse credential" — issuance/rotation metadata showing which value the config objects held; "same actor for MMAB2B reads" — network telemetry tying `corr-s8-0362` to the same source (TELEM-013 itself lacks `client_ip` — a real schema lesson). Unknowns: wider session use, other exfiltration channels, warehouse logins beyond the four recorded. The report is defensible because its claims are ranked by evidence strength — SOCINV-008's objective.

**Question answers.** Q1: the shared source address and the enabling relationship (harvest → replay → credential harvest → spoofed data access) make the alerts two observations of one chain; two incidents would double-hand the evidence and split the timeline. Q2: disabling the middleware route first would have silenced the TELEM-013 stream and frozen the spoofed-read audit mid-incident — that record is the notification assessment's foundation. Q3: exposure-based threshold — the asymmetry between unnecessary revocations (minutes of re-login) and a missed live stolen session (days of intrusion) sets the threshold at exposure, the principle CTRL-IAM-004's 100%-drill verification encodes. Q4: TELEM-013 records reads through the data service, not arbitrary exfiltration paths — the gap is unmonitored egress on data paths, closed by CTRL-SP-003's DLP on export paths plus CTRL-MON-001's unified pipeline; fully deployed, "unknown exfiltration channel" becomes an answerable query.

## Common pitfalls

- Containing first "because urgency" and losing the audit chain — the entire report then rests on memory and partial logs.
- Revoking only the observed session; the other 745 are live and unobserved, which is the attacker's preferred state.
- Letting assumptions migrate into the known section under deadline pressure — notification assessments built on assumptions fail review.
- Closing the incident on "actions done" instead of CTRL-IR-004's validation tests; reopened incidents are closed incidents with worse optics.

## Further challenges

1. Draft the stakeholder communication for the 3,200-record exposure, separating what the known section supports from what it does not.
2. Tabletop the same incident *without* CTRL-SP-004's audit chain deployed — rewrite the evidence section and note which claims degrade from known to assumed.
3. Extend the timeline backwards using Lab 16's other threads (`corr-s1-0355`, `corr-s4-0358`): does the incident scope grow, and which containment actions gain or lose priority?
