# Chapter 17: Incident Response and Containment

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


> **In this chapter** — Detections tell you something is wrong; incident response (IR) is what you do about it — in the right order. This chapter walks the IR lifecycle using the registry's four responsive and recovery controls (CTRL-IR-001..004), with special attention to the step everyone skips: preserving evidence *before* taking destructive containment actions. The five TTX waves (TTXW-1..5) are your practice arena.

## Learning objectives

- Name the phases of incident response and map each to a registry control.
- Explain why evidence preservation must precede containment, and what chain of custody means.
- Build a containment playbook of pre-approved actions (CTRL-IR-002).
- Execute an identity incident runbook, including mass session revocation (CTRL-IR-001 with CTRL-IAM-004).
- Draft communications for technical, executive, auditor, and regulator audiences.
- Validate recovery with explicit checks before closing an incident (CTRL-IR-004).
- Use tabletop waves TTXW-1..5 to rehearse decisions before a real incident forces them.

## Key concepts and terminology

- **IR (Incident Response)** — the organized lifecycle of preparing for, detecting, containing, eradicating, recovering from, and learning from security incidents.
- **Runbook** — a rehearsed, step-by-step procedure for a specific incident class (e.g., identity compromise), with roles and time targets.
- **Containment playbook** — a catalog of pre-approved containment actions ("isolate segment X, disable account Y, stop workflow Z") so responders act in minutes, not committee meetings.
- **Evidence preservation** — capturing forensic copies of logs, snapshots, and audit chains *before* remediation destroys them.
- **Chain of custody** — the documented, hash-verified record of who collected, transferred, and stored each piece of evidence.
- **WORM storage** — "write once, read many" storage; once written, evidence cannot be altered.
- **Central session revocation** — per the registry glossary, "the ability to invalidate active sessions centrally and immediately across all systems" (CTRL-IAM-004).
- **TTX (Tabletop exercise)** — "a facilitated, discussion-based simulation of an incident used to rehearse decisions, roles, and communications" (registry glossary).

## Why it matters

The case study's containment decisions were all made *under pressure, without pre-approvals*. TTXW-3 captures the classic dilemma: the cache exposure is confirmed — scenario figures show 746 active session JWTs associated with 163 employees readable from the cache — and the business is mid-settlement-window. Mass revocation kills the attacker's stolen tokens *and* a chunk of legitimate productivity. Without a rehearsed runbook, that decision takes hours of argument; with one, it takes minutes plus a documented risk acceptance.

The registry's IR controls exist because containment done badly destroys both evidence and availability: rebuilding a server wipes its logs; rotating credentials without recording which were exposed confuses the scope; restoring workflows from the wrong version re-introduces tampered logic. Order of operations *is* the discipline.

## When these controls apply

- **CTRL-IR-001 — Identity incident runbook** (responsive). For STAGE-01, STAGE-06, STAGE-07 failures: revoke sessions, rotate credentials, scope the exposure, communicate. Rehearsed twice a year; TTXW-1 executes it end to end.
- **CTRL-IR-002 — Containment playbook** (responsive). Pre-approved actions across nearly every stage — isolate segments, disable service accounts, stop workflows, close egress paths. Verified by a quarterly game-day.
- **CTRL-IR-003 — Evidence preservation procedure** (responsive). Forensic copies to WORM storage with chain of custody, with evidence steps *preceding* containment steps in every runbook. Mapped to STAGE-12, where audit integrity matters most.
- **CTRL-IR-004 — Recovery validation and rotation** (recovery). An explicit checklist — rotations complete, workflows restored from signed versions, monitoring green — with sign-off by service owner and security.

These controls apply to any incident, but they are *designed* against the twelve-stage chain: identity compromise (TTXW-1), sandbox and workflow tampering (TTXW-2), cache/session exposure (TTXW-3), MCP and warehouse credential exposure (TTXW-4), and customer-data exposure with regulatory pressure (TTXW-5).

## How to implement

### 17.1 The lifecycle and where evidence fits

```
        IR LIFECYCLE (mapped to registry controls)

  PREPARE          DETECT        TRIAGE         PRESERVE EVIDENCE
  runbooks         telemetry     SOCINV-001..8  forensic copies → WORM
  CTRL-IR-001/002  TELEM-001..14 DETECT-001..13 chain of custody
      │               │              │             │
      ▼               ▼              ▼             ▼
  ┌─────────┐    ┌────────┐    ┌────────┐    ┌─────────────┐
  │ playbooks│   │ alerts │    │ scope: │    │ snapshot    │
  │ pre-     │   │ Ch.16  │    │ who,   │    │ BEFORE any  │
  │ approved │   │        │    │ what,  │    │ destructive │
  │ actions  │   │        │    │ where  │    │ action      │
  └─────────┘    └────────┘    └────────┘    └──────┬──────┘
                                                    ▼
  LEARN            VALIDATE       RECOVER        CONTAIN
  TTX debrief,     CTRL-IR-004    rotation,      CTRL-IR-002
  postmortem,      checklist:     signed         isolate / revoke /
  CTRL-IR-001      rotations      workflow       disable / stop /
  update ▼ ◀────   done,          versions,      close egress
   monitoring green ◀────────────  re-deploy
```

