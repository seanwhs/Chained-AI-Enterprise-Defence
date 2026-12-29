# Chapter 21: Enterprise Implementation Roadmap

## In plain language: Chained failures

> **Picture it like this:** A burglar uses an open gate, then a key under the mat, then an unlocked safe.

- **What:** Several small weaknesses that connect into one serious breach.
- **Why it matters:** Each team may see only its own "minor" issue.
- **When to care:** Any time one system trusts another.
- **How to defend:** Draw who trusts whom, then break at least one link, ideally several.

```flow
1. Small weakness
2. It gives access to a second system
3. Access grows
4. Data is exposed
```


> **In this chapter** — Knowing the controls is not deploying them. This chapter turns the registry's control catalog into a phased implementation plan — 30 days, 90 days, 6 months, 12–18 months — separating quick wins from structural work, defining the metrics that prove progress, and showing how the repository's traceability validator keeps your documentation, detections, and reality from drifting apart.

## Learning objectives

- Sequence the registry's controls into four implementation phases with concrete control IDs.
- Distinguish configuration-level quick wins from structural architecture work.
- Define progress metrics for detection coverage, response readiness, and control health.
- Use the preset ladder (PRESET-001..004) to justify each phase's investment.
- Operate the traceability validator as a governance gate in your delivery pipeline.
- Avoid the classic roadmap failure: phases that never leave phase one.

## Key concepts and terminology

- **Quick win** — a control deployable mainly by configuration or policy change, with immediate exposure reduction and low coordination cost.
- **Structural work** — a control requiring identity, data-model, or network architecture changes, with migration and cross-team coordination.
- **Phasing** — sequencing deployments so early phases reduce the most blast radius (identity first) and later phases build structure (zero trust).
- **Control health** — evidence that a deployed control is enabled, receiving data, and enforcing: the SIM-008 lesson institutionalized.
- **Traceability validator** — this repository's automated checker (`tools/traceability-validator/traceability.py`) that verifies every stage's mappings — controls, telemetry, detections, TTX coverage, simulator coverage — and fails the release on critical errors.
- **Game-day** — a rehearsal in which containment or recovery actions are executed end to end (how CTRL-IR-002 is verified).

## Why it matters

Phase zero of every security program is enthusiasm; phase one is reality. The registry gives you 57 controls across 14 families — nobody deploys them in one quarter, and a roadmap that tries will stall at the first cross-team negotiation. The preset ladder gives the sequencing argument: PRESET-002 (identity first: CTRL-IAM-001..004, 006, CTRL-MON-001) buys the largest exposure reduction because every later stage inherits identity trust. Deploy in blast-radius order, not in tool-vendor order.

## When these controls apply

The roadmap below applies to any enterprise running the components of the case study — identity providers, workflow platforms, APIs, sandboxes, caches, MCP tool servers, warehouses, middleware, and customer data services. When to start? Now: phase one is deliberately configuration-level. When to re-plan? At each phase boundary, using simulator deltas (Chapter 19) and the metrics below rather than sunk-cost momentum.

## How to implement

### 21.1 The four phases

```
 PHASE 1 (30 days)      PHASE 2 (90 days)       PHASE 3 (6 months)      PHASE 4 (12-18 mo)
 QUICK WINS             IDENTITY HARDENING      STRUCTURAL DEPTH        ZERO-TRUST TARGET
 ─────────────────▶     ─────────────────▶      ─────────────────▶      ─────────────────▶
 CTRL-API-001           CTRL-IAM-002            CTRL-ORCH-001/002/003   CTRL-ZT-001 (all 8 TBs)
 CTRL-IAM-003           CTRL-IAM-001            CTRL-DATA-001/002/003   CTRL-ZT-002 (PDP/PEP)
 CTRL-CACHE-001         CTRL-IAM-004            CTRL-MCP-002/003/004    CTRL-SP-002/003/004/005
 CTRL-SEC-002           CTRL-SEC-001            CTRL-SBX-001/002/003    CTRL-RAG-001..004
 CTRL-MON-001           CTRL-MCP-001            CTRL-SP-001             quarterly game-days
 DETECT-001/004/006     CTRL-SBX-002            CTRL-MID-001/002/003    TTXW-4 / TTXW-5
 rules live             CTRL-MON-002            TTXW-2 / TTXW-3         target = PRESET-004
 (stop the leaks)       (root of trust)         (blast-radius walls)    (policy + recovery)
```

