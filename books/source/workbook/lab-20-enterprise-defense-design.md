# Lab 20: Enterprise Defense Design (Capstone)

## In plain language: Resilience and design

> **Picture it like this:** A ship with watertight compartments.

- **What:** Designing so that one failure does not sink everything.
- **Why it matters:** No single control is perfect.
- **When to care:** At design time and after every major change.
- **How to defend:** Layer prevention, detection and recovery, then test by assuming one control has failed.

```flow
1. Assume a control fails
2. Another limits the damage
3. Monitoring notices
4. Service recovers
```


**Maps to:** All twelve stages, STAGE-01..STAGE-12 (Chapters 18 and 21) · **Registry IDs:** LAB-020, CTRL-ZT-001, CTRL-ZT-002, CTRL-MON-001, CTRL-MON-002, CTRL-IR-002, CTRL-IR-004 · **Difficulty:** Advanced

> The design target is the project's synthetic case-study enterprise. Every ID you cite comes from the registry; every hostname is `.example`. This is architecture work on paper — no systems, scans, or deployments.

## Scenario

Twelve stages of the case study are behind you, and the board has approved the endgame: a target-state architecture for the whole synthetic Northbank estate, owned by you. The deliverable is not a product list — it is a *defense design*: for each of the registry's eight trust boundaries (TB-01..TB-08), name the controls that decide whether a crossing is legitimate, the verification criterion that proves the boundary works, and how failures are caught and contained. You will finish with a residual-risk statement that says plainly what the design does not fix, and a 30/90/180-day sequence that respects the case study's hardest-won lesson — the chained failure: individually survivable weaknesses combining into one enterprise breach, so defenses must be bought by *completed stages*, not by component count (the lesson Lab 19's simulator made visible).

## Learning objectives

- Produce a per-boundary defense design citing specific CTRL-xxx-xxx IDs for all of TB-01..TB-08.
- Attach a verification criterion from the stages' verification blocks to each boundary.
- Design the cross-cutting plane: telemetry (CTRL-MON-001), detection-as-code (CTRL-MON-002), containment and recovery (CTRL-IR-002, CTRL-IR-004), zero-trust decisioning (CTRL-ZT-002).
- Write an honest residual-risk statement distinguishing accepted, transferred, and unmitigated risk.
- Sequence the design into 30/90/180-day phases with rationale drawn from the presets' logic.

## Prerequisites

- Completion of Labs 1–19 or equivalent reading; the registry open for control and verification lookups.
- Vocabulary: *defense in depth* — layered controls so no single failure grants full access; *policy enforcement point* — where a boundary's decision is actually applied; *residual risk* — the exposure remaining after deployed controls.
- Deliverable template: one section per boundary, a cross-cutting section, residual risk, and the phased plan.

## Required synthetic files and fixtures

**Fixture — the design canvas (registry facts you must design against):**

```text
Northbank estate (synthetic): identity zone (SAML IdP, admin UI) → application zone
(workflows, config store) → data zone (search, session cache) → warehouse zone
(wh-a..wh-d + customer master data) — with an AI zone (agent platform + MCP SQL
server), an isolation zone (sandbox service), a partner zone, and an integration
zone (SMTPAP.bsp middleware). Eight boundaries: TB-01 internet→edge, TB-02 edge→
identity, TB-03 identity→application, TB-04 application→data, TB-05 cross-warehouse,
TB-06 agent→tool, TB-07 sandbox egress, TB-08 partner→middleware.
Presets for reference: PRESET-002 identity-first, PRESET-003 defense-in-depth,
PRESET-004 zero-trust target (full preventive + detective + responsive + recovery).
```

## Instructions

1. **Design boundary by boundary.** For each of TB-01..TB-08, fill one row of the master table: boundary, decision question ("what must be proven to cross?"), controls (specific IDs), enforcement point, verification criterion, failure detection. Model row: **TB-05 cross-warehouse trust** — question: "is this a registered link with a scoped identity?" — controls: CTRL-DATA-001, CTRL-DATA-002, CTRL-DATA-003, CTRL-DATA-004, CTRL-DATA-005 — enforcement: warehouse configuration baseline plus link registry — verification: *ad-hoc distributed queries disabled on all warehouses*; *every linked server has an approved record with scoped credentials* — detection: DETECT-009/010 on TELEM-010/011.
2. **Assign controls for the remaining seven boundaries**, each from its stage's preventive set — TB-01 from STAGE-03/11's API controls, TB-02 from STAGE-01's identity controls, TB-03 from STAGE-02/07, TB-04 from STAGE-05/06, TB-06 from STAGE-08's MCP set, TB-07 from STAGE-04's sandbox set, TB-08 from STAGE-11/12's partner set — citing specific IDs, not categories.
3. **Add the data-plane layer** across TB-04/TB-05/TB-08: CTRL-SP-002 context-based authorization, CTRL-SP-003 DLP and volume analytics, CTRL-SP-004 append-only audit, CTRL-SP-005 field-level tokenization — with their verifications (object-level negative tests; bulk-export alert threshold; audit tamper test; no untokenized sensitive fields in extracts).
4. **Design the cross-cutting plane.** CTRL-ZT-001 segmentation with default-deny crossings and CTRL-ZT-002 per-request decisioning; CTRL-MON-001 correlated telemetry and CTRL-MON-002 detection-as-code with CI on the synthetic SOC dataset; CTRL-IR-001..004 with pre-approved containment and evidence-before-containment ordering; CTRL-IAM-004 revocation wired into the runbooks — each with its registry verification.
5. **Write the residual-risk statement.** Three lists — *accepted* (risk knowingly kept), *transferred* (handled by another party's control), *unmitigated* (no current control) — every entry with an owner and a review date.
6. **Sequence 30/90/180 days.** 30 — identity first, the PRESET-002 logic: MFA, SAML validation hardening, admin restriction, central revocation, telemetry pipeline (each chosen because every later stage inherits identity trust). 90 — data and perimeter completion: warehouse identities and linked-server governance (Labs 12–13), middleware identity and spec governance (Lab 14), customer-data authorization and DLP (Lab 15), cache/search hardening — reaching the PRESET-003 coverage with stage completeness, not component count. 180 — zero-trust completion and operations: remaining preventive sets to PRESET-004 coverage, detection-as-code lifecycle (Lab 17), IR drills and TTX waves against the runbooks, control-health monitoring (SIM-008's lesson: a silently disabled control is the failure), quarterly negative-test calendar.
7. **Peer-review the design.** Swap with a colleague (or self-review against the registry): check every cited ID exists, every verification criterion is quoted or faithfully paraphrased from a stage's verification block, and no boundary row's "failure detection" cell is empty.

## Expected observations

A complete design touches all twelve stages and all eight boundaries, with roughly 40 distinct CTRL IDs cited and each boundary carrying at least one testable verification criterion from the registry. The strongest designs share three properties: they cite *sets* of controls per stage rather than single products (Lab 19's completeness rule); their TB-06/TB-08 rows enforce cryptographic identity exactly where the case study's deepest failures ran (MCP boundary, partner header); and their residual-risk section concedes real gaps — most notably that a legitimate-but-compromised partner credential and a malicious insider with valid warehouse identity remain inside the design's blind spots, bounded only by CTRL-SP-003/004 monitoring and CTRL-IR-002 containment speed.

## Questions

1. The board asks why the 30-day phase spends its budget in the identity zone rather than on the customer-data stage that caused the headline breach. Answer with the registry's dependency logic.
2. Your design deploys 51 controls (PRESET-004 coverage). Lab 19 showed partial sets can add nothing. What *governance mechanism* in your plan prevents buying components without completing stages?
3. Which single residual risk, if realized, would defeat the most boundaries at once — and which existing control limits how far it spreads?
4. The verification criteria are all *negative tests* or *reconciliation reports*. Why does that form, rather than penetration testing, suit a design deliverable?

## Deliverables

- Master boundary table: TB-01..TB-08 with decision question, controls, enforcement point, verification criterion, failure detection.
- Cross-cutting plane section (segmentation, telemetry, detection-as-code, IR, revocation) with verifications.
- Residual-risk statement (accepted/transferred/unmitigated) with owners and review dates.
- 30/90/180-day sequence with one-sentence rationale per phase.
- Peer-review notes including the registry-conformance check.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Boundary completeness | All eight boundaries designed with correct control sets | 6 |
| Registry conformance | Every ID valid; verifications quoted/paraphrased faithfully | 5 |
| Cross-cutting plane | Telemetry, detection lifecycle, IR, revocation integrated | 4 |
| Residual risk honesty | Three lists, real gaps named, owners and dates assigned | 3 |
| Phasing rationale | Phase order justified by dependency logic, not convenience | 2 |
| **Total** | | **20** |

## Hints

1. Pull each boundary's controls from the stage blocks, not from memory of vendor categories — the registry's preventive/detective/responsive split tells you which row of the table each ID belongs in.
2. The phasing question has one right shape: identity first because TB-02/TB-03 decisions are inherited by everything downstream; data-layer controls second because they bound the breach that matters; zero-trust completion last because it is the largest set and needs the telemetry plane working first.
3. A residual-risk section that lists nothing real is a red flag — the case study hands you at least three honest gaps (legitimate-credential compromise, control health, unmodeled paths).

## Solution

**Why each step matters.** The capstone tests the book's core claim: enterprise defense is a property of *complete, verified control sets arranged at trust boundaries*, not of product count. Every design choice below is defensible by pointing at a registry ID and a stage verification — that is what separates architecture from aspiration.

**Master boundary table (model answer, condensed).**

| Boundary | Crossing question | Controls | Enforcement | Verification | Detection |
|---|---|---|---|---|---|
| TB-01 internet→edge | Registered route with gateway policy? | CTRL-API-001/002, CTRL-MID-002 | API gateway + contract portal | Docs endpoints 401/404 in prod; zero unowned routes | DETECT-004, CTRL-API-003 scans |
| TB-02 edge→identity | Valid assertion, phishing-resistant proof? | CTRL-IAM-001/002 | IdP validation pipeline | Modified assertions rejected (negative test) | DETECT-001/002 |
| TB-03 identity→app | Authorized session, approved change? | CTRL-ORCH-001/002/003, CTRL-IAM-005, CTRL-SEC-001 | Workflow platform + PAM | Unapproved change rejected in staging | DETECT-003, CTRL-MON-001 |
| TB-04 app→data | Workload identity + TLS + ACL? | CTRL-CACHE-001/002/003/004 | Cache/search config + ACLs | Negative connections fail from each zone | DETECT-006/013 |
| TB-05 cross-warehouse | Registered link, scoped identity, ad-hoc off? | CTRL-DATA-001..005 | Baseline scan + link registry | Ad-hoc distributed queries off; approved links only | DETECT-009/010 |
| TB-06 agent→tool | Authenticated agent, scoped short-TTL grant? | CTRL-MCP-001..004/006 | MCP admission + broker | authType=None fails admission; grants fail outside audience/expiry | DETECT-008 |
| TB-07 sandbox egress | Destination on allowlist? | CTRL-SBX-001..005 | Egress proxy + runtime policy | Egress negative tests denied and logged | DETECT-005 |
| TB-08 partner→middleware | Verified credential matching declared label? | CTRL-MID-001/002/003, CTRL-SP-001/002 | Gateway mTLS/OAuth2 + policy engine | Spoofed ApplicationName fails; spec access authenticated | DETECT-011/012 |

**Cross-cutting plane (model answer).** CTRL-ZT-001 segmentation with default-deny crossings, verified by policy-matrix negative tests; CTRL-ZT-002 per-request decisioning so network position grants nothing; CTRL-MON-001's correlated pipeline (the correlation IDs Labs 16–18 depended on), verified by the five-source correlation test; CTRL-MON-002 detection-as-code with CI on the committed synthetic dataset; IR as CTRL-IR-001 runbooks, CTRL-IR-002 pre-approved containment, CTRL-IR-003 evidence-first ordering (its verification — evidence steps precede destructive actions — is checked in every TTX debrief), CTRL-IR-004 test-based recovery; CTRL-IAM-004 revocation integrated into the runbooks with the 100%-in-SLA drill.

**Residual risk (model answer).** *Accepted:* registered linked servers remain intentional trust, bounded by scoped identities and DETECT-010; legacy unauthenticated integrations persist until the 90-day cutover, bounded by temporary ACLs. *Transferred:* partner-side credential custody post-issuance (contractual, reviewed annually); cloud IdP availability. *Unmitigated:* a compromised legitimate partner credential passes TB-08's identity check — bounded only by CTRL-SP-003 volume analytics and CTRL-SP-004 audit; a malicious insider with valid warehouse identity; failure paths outside the simulator's documented scenario list. Each entry carries an owner and a quarterly review date. This honesty is the deliverable: a design claiming zero residual risk has not been read against its own controls.

**Phasing (model answer).** *30 days — identity first (PRESET-002 logic):* phishing-resistant MFA, full SAML validation, admin restriction, central revocation, telemetry pipeline — every downstream boundary inherits TB-02/TB-03 decisions, and revocation plus telemetry are prerequisites for safe response. *90 days — data and perimeter completion:* warehouse identities and linked-server governance (TB-05), middleware identity, spec governance, vaulting (TB-08), customer-data authorization/DLP/audit/tokenization, cache and search hardening (TB-04) — PRESET-003-class coverage reached *by whole stages*, the governance answer to Lab 19's completeness trap. *180 days — zero-trust completion and operations:* remaining preventive sets to PRESET-004 coverage (MCP admission and broker finishing, sandbox limits, zero-trust policy engine), detection-as-code in CI, IR/TTX drill calendar, and control-health monitoring so a silently disabled DLP (SIM-008) alarms within hours.

**Question answers.** Q1: the customer-data stage's *enforcement points* all inherit identity — its authorization consumes identities minted at TB-02/TB-03, and CTRL-IAM-004 is the responsive control that ends identity incidents everywhere; hardening STAGE-12 before STAGE-01 puts the strongest lock on a door whose keys the weakest zone still mints. Q2: stage-completeness gates — procurement releases per stage only when the stage's full preventive set is deployable, and the quarterly verification calendar re-proves each criterion; the engine's rule, made organizational. Q3: compromised *legitimate* partner credential — it crosses TB-08 as "valid" and reaches customer data; CTRL-SP-002's object-level checks limit what it may read, CTRL-SP-003/004 make the read visible and provable, and CTRL-IAM-004/CTRL-IR-002 bound its lifetime. Q4: a design must prove *properties*, and negative tests plus reconciliation prove properties reproducibly and continuously — a penetration test samples one path on one day, while "spoofed header fails" and "no credential on more than one warehouse" can run forever, making the design verifiable rather than merely plausible.

## Common pitfalls

- Citing one flagship control per boundary — the registry's sets exist because Lab 19's zero-delta result is the norm for partial deployment.
- Writing verifications as aspirations ("gateway configured correctly") instead of the stage blocks' testable criteria.
- Residual-risk theater: listing risks that are actually mitigated, leaving the real ones unnamed and unowned.
- Sequencing by org-chart convenience (data first because that team is enthusiastic) instead of dependency order (identity first because everything inherits it).

## Further challenges

1. Map your 30/90/180 plan onto the TTX waves in the registry (`ttxWaves` TTXW-1..5) so each drill exercises the phase that just shipped.
2. Add a control-health monitoring design (SIM-008's lesson): what telemetry proves CTRL-SP-003's DLP is not just deployed but *working*?
3. Re-run the resilience engine with your final control set against SIM-009 (multiple simultaneous failures) and reconcile the residual exposure with your residual-risk statement.
