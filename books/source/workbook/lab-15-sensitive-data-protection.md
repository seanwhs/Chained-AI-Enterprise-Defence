# Lab 15: Sensitive Data Protection

## In plain language: Middleware and sensitive data

> **Picture it like this:** The mail room that sees every letter passing through.

- **What:** Middleware sits between applications and passes messages along.
- **Why it matters:** It may log or expose personal data in transit.
- **When to care:** Whenever customer data crosses services.
- **How to defend:** Check authorisation at the data, mask logs and collect only what you need.

```flow
1. App sends a request
2. Middleware forwards it
3. Data service authorises it
4. Only needed fields return
```


**Maps to:** STAGE-12 · **Registry IDs:** LAB-015, CTRL-SP-001, CTRL-SP-002, CTRL-SP-003, CTRL-SP-004, CTRL-SP-005 · **Difficulty:** Advanced

> Every customer record, partner name, token, and threshold in this lab is synthetic. The header-spoofing test is a design exercise on paper and against the project's synthetic telemetry only — never send spoofed headers to any real service.

## Scenario

Northbank's customer master data store (`COMP-017`) serves one B2B partner, the MMAB2B order application (`COMP-018`), through the middleware platform you hardened in Lab 14. The data service authorizes reads by a declared `ApplicationName` header — the same spoofable string the case study spends all of STAGE-12 dismantling (THREAT-012). In the synthetic telemetry, an unknown client declares `ApplicationName: MMAB2B` and walks out with thousands of customer and `pcode` (protected-code) records in six unauthenticated reads, because nothing checks that the label matches a verified principal. Meanwhile, the audit trail the service writes can be edited by the service itself, so even the forensic picture is soft. Your job: design context-based authorization and audit integrity for this service, prove the design with a header-spoofing negative test, set the DLP volume thresholds that make bulk access visible (DETECT-012), and quantify the synthetic exposure.

## Learning objectives

- Design object-level, context-based authorization from four inputs: identity, tenant, purpose, record sensitivity (CTRL-SP-002).
- Bind partner applications to cryptographic identities and demote identity-bearing headers to untrusted labels (CTRL-SP-001).
- Specify append-only audit storage with hash-chain verification and a tamper test (CTRL-SP-004).
- Set classification- and volume-based DLP thresholds that fire DETECT-012 without drowning analysts (CTRL-SP-003).
- Quantify a synthetic exposure from TELEM-013 events and name the field-level protection (CTRL-SP-005) that would have blunted it.

## Prerequisites

- Reading of Chapter 15 (Sensitive Data Protection); completion of Lab 14's service-identity design is assumed.
- Vocabulary: *object-level authorization* — a check on every access to every record, not just at the API gate; *purpose-of-use assertion* — a signed statement of why this access happens; *hash chain* — audit records linked so each record's hash covers the previous one, making silent edits detectable; *tokenization* — replacing sensitive values with surrogates whose mapping lives elsewhere [REF-008, API1/API2 classes].
- The synthetic dataset `content/telemetry/soc-lab.ndjson` (TELEM-013 customer-data events, TELEM-012 middleware events).

## Required synthetic files and fixtures

**Fixture 1 — `customer-data-service-as-found.example.yaml`** (service review; fully synthetic):

```yaml
# Northbank customer data service — AS-FOUND (SYNTHETIC)
service: customer-master-api
authorization:
  method: header_declaration        # trusts "ApplicationName: MMAB2B"
  object_level_checks: none         # any declared partner reads any record class
  purpose_of_use: optional_field    # logged if provided, never enforced
audit:
  storage: same_database_table      # the service can UPDATE its own audit rows
  integrity: none
data_classes:
  customer: {volume_baseline: "~400 records/partner/hour", sensitive_fields: [name, contact, national_id]}
  pcode:    {volume_baseline: "~150 records/partner/hour", sensitive_fields: [protected_code]}
dlp: {enabled: false, note: "disabled during last quarter's migration; never re-enabled"}
```