**Phase 1 — First 30 days: stop the leaks (quick wins).** These are configuration and policy changes, not projects:

- Disable or authenticate documentation and specification endpoints in production (**CTRL-API-001**) and enforce gateway policy for metadata paths (**CTRL-API-002**).
- Restrict administrative interfaces to authenticated, restricted network paths (**CTRL-IAM-003**).
- Put authentication, TLS, and network ACLs on the cache and search tiers (**CTRL-CACHE-001**, **CTRL-CACHE-003**).
- Turn on plaintext secret scanning in CI/CD (**CTRL-SEC-002**) — finding existing plaintext secrets is immediate input to Phase 2 rotation.
- Stand up the correlated telemetry pipeline (**CTRL-MON-001**) and deploy the first three detections (DETECT-001, DETECT-004, DETECT-006 equivalents).

**Phase 2 — First 90 days: harden the root of trust.**

- SAML validation hardening: strict signature, audience, recipient, timestamp checks (**CTRL-IAM-002**) [REF-004].
- Phishing-resistant MFA for all privileged roles (**CTRL-IAM-001**).
- Central session revocation (**CTRL-IAM-004**) and the identity incident runbook (**CTRL-IR-001**); run TTXW-1.
- Secrets manager with rotation (**CTRL-SEC-001**) — migrate everything Phase 1's scanner found.
- Require authentication on every MCP server (**CTRL-MCP-001**); add the egress allowlist proxy for sandboxes (**CTRL-SBX-002**).
- Start the detection-as-code lifecycle (**CTRL-MON-002**): repo, CI fixtures from TSCEN scenarios, negative tests.

**Phase 3 — Around 6 months: structural blast-radius walls.** These need cross-team work; start their design in Phase 2 and land them here:

- Workflow immutability, provenance, and drift monitoring (**CTRL-ORCH-001/002/003**).
- Per-workload database identities and least privilege (**CTRL-DATA-001/002**); linked-server governance (**CTRL-DATA-003**).
- MCP tool scopes and the dynamic credential broker (**CTRL-MCP-002/003/004**); one-shot sandboxes with workload identity (**CTRL-SBX-001/003**).
- Cryptographic application identity at the partner boundary (**CTRL-SP-001**); middleware authentication and specification governance (**CTRL-MID-001/002/003**).
- Rehearse TTXW-2 and TTXW-3, including the mass-revocation decision.

**Phase 4 — 12–18 months: the zero-trust target.**

- Segmentation across all eight trust boundaries with default-deny PEPs (**CTRL-ZT-001**) and the continuous-verification policy engine (**CTRL-ZT-002**).
- Context-based authorization, DLP, append-only audit, field-level protection for customer data (**CTRL-SP-002/003/004/005**).
- The RAG control family for AI knowledge pipelines (**CTRL-RAG-001..004**).
- IR maturity: quarterly game-days (**CTRL-IR-002/004**), TTXW-4 and TTXW-5 completed.
- The destination is PRESET-004; verify by running the simulator against your real deployment inventory.

### 21.2 Quick wins vs. structural work: the honest split

| Quick wins (weeks) | Structural work (months) |
|---|---|
| CTRL-API-001 docs endpoints off | CTRL-ORCH-001 signed, immutable workflow versions |
| CTRL-IAM-003 admin interface restriction | CTRL-DATA-001 per-workload database identities |
| CTRL-CACHE-001 cache auth/TLS/ACLs | CTRL-MCP-003 dynamic credential broker |
| CTRL-SEC-002 pipeline secret scanning | CTRL-SP-002 context-based authorization |
| CTRL-MON-001 telemetry + correlation IDs | CTRL-ZT-001/002 segmentation + policy engine |
| First three DETECT equivalents | CTRL-RAG-001..004 retrieval governance |