The single most important arrow is the one from *preserve* to *contain*: containment is destructive by nature, so the evidence snapshot must land first.

### 17.2 Evidence preservation before destructive actions (CTRL-IR-003)

**What** do you preserve? Whatever containment will destroy or mutate: authentication logs, workflow audit trails, cache access logs, database session history, configuration snapshots, and the state of running systems (disk and memory captures where the platform allows).

**Why** before containment? Because revocation expires sessions, rotation invalidates credentials, and rebuilds erase disks — each step removes the very records that prove scope. Registry guidance: "Preserve logs, snapshots, and audit chains with chain-of-custody before remediation destroys evidence," with "forensic copies to WORM storage."

**When** — at triage, the moment scope is plausible, and always before the first revocation or restart.

**How** — a runbook step, not an improvisation:

1. Snapshot the relevant event streams (their `correlation_id` ranges) to WORM storage.
2. Hash each artifact and record collector, time, and purpose — the chain of custody.
3. Work from copies, never from originals; original systems stay untouched until containment starts.

TTXW-5's evaluation criteria make this explicit: "Audit evidence preserved with chain of custody" — and its complication ("regulatory notification decision with uncertain evidence") is only survivable if you can state what is known, assumed, and unknown from preserved records.

### 17.3 The containment playbook concept (CTRL-IR-002)

A playbook is a catalog of actions with *pre-approvals already granted*: who may execute them, under what trigger, with what rollback. Typical entries in this book's world:

- Isolate a network segment or close an egress path (sandbox failures, STAGE-04).
- Disable a service account or shared database login (STAGE-09).
- Stop and revert workflows to the last signed version (STAGE-02).
- Disable or harden an MCP endpoint — the explicit "disable vs. harden" decision TTXW-4 forces, with a rollback plan.
- Mass-revoke sessions via CTRL-IAM-004 (the STAGE-01/STAGE-06 identity path).

Each entry names its owner, its telemetry confirmation signal (which DETECT-xxx going quiet proves it worked), and its business-impact note for leadership.

### 17.4 Identity incident runbook: the mass-revocation walkthrough

This is CTRL-IR-001's core scenario — rehearsed in TTXW-1 and TTXW-3:

1. **Declare and scope.** Which IdP, which session stores, how many active sessions? In the TTXW-3 scenario: 746 session JWTs across 163 employees.
2. **Preserve first.** Copy IdP logs, cache access logs (TELEM-007), and the session inventory to WORM with hashes (CTRL-IR-003).
3. **Revoke centrally.** Invalidate IdP sessions and cached tokens at gateways using CTRL-IAM-004 — one operation, all systems, immediately. Do not chase tokens host by host.
4. **Rotate exposed credentials.** Named owners, sequenced across systems (TTXW-3 requires "rotation owners and verification steps named"); secrets-manager entries first (CTRL-SEC-001), then any reused shared accounts (the STAGE-09 lesson).
5. **Validate.** New logins require phishing-resistant MFA (CTRL-IAM-001); identity anomaly detection (CTRL-IAM-006) watches for re-entry (DETECT-001/002 go quiet and stay quiet).
6. **Communicate.** Two drafts, always: a technical brief for responders and an executive summary with business impact. If an auditor asks mid-containment (a TTXW-3 complication), answer from preserved evidence only — "accurately, without speculation."
7. **Close with CTRL-IR-004.** Checklist: rotations complete, sessions healthy, monitoring green — sign-off by service owner *and* security.

### 17.5 Communications under uncertainty

TTXW-5 adds the regulator. The facilitator guidance rewards teams that "document what is known, assumed, and unknown." Practically: keep a decision log with three columns (Known / Assumed / Unknown), route notification decisions through counsel, and never let communications outrun evidence. A statement that says "we are investigating a confirmed exposure of X; impact assessment in progress" is defensible; a guessed number is not.

## Case-study connection