**Fixture 2 — synthetic exposure events** (from `content/telemetry/soc-lab.ndjson`, correlation `corr-s8-0362`, all `principal: null`, `purpose: "unspecified"`):

```json
{"event_type":"TELEM-013","ts":"2026-12-14T05:40:00+00:00","application_name":"MMAB2B","principal":null,"record_class":"customer","records_returned":812}
{"event_type":"TELEM-013","ts":"2026-12-14T05:42:00+00:00","application_name":"MMAB2B","principal":null,"record_class":"pcode","records_returned":640}
{"event_type":"TELEM-013","ts":"2026-12-14T05:44:00+00:00","application_name":"MMAB2B","principal":null,"record_class":"customer","records_returned":590}
{"event_type":"TELEM-013","ts":"2026-12-14T05:46:00+00:00","application_name":"MMAB2B","principal":null,"record_class":"pcode","records_returned":725}
{"event_type":"TELEM-013","ts":"2026-12-14T05:48:00+00:00","application_name":"MMAB2B","principal":null,"record_class":"customer","records_returned":433}
{"event_type":"TELEM-014","ts":"2026-12-14T05:51:00+00:00","rule":"DETECT-012","severity":"critical","summary":"Customer/pcode records returned with no verified principal (declared app: MMAB2B)"}
```

## Instructions