The tell: quick wins change *configuration*; structural work changes *identity models and data flows*. Budget accordingly — Phase 3 items are programs, not tickets.

### 21.3 Metrics that matter

- **Detection coverage:** how many of the registry's 13 detection concepts have deployed equivalents, and how many TELEM-001..014 streams actually feed the SIEM. Target: 14/14 streams, 13/13 concepts.
- **Correlation integrity:** CTRL-MON-001's own verification — an end-to-end test linking events across five sources — run continuously, not once.
- **Rule quality:** CI pass rate on positive (TSCEN) and negative fixtures; alert confirmation rate per rule (Chapter 16's fatigue metric).
- **Identity exposure:** count of privileged roles without phishing-resistant MFA; mean time to revoke all sessions for a test identity (TTXW-1 rehearsal timing).
- **Secrets:** count of plaintext secrets found per scan (should trend to zero and stay there).
- **Blast radius:** simulator deltas between your current deployment inventory and PRESET-004 — report interrupted edges, per the assumptions in Chapter 19.
- **Control health:** percentage of deployed controls verified as enabled and receiving data in the last 7 days (the SIM-008 guard).
- **Response readiness:** TTX waves completed this year (target: all five), game-days executed, CTRL-IR-004 checklists passing.

### 21.4 The traceability validator as a governance tool

The repository ships an automated checker, `tools/traceability-validator/traceability.py`, and it is more than a CI gadget — it is your governance model in code:

- **What it verifies:** for each of the twelve stages, it checks that required mappings exist and are correct — descriptions, assets, trust boundaries, failure category, impact, threats, telemetry scenarios, detections, TTX coverage (or a documented omission such as OMIT-001/002), simulator coverage, graph nodes, on-disk publication files, and portal registry sync.
- **How it behaves:** it writes `reports/traceability-report.json` and `reports/traceability-report.md` (plus a content-quality report), and exits non-zero on critical errors — "release must fail."
- **How to use it as governance:** run it in CI on every content and registry change. When a control, detection, or scenario mapping changes, the validator forces every dependent artifact — book chapters, workbook, portal, labs — to update in the same change, or the build fails. That converts "documentation drift" from a quarterly audit finding into an impossible-to-merge pull request. Extend the same pattern to your own enterprise: keep your control inventory, telemetry catalog, and runbooks in machine-checkable registries, and gate releases on their traceability.

## Case-study connection

The phase plan is the case study's control list re-ordered by dependency. Phase 1 neutralizes STAGE-03/05/06's easy exposure paths (CTRL-API-001, CTRL-CACHE-001/003) and turns on the SOC (CTRL-MON-001, DETECT-001/004/006). Phase 2 closes STAGE-01 (CTRL-IAM-001/002/004), STAGE-07's credential store (CTRL-SEC-001), and STAGE-08's front door (CTRL-MCP-001) — rehearsed in TTXW-1. Phase 3 builds the STAGE-02/04/09/10/11/12 walls (CTRL-ORCH-001..003, CTRL-SBX-001..003, CTRL-DATA-001..003, CTRL-MID-001..003, CTRL-SP-001) with TTXW-2/3. Phase 4 lands CTRL-ZT-001/002 and the full CTRL-SP/CTRL-RAG families, completing PRESET-004 and rehearsing TTXW-4/5.

## Common mistakes

- **Phase one that never ends.** Teams that keep finding quick wins for a year never start structural work. Set the 90-day gate and hold it: identity hardening is not optional.
- **Tool-first sequencing.** Buying a platform and reverse-fitting controls to its feature list produces PRESET-003-shaped coverage with PRESET-001-shaped identity. Sequence by blast radius (identity first), not by vendor demos.
- **Declaring deployment at installation.** A control is deployed when its telemetry flows and its verification test passes — CTRL-MON-001's five-source correlation test, CTRL-ZT-001's negative tests, not the purchase order.
- **Metrics without denominators.** "40 detections deployed" means nothing without the catalog denominator (13 registry concepts, 14 streams) and without control health checks (SIM-008).
- **Treating the validator as bureaucracy.** The traceability gate is the cheapest audit you will ever run; disabling it to merge faster is how documentation and reality diverge.
- **Roadmaps without rehearsal.** Phases that schedule deployments but never schedule TTXW waves and game-days produce controls nobody knows how to operate.

## Defensive checklist

- [ ] A written roadmap maps every phase to specific CTRL-xxx-xxx IDs, with owners and exit criteria.
- [ ] Phase 1 quick wins (CTRL-API-001, CTRL-IAM-003, CTRL-CACHE-001, CTRL-SEC-002, CTRL-MON-001) have completion dates inside 30 days.
- [ ] Phase 2 identity hardening (CTRL-IAM-001/002/004, CTRL-SEC-001, CTRL-MCP-001) is funded and gated at 90 days.
- [ ] Structural Phase 3 programs (workflow immutability, per-workload database identities, MCP broker, sandbox isolation, partner identity) have named program owners.
- [ ] Phase 4 zero-trust work (CTRL-ZT-001/002, CTRL-SP-002..005, CTRL-RAG-001..004) has an architectural design approved before implementation starts.
- [ ] Detection coverage is tracked against the full registry catalog (13 detections, 14 TELEM streams).
- [ ] Control health checks run weekly and alert on silent controls (the SIM-008 guard).
- [ ] Simulator deltas (current inventory vs. PRESET-004) are reported quarterly with the five assumptions stated.
- [ ] All five TTXW waves and at least one quarterly game-day are on the calendar with tracked debrief actions.
- [ ] The traceability validator runs in CI and a failing gate blocks the release.
- [ ] Roadmap progress reviews use metrics, not status-update optimism.

## Knowledge checks

1. Why does the roadmap put CTRL-IAM-002 (SAML validation hardening) in Phase 2 rather than Phase 1?
   **Answer:** It is identity-plane structural work touching federation flows — it needs testing and coordination — while Phase 1 reserves configuration-only wins; identity is then hardened as the top Phase 2 priority because all later stages inherit identity trust.
2. What distinguishes a quick win from structural work in this plan?
   **Answer:** Quick wins are configuration/policy changes with immediate effect (docs endpoints off, cache ACLs, secret scanning); structural work changes identity models and data flows (per-workload database identities, credential broker, context-based authorization) and takes cross-team programs.
3. Name three metrics with explicit denominators from this chapter.
   **Answer:** Detection coverage against 13 registry detection concepts and 14 TELEM streams; control health as a percentage of deployed controls verified weekly; TTX completion against all five waves — each has a defined denominator, not just a raw count.
4. What does the traceability validator check, and what happens on critical errors?
   **Answer:** For each stage it verifies the full mapping set (controls, telemetry, detections, TTX coverage or documented omission, simulator coverage, publications, portal sync); on critical errors it exits non-zero so the release fails, forcing dependent artifacts to update together.
5. Which preset represents the roadmap's destination state, and how do you verify you have arrived?
   **Answer:** PRESET-004 (zero-trust target); verify by running the resilience simulator against your actual deployed-control inventory and confirming the exposure deltas and interrupted edges match the target-state design.

## Chapter summary

- Sequence by blast radius: Phase 1 stops leaks (configuration wins), Phase 2 hardens identity, Phase 3 builds structural walls, Phase 4 lands the zero-trust target.
- The preset ladder (PRESET-001..004) converts sequencing debates into measurable simulator deltas.
- Quick wins change configuration; structural work changes identity and data flow — budget and staff them differently.
- Metrics need denominators: detection concepts (13), telemetry streams (14), TTX waves (5), control-health percentage.
- Control health monitoring is a first-class roadmap item — SIM-008 shows the cost of forgetting it.
- The traceability validator makes governance mechanical: mappings must stay complete and consistent or the release fails.

### References and further reading

- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls for Information Systems and Organizations — NIST
- [REF-013] CIS Critical Security Controls, Version 8 — Center for Internet Security
