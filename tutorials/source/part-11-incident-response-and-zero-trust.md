# Part 11: Incident Response and Zero Trust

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


> **What you'll learn** — How to respond when detection succeeds: incident-response phases, why evidence is preserved *before* containment, how a mass session-revocation drill works, and how to communicate under a regulatory clock. Then the architecture that bounds every future incident: zero trust per NIST SP 800-207 — policy decision and enforcement points, per-request verification, the registry's eight trust boundaries (TB-01..TB-08), and a maturity path through PRESET-001..004.

## Prerequisites

- Part 10's investigation loop — response begins where that part's incident report ends.
- Parts 2 and 5, for the identity and session mechanics behind the revocation drill (ASSET-006: cached session tokens, classified *restricted*).
- The registry glossary's zero-trust definition: "no request is trusted for reasons of network position; every access is verified per session."

## Learning objectives

- Name the incident-response phases and the registry's responsive controls: CTRL-IR-001 (identity runbook), CTRL-IR-002 (containment playbook), CTRL-IR-003 (evidence preservation), CTRL-IR-004 (recovery validation), plus CTRL-IAM-004 (central session revocation).
- Explain why evidence preservation precedes containment, using CTRL-IR-003's chain-of-custody requirement.
- Design a mass-revocation drill that meets CTRL-IAM-004's verification: 100% of synthetic sessions revoked within the SLA.
- Describe zero trust's core mechanics — policy decision point (PDP) and policy enforcement point (PEP), per-request verification — per NIST SP 800-207 (REF-001).
- Map the registry's eight trust boundaries TB-01..TB-08 to enforcement points, and place an organization on the PRESET-001..004 maturity ladder; recognize zero-trust theater.

## Concept

**What** is incident response (IR)? The disciplined set of phases that turns an alert into a resolved incident: *prepare* (runbooks and drills written in peacetime), *detect and triage* (Part 10), *contain* (stop the bleeding without destroying the evidence), *eradicate and recover* (remove the foothold, restore from signed versions, validate), and *post-incident learning* (fix the root cause, update the runbook). The registry encodes each phase as a control: CTRL-IR-001 is a rehearsed identity-incident runbook — revoke sessions, rotate credentials, scope exposure, communicate — drilled twice a year; CTRL-IR-002 is a containment playbook of *pre-approved* actions (isolate segments, disable service accounts, stop workflows, close egress paths) so nobody negotiates permissions mid-incident; CTRL-IR-003 preserves logs, snapshots, and audit chains with chain of custody; CTRL-IR-004 validates recovery with explicit checks — rotations complete, workflows restored from signed versions, monitoring green — before anyone declares victory.

**Why** does evidence come before containment? Because containment is destructive by nature: isolating a host kills its connections, rotating a credential invalidates sessions, rebuilding a system wipes its disk. CTRL-IR-003's rule — *evidence collection in runbooks precedes containment steps; forensic copies to WORM (write-once-read-many) storage* — exists because the incident report you owe leadership, regulators, and your own post-mortem must be built on preserved evidence, not recollection. The registry's verification for this control is a tabletop (TTX) debrief confirming evidence steps preceded destructive actions — the ordering is *practiced*, not assumed. This is why STAGE-12's responsive control list pairs CTRL-IR-002 with CTRL-IR-003: at the customer-data end of the chain, the append-only audit store from Part 9 becomes your primary evidence source, and you must copy and preserve it before containment changes system state.

**When** do you revoke everything? The registry's signature scenario: TTXW-3 confirms the cache exposure — *746 active session JWTs associated with 163 employees* readable from the cache — and asks teams to decide. JWT (JSON Web Token) sessions in an attacker's hands are replayable identity; the only safe answer is mass revocation. CTRL-IAM-004 provides the capability — a single service that revokes any session everywhere within minutes, so "identity incidents end at the identity layer" — and its verification sets the bar for the drill: *100% of synthetic sessions revoked within the SLA.* Communications run in parallel, not after: TTXW-5 puts a regulatory clock on the customer-data stage, and CTRL-IR-001's runbook includes comms templates because stakeholders (employees whose sessions die, data owners who disagree about containment, regulators on a clock) need messages drafted in peacetime.