- **TTXW-1 (Identity, STAGE-01):** executes CTRL-IR-001 end to end; complications include vendor patch delay and executive pressure to avoid disrupting Monday operations — practice weighing revocation against continuity.
- **TTXW-2 (Sandbox and orchestration, STAGE-02/STAGE-04):** cross-team handoff between platform and application owners; recovery uses signed workflow versions (CTRL-IR-002 + CTRL-ORCH-001).
- **TTXW-3 (Data and cache, STAGE-05/STAGE-06):** the mass-revocation decision against the 746-JWT scenario figures, an auditor inquiry, and CTRL-IR-004 verification.
- **TTXW-4 (MCP and warehouse, STAGE-08/09/10):** containment scope disagreement; warehouse credential rotation sequenced across four systems.
- **TTXW-5 (Middleware and customer data, STAGE-11/STAGE-12):** regulatory clock, executive escalation, CTRL-IR-003 chain of custody before remediation.
- Enabling structure: CTRL-IR-001..004 are verified inside these waves ("TTX debrief confirms evidence steps precede destructive actions").

## Common mistakes

- **Containing before preserving.** Revoking and rebuilding first means your scope statement later is a guess. CTRL-IR-003 orders the runbook steps specifically to prevent this.
- **Chasing sessions host by host.** Without a central revocation service (CTRL-IAM-004), "invalidation" misses caches and long-TTL tokens — the exact STAGE-06 gap.
- **Recovery without validation.** Declaring victory when services are *up* rather than when rotations are complete, workflows are the signed versions, and monitoring is green (CTRL-IR-004).
- **Single-audience communications.** A responder-level update that panics executives, or an executive summary with technical guesses. TTXW-1 grades you on having both.
- **Unrehearsed playbooks.** A playbook nobody has executed is a wish. The registry verifies CTRL-IR-002 with a quarterly game-day.
- **Speculative external statements.** Answering auditors or regulators beyond what preserved evidence supports — the documented-vs-imagined-scope trap of TTXW-5.

## Defensive checklist

- [ ] A written, rehearsed identity incident runbook exists (CTRL-IR-001) and was executed in a drill within the last six months.
- [ ] A containment playbook lists pre-approved actions with owners, triggers, rollback, and confirmation signals (CTRL-IR-002).
- [ ] Every runbook places evidence collection *before* the first destructive step (CTRL-IR-003).
- [ ] WORM storage and hashing for evidence are configured and tested; chain-of-custody forms exist.
- [ ] Central session revocation (CTRL-IAM-004) is technically possible and has been rehearsed, including cached-token invalidation.
- [ ] Credential rotation has named owners and sequenced order across dependent systems.
- [ ] Communication templates exist for technical, executive, auditor, and (with counsel) regulator audiences.
- [ ] A Known / Assumed / Unknown decision log is maintained during incidents.
- [ ] Recovery validation checklist (CTRL-IR-004) requires sign-off by both service owner and security.
- [ ] Quarterly game-days execute at least one containment action end to end with telemetry confirmation.
- [ ] All five TTXW waves have been run or scheduled, with debrief actions tracked to closure.

## Knowledge checks

1. Why must evidence preservation happen before containment, and which control enforces the ordering?
   **Answer:** Containment is destructive — revocations expire sessions, rebuilds erase logs — so forensic copies to WORM storage with chain of custody must come first; CTRL-IR-003 encodes this ordering in the runbooks.
2. In the TTXW-3 scenario, what makes mass revocation hard, and which two controls resolve the tension?
   **Answer:** The settlement-window conflict (746 session JWTs / 163 employees); CTRL-IAM-004 central revocation makes the action immediate and complete, while the runbook (CTRL-IR-001) supplies the documented business risk acceptance and communications.
3. What three conditions does CTRL-IR-004 require before an incident may close?
   **Answer:** Rotations complete, workflows (and artifacts) restored from signed versions, and monitoring green — with sign-off by service owner and security.
4. TTXW-4 asks teams to choose between disabling and hardening the MCP endpoint. What must accompany either choice?
   **Answer:** A rollback plan and quantified blast radius — plus sequencing of warehouse credential rotation across the four affected systems.
5. An auditor asks mid-containment how many records were exposed. What is the defensible answer pattern?
   **Answer:** Answer only from preserved evidence, stating what is known, assumed, and unknown (the Known/Assumed/Unknown log); never speculate figures into the record.

## Chapter summary

- IR is an ordered lifecycle: prepare, detect, triage, preserve, contain, recover, validate, learn — with CTRL-IR-001..004 covering the response and recovery phases.
- Evidence preservation before destructive action is the discipline that separates a defensible incident from an undocumented one (CTRL-IR-003).
- Containment works when pre-approved: a playbook of owned, rollback-able, telemetry-confirmed actions beats heroics (CTRL-IR-002).
- Identity incidents end at the identity layer: central revocation (CTRL-IAM-004) plus credential rotation, validated before close (CTRL-IR-004).
- Communications are a deliverable: technical and executive versions, evidence-grounded auditor answers, counsel-routed regulator decisions.
- The five TTXW waves are the practice arena; run them before reality runs them for you.

### References and further reading

- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls for Information Systems and Organizations — NIST
- [REF-013] CIS Critical Security Controls, Version 8 — Center for Internet Security