1. **Quantify the exposure.** From Fixture 2, total the records by class (customer: 812+590+433; pcode: 640+725) and per hour. Compare against Fixture 1's baselines and state the multiple over baseline. Note that every read has `principal: null` — no verified identity existed at any point.
2. **Design context-based authorization (CTRL-SP-002).** Define the four-input policy decision taken *per record access*: verified identity (from Lab 14's credential), tenant scope, purpose-of-use assertion (signed, required, logged), and record sensitivity class. Write the deny rules: `principal IS NULL` → deny; purpose unspecified for `customer`/`pcode` classes → deny; cross-tenant identifiers in a request → deny. The control's verification is object-level negative tests (ID swapping all denied) — write two example tests.
3. **Bind application identity (CTRL-SP-001).** Carry over the mTLS/client-credential design: the header becomes a label that must match the verified identity. Write the exact negative test from the stage's verification block — *spoofed `ApplicationName` without a partner credential fails authorization* — and predict what changes in Fixture 2's events after the fix (they never happen).
4. **Design audit integrity (CTRL-SP-004).** Move audit to append-only (WORM-style) storage; hash-chain the records (each record includes the previous record's hash); run a periodic verification job; alert on verification failure. Applications cannot rewrite their own audit. Write the tamper test: modify one synthetic audit row and describe how the chain verification flags it.
5. **Set DLP thresholds (CTRL-SP-003).** Re-enable DLP on export paths with tenant-aware policies. Define alert and page tiers from the baselines, show that DETECT-012's own rule — `principal IS NULL`, record class in (`customer`,`pcode`), >1,000 records per hour per declared application — fires on Fixture 2, and state what the re-enabled DLP adds to it.
6. **Add field-level protection (CTRL-SP-005).** Tokenize `national_id` and `protected_code` at write time with key custody separated from data custody; format-preserving where downstream systems need shapes. State the verification: sampled warehouse extracts contain no untokenized sensitive fields.
7. **Connect to the AI threat model.** One paragraph: with object-level authorization in place, a confused-deputy agent (THREATAI-002) that is tricked into requesting customer records still hits a per-record deny — authorization is the backstop when the *requester* is fooled.

## Expected observations

Exposure quantification: 1,835 customer records and 1,365 `pcode` records — 3,200 total in six minutes, roughly 8× the customer baseline and 12× the `pcode` baseline for the hour, all under `principal: null`. The spoofed-header test fails closed after redesign: an unverifiable label yields deny, so the TELEM-013 pattern in Fixture 2 becomes impossible (the events simply never exist). The hash-chain tamper test flags the edited row at the next verification pass, because the modified record's hash no longer matches the chain — detection is arithmetic, not trust. DETECT-012 fires on the fixture; the re-enabled DLP adds the earlier, cheaper alert at 2× baseline, cutting reaction time from six minutes to the first threshold crossing.

## Questions

1. Why is API-gate authorization (checking the partner once at the door) insufficient for customer data, independent of the header problem?
2. The audit table lives in the same database the service writes to. What specific failure does that enable during an incident, and which property of the redesign removes it?
3. Your DLP threshold fires at 2× baseline. What would happen with a threshold of 1.1× instead, and what does that trade-off teach about CTRL-SP-003 being both preventive and detective?
4. After tokenization, the attacker in the synthetic scenario still walks out with 3,200 rows. What exactly did CTRL-SP-005 change about the outcome?

## Deliverables

- Exposure quantification table (counts, multiples over baseline, `principal` status).
- Authorization policy with four inputs and deny rules, plus two object-level negative tests.
- Header-spoofing negative test with predicted post-fix behavior.
- Audit-integrity design with tamper test.
- DLP threshold table (alert/page) and DETECT-012 evaluation.
- Tokenization design with verification statement.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Exposure quantification | Correct totals and baseline multiples | 3 |
| Authorization design | Four inputs, explicit deny rules, two negative tests | 5 |
| Identity binding | Spoofing test stated per the verification block; post-fix prediction | 3 |
| Audit integrity | Append-only + hash chain + working tamper test | 4 |
| DLP thresholds | Justified alert/page tiers; DETECT-012 evaluated | 3 |
| Field protection | Tokenization with separated key custody; verification quoted | 2 |
| **Total** | | **20** |

## Hints

1. Every count you need is in Fixture 2; the analysis lives in comparing it to Fixture 1's baselines, not in the counting itself.
2. The hash chain's power is locality: each record guards the one before it, so any edit anywhere breaks verification from that point forward.
3. For the confused-deputy paragraph, remember the glossary definition: the agent has legitimate authority and is misapplying it — per-record authorization decides by *requester and context*, not by how sincere the agent is.

## Solution

**Why each step matters.** STAGE-12 is the case study's deepest stage because customer data is where architecture failure becomes reportable harm. The as-found service fails four ways at once: identity is a header (spoofable), authorization is all-or-nothing at the gate, the audit is rewritable by the audited party, and the detective layer is switched off. Each control here removes exactly one failure, and together they convert Fixture 2 from a successful bulk extraction into a sequence that cannot start and, if attempted, alerts within minutes.

**Exposure quantification (model answer).** Customer: 812+590+433 = 1,835. Pcode: 640+725 = 1,365. Total 3,200 records, 05:40–05:48, all `principal: null`, purpose `unspecified`. Over baseline: 1,835 vs ~400/hour ≈ 4.6× (in six minutes, so the instantaneous rate is far higher); 1,365 vs ~150/hour ≈ 9×. DETECT-012's critical alert at 05:51 shows the pipeline caught it post hoc — nothing prevented or interrupted it.

**Authorization design (model answer).** Per-record decision from four inputs: verified principal (mandatory — `NULL` denies everything), tenant scope (record tenant must match principal's grant), purpose-of-use assertion (signed, required for `customer` and `pcode`, logged with the access), sensitivity class (higher classes narrow the allowed purposes and require record-level ACLs). Deny rules as in step 2. Negative tests: (a) swap a record identifier in a request for one outside the caller's tenant grant → deny; (b) present a valid partner credential but an unsigned/absent purpose assertion for a `pcode` read → deny. These satisfy CTRL-SP-002's verification — ID-swapping tests all denied — and the OWASP API1 class mapping [REF-008].

**Identity binding (model answer).** The spoof test: send `ApplicationName: MMAB2B` with no partner credential → authorization fails before any record lookup; TELEM-012 records `authenticated=false` with the label kept as evidence. Post-fix prediction: Fixture 2's events cannot occur — a client without a credential is denied at the gateway, and a client *with* MMAB2B's credential is the real partner whose volume fits baseline. The label either matches a verified identity or is an alert (Lab 14's pairing).

**Audit integrity (model answer).** Audit rows stream to append-only storage the service cannot UPDATE or DELETE; each record carries a sequence number and the previous record's hash, so verification is a linear pass; a periodic job recomputes and alerts on mismatch. Tamper test: edit the synthetic row's `records_returned` from 812 to 12 — the next pass finds the stored hash no longer matches the recomputed content, every subsequent link inherits the break, and the job reports the first failing sequence number: precisely the tamper point.

**DLP thresholds (model answer).** Classification-aware and tenant-aware policies on export paths: alert at >2× hourly baseline (customer >800, pcode >300 per partner); page at >5× or immediately on any `customer`/`pcode` access with `principal IS NULL` — the null-principal condition is volume-independent because it is definitionally illegitimate. DETECT-012 (`sum(records_returned) > 1,000` per hour, `principal IS NULL`, class in `customer`/`pcode`) fires on the fixture's 3,200; the re-enabled DLP contributes the earlier 2× tripwire on the *first* read (812 > 800) at 05:40 rather than the aggregate alert at 05:51 — eleven minutes earlier, before the fourth read. The 1.1× counterfactual: the partner's own legitimate variance trips it weekly, analysts mute it, and the control dies of noise — thresholds must sit above legitimate variance but below incident scale, which is why CTRL-SP-003 is listed as both preventive (policies on paths) and detective (analytics).

**Field protection (model answer).** `national_id` and `protected_code` are tokenized at write; key custody sits in a separate service from data custody, so a data-zone compromise does not yield reversibility; format-preserving tokens keep downstream validation working. Verification: sampled extracts show zero untokenized sensitive fields. Effect on the scenario: the attacker still exfiltrates 3,200 rows, but the rows hold surrogates — the breach is containable (re-tokenize, rotate keys) rather than permanently disclosable.

**AI connection (model answer).** THREATAI-002's confused deputy is an agent using *its own legitimate authority* on an attacker's behalf; here the authority check is per record and per purpose, so a hijacked agent request fails the same deny rules as any unverified or out-of-scope request — agent misbehavior becomes a contained event, not a bulk export.

**Question answers.** Q1: the gate decides once per session while records differ in sensitivity, tenant, and purpose; bulk access through a legitimately-gated session needs object-level checks — the API1 class exists for exactly this. Q2: it lets the audited party rewrite the evidence mid-incident — the self-erasing alibi; append-only storage plus external hash verification removes the *capability*, making integrity arithmetic rather than policy. Q3: at 1.1× legitimate variance trips it weekly, analysts mute it, and the control dies of noise — SIM-008's exact failure mode; CTRL-SP-003's preventive half (path policies) must survive while the detective half's thresholds are tuned. Q4: tokenization changes *impact*, not likelihood — the event still alerts, but exfiltrated rows stop being identities, so notification scope, key rotation, and re-tokenization bound the damage.

## Common pitfalls

- Treating the header fix as the whole answer — without object-level checks, a *legitimate* compromised partner credential still reads everything.
- Hash-chaining the audit but storing the chain in the service's own database; the storage must be outside the audited party's write reach.
- Setting DLP thresholds from the incident's numbers instead of the legitimate baseline — you calibrate to the attack and miss the next one.
- Reading `principal: null` rows as a logging bug; null principal on customer data is the detection itself.

## Further challenges

1. Write the notification-assessment outline for the synthetic 3,200-record exposure in the known/assumed/unknown structure Lab 18 uses.
2. Design the tokenization service's key-custody split and the operational procedure for re-tokenizing after a key compromise.
3. Extend the purpose-of-use assertion: what signed claims would an AI agent need to present when its *own* retrieval touches customer records (THREATAI-002, CTRL-SP-002's `aiThreatIds`)?