**How** does zero trust change the fight? NIST SP 800-207 (REF-001) reframes the perimeter: no request is trusted because of *where it comes from* — network position proves nothing. Instead, a **policy decision point (PDP)** evaluates identity, device, workload, and context for every request, and **policy enforcement points (PEPs)** apply the decision where the request crosses a boundary. That is CTRL-ZT-002 (continuous verification policy engine — the registry maps it to 800-207's PDP with distributed enforcement) and CTRL-ZT-001 (segmentation of the zones with default-deny crossing policies). The registry's architecture gives you the zones concretely: eight trust boundaries, each a place a PEP belongs.

## Worked example

First, the drill. Here is the mass-revocation sequence for the 746-token scenario, as a runbook extract:

```
  MASS REVOCATION DRILL (synthetic; CTRL-IAM-004 + CTRL-IR-001)

  t-0   scope decision: exposure confirmed (TELEM-007 bulk key reads)
        -> revoke ALL 746 session JWTs, not just the anomalous ones.
           Reason: you cannot tell which were copied; asymmetry of risk.
  t+0   evidence first (CTRL-IR-003): snapshot cache audit (TELEM-007),
        IdP logs (TELEM-001), admin sessions (TELEM-002) to WORM store
  t+2   execute revocation via the central service (one API call,
        every gateway checks revocation state -- no per-app hunting)
  t+2   force re-authentication; phishing-resistant MFA re-proof for
        privileged roles (CTRL-IAM-001) on re-entry
  t+5   verify: session count at 163 active *new* sessions, zero old
        token accepts anywhere; DETECT-001/002 watch for replay noise
  t+10  communicate: employees (re-login notice), service owners
        (automation re-auth), leadership (scope + actions + next update)
  exit  SLA check: 100% of synthetic sessions revoked within target?
        -> drill passes CTRL-IAM-004's verification criterion
```

Second, the architecture those sessions live in. The registry's eight trust boundaries, each with the question its PEP must answer:

```
  ZONES AND THEIR BOUNDARIES (registry TB-01..TB-08)

  Internet ==[TB-01]==> Edge zone      "Is this request from a real
              |                         client, WAF/gateway-vetted?"
              v
        Identity zone ==[TB-02]== Edge federation
              |                   "Does this SAML assertion validate
              v                    completely, every check?"
        Application zone ==[TB-03]== from identity
              |                      "May THIS session enter THIS app,
              v                       per app -- not inherited?"
        Data zone ==[TB-04]== from applications
              |                "Which service identity reaches this
              v                 cache/search/config store?"
        Warehouse zone ==[TB-05]== cross-warehouse
              |                    "Is this linked-server trust cataloged
              v                     and least-privileged?" (Part 8)
        AI zone ==[TB-06]==> AI tool zone
              |                "Did this agent authenticate, and is this
              v                 tool in scope?" (Part 6)
        Isolation zone ==[TB-07]== egress
              |                    "Is this destination on the allowlist?"
              v                    (Part 4)
        Partner zone ==[TB-08]==> Integration zone
                                 "Does this partner present a verified
                                  credential, or just a header?" (Part 9)
```

Maturity is a ladder, not a leap. **PRESET-001** (Baseline, as-found) deploys nothing — every scenario's full blast radius is on display. **PRESET-002** (Identity first) hardens the identity zone only: MFA, SAML validation, admin restriction, revocation, monitoring. **PRESET-003** (Defense in depth) layers preventive and detective controls across zones — eighteen controls spanning workflow, API, sandbox, cache, secrets, MCP, data, and middleware — but no zero-trust policy engine yet. **PRESET-004** (Zero-trust target) completes the picture: every stage's preventive set plus detective, responsive, and recovery coverage, including CTRL-ZT-001/002 at every boundary above. The honest framing: PRESET-002 stops the estate's most common failure mode (identity) cold, PRESET-003 makes any single failure survivable, and PRESET-004 makes *combinations* survivable too.

Which brings us to the pitfalls. *Zero-trust theater* looks like: buying a service mesh and calling it zero trust while apps still trust network position (no PDP decision per request); "default deny" policies that were never negative-tested (CTRL-ZT-001's verification demands zone-crossing tests that are *denied* per policy matrix); segmentation without drift monitoring, so the zones quietly erode; and counting products instead of proving controls. The registry's SIM-009 exists as the antidote: combine any two failures and watch blast radius compound — proof that defense in depth is an architecture property, not a product count.

## Practice exercises

1. **Drill design.** Your estate has 900 synthetic sessions across 163 test employees. Write the drill checklist: scope decision, evidence capture, revocation call, verification query, SLA measurement, and communications — one line each, with the control ID and telemetry type at every step. What single number proves the drill met CTRL-IAM-004's verification?
2. **Boundary audit.** For each of TB-01..TB-08, write one negative test a PEP should *fail* an attacker on (for example, TB-08: a request with a partner header but no client certificate). Mark each boundary *protected / partially / open* for an estate running PRESET-002 only — which boundaries stay open, and is that an acceptable interim posture per the preset's description?
3. **Evidence ordering.** You are first responder to TSCEN-005 (bulk cache reads followed by dormant-account use). List your first five actions in order, marking each as *evidence* (CTRL-IR-003) or *containment* (CTRL-IR-002). Where would an evidence-late ordering lose the case, concretely?

## Expected outcomes

You can run the incident-response loop with the registry's controls in the right order: evidence before containment, pre-approved containment actions, recovery validated against explicit checks, and communications running in parallel. You can design and score a mass-revocation drill against CTRL-IAM-004's 100%-within-SLA criterion. You can explain PDP/PEP and per-request verification in plain language, map all eight trust boundaries to enforcement points and negative tests, place an organization on the PRESET ladder, and name the four habits that separate zero trust from zero-trust theater.

## Knowledge check

1. Why does the drill revoke all 746 sessions rather than only sessions with confirmed anomalous use?

   **Answer:** Because token theft is silent — you know tokens were *readable* in bulk, but not exhaustively which were copied. The risk is asymmetric: re-authenticating 163 employees costs minutes, while missing one replayed JWT reopens identity compromise. The registry's design makes identity incidents "end at the identity layer": revoke everywhere, re-prove identity once, move on.

2. What are the PDP and PEP, and why does 800-207 separate them?

   **Answer:** The policy decision point evaluates each request — identity, device, workload, context — and the policy enforcement points apply that decision where traffic crosses boundaries. Separating them means one decision service, many enforcement locations, consistent policy everywhere (CTRL-ZT-002's registry mapping), and enforcement that never silently drifts from policy.

3. CTRL-IR-003's verification says a TTX debrief must confirm "evidence steps precede destructive actions." What does containment destroy that evidence collection cannot recover afterwards?

   **Answer:** System state: isolated hosts lose live connections and memory, rotated credentials orphan the sessions they signed, rebuilt systems erase disks, and audit trails can be altered by the very application under investigation if not copied to append-only storage first. Post-hoc reconstruction is inference; preserved evidence is fact.

4. An organization says it has zero trust because it deployed a zero-trust product. Name two checks from this part that would test that claim.

   **Answer:** Any two of: zone-crossing negative tests actually denied per the policy matrix (CTRL-ZT-001's verification); policy simulation showing per-request evaluation on synthetic traffic (CTRL-ZT-002's verification); drift monitoring showing zones have not eroded; and a compounding-failure test like SIM-009 showing blast radius stays bounded when two controls fail together.

## Summary

- Incident response is a rehearsed pipeline: CTRL-IR-001 runbook, CTRL-IR-002 pre-approved containment, CTRL-IR-003 evidence with chain of custody *first*, CTRL-IR-004 validated recovery, drilled through TTX waves and quarterly game-days.
- Evidence precedes containment because containment is destructive; the append-only audit store from Part 9 is the case study's primary evidence asset.
- Mass revocation is the identity-endgame drill: 746 synthetic JWTs across 163 employees, one central revocation service, verification at 100% within SLA (CTRL-IAM-004), with communications in parallel under TTXW-5's regulatory clock.
- Zero trust (REF-001) replaces network-position trust with per-request verification: a PDP decides, PEPs enforce, at all eight boundaries TB-01..TB-08, backed by default-deny segmentation (CTRL-ZT-001).
- Maturity climbs PRESET-001 (as-found) to PRESET-002 (identity first) to PRESET-003 (defense in depth) to PRESET-004 (zero-trust target) — and SIM-009 shows why combinations, not single failures, are the design target.

## What's next

Part 12 closes the series with the resilience simulator: blast-radius thinking under documented assumptions, a SIM-004 walkthrough across presets, and a capstone defense-design exercise mapped to control IDs and their verification criteria.

## References

- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
- [REF-004] NIST SP 800-63B: Digital Identity Guidelines — Authentication and Lifecycle Management — NIST
- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
