# Part 12: Resilience Simulation and Capstone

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


> **What you'll learn** — To think in blast radii instead of checklists: how the resilience simulator works, what its documented assumptions do and do not claim, and how one misconfiguration (SIM-004, the misconfigured MCP integration) shrinks as you climb the preset ladder from PRESET-003 to PRESET-004. Then the capstone: design a complete defense path for a stage, mapped to control IDs with the registry's own verification criteria — and a closing reflection on the chain pattern that started the series.

## Prerequisites

- All previous parts. This is the series' synthesis: every control ID you meet here has a home in Parts 1 through 11.
- Part 10's habit of asking what telemetry would look like — simulation asks the same question before the incident, not after.
- Part 11's preset ladder (PRESET-001..004), which this part exercises directly.

## Learning objectives

- Define blast radius in the registry's terms and explain why simulation measures *reachable components weighted by criticality*, not dollar losses.
- Recite the simulator's five documented assumptions and state what they mean for interpreting every exposure number you see.
- Walk SIM-004 (misconfigured MCP integration) under PRESET-003 and PRESET-004, explaining exactly which control interrupts which edge.
- Design a capstone defense path: choose a stage, select controls, and attach each control's verification criterion from the registry.
- Reflect on the chain pattern — individually survivable weaknesses combining into one enterprise breach — as the series' single organizing lesson.

## Concept

**What** is the resilience simulator? A what-if engine over the registry's architecture: it takes a failure scenario from the documented list (SIM-001..009), applies a control preset, and computes what remains reachable. The glossary defines the central quantity: *blast radius — the set of systems, data, and users affected when a given control fails or an attacker reaches a given point.* The scenarios span the whole estate: SIM-001 (compromised identity), SIM-002 (exposed service), SIM-003 (sandbox isolation failure), SIM-004 (misconfigured MCP integration), SIM-005 (database trust expansion), SIM-006 (cache/session exposure), SIM-007 (missing trust boundary), SIM-008 (control misconfiguration — DLP silently disabled during a migration, "a deliberate lesson"), and SIM-009 (multiple simultaneous failures, the compounding case).

**Why** does the simulator publish its assumptions? Because an unqualified number is worse than no number. The registry documents five, and they are part of the lesson:

1. *Exposure scores are educational indicators computed from this registry's documented dependency model, not calibrated measurements of any real environment.*
2. *All components are synthetic; reachability uses the documented component dependency graph and trust boundaries only.*
3. *A deployed control reduces exposure only for the specific edges it interrupts; no control is assumed to be perfect.*
4. *Failure modes are sampled from the documented scenario list; unmodeled failure paths are not simulated.*
5. *Blast radius counts reachable components weighted by criticality; it does not estimate business dollar impact.*

Read together, these say: the simulator teaches *structure* — which edges exist, which controls interrupt them, how radius compounds — not predictions about your risk. Assumption three is the deepest: controls are edge-specific, which is why partial presets leave residual exposure rather than grading on a curve.

**When** do you simulate? Three moments: at design time (does this control set bound the failure we fear?), at change time (we are disabling DLP during a migration — SIM-008 asks what that silently costs), and at drill time (Part 11's TTX waves pair naturally with scenarios: TTXW-4 with the SIM-004/005 warehouse story). 

**How** do you read a run? Pick the scenario, pick the preset, and walk the chain of edges: for each edge the failure opens, ask which deployed control interrupts it, and what falls through. The registry hands you the inputs — each scenario lists `relevantControlIds` and an `expectedExposure` statement describing the with-controls outcome. Your job is to verify the reasoning edge by edge, not to memorize the number.

## Worked example

SIM-004, *misconfigured MCP integration*: the MCP server runs with `authType=None` and long-TTL dynamic credentials — the STAGE-08 configuration Part 6 linted. Components in play: the AI agent platform (COMP-010), the MCP SQL server (COMP-011), and warehouse A (COMP-012); relevant controls are CTRL-MCP-001, CTRL-MCP-003, and CTRL-MCP-005. The registry's expected exposure states both ends: *unauthenticated tool access to warehouses; with the broker and admission policy, only scoped short-lived access remains.*

First run it under **PRESET-003 (Defense in depth)** — eighteen controls, layered across zones, but not the full zero-trust set:

```
  SIM-004 UNDER PRESET-003 (defense in depth, no zero-trust policy engine)

  Failure: MCP server configured authType=None, TTL=86400s, audience=*

  Edge 1: config reaches production
     [CTRL-MCP-001: admission policy scans MCP configs,
      rejects authType=None]         --> INTERRUPTED (deploy fails)
  Edge 2: standing long-TTL credential issued
     [CTRL-MCP-003: broker issues minutes-TTL, audience-bound
      leases only; wildcard audience/24h TTL not obtainable]
                                     --> INTERRUPTED (lease capped)
  Edge 3: misuse goes unseen
     [CTRL-MON-001: correlated telemetry pipeline carries
      the estate's events with correlation IDs]
                                     --> PARTIAL (pipeline exists, but
                                         MCP-specific invocation and
                                         issuance logging -- CTRL-MCP-005 --
                                         is NOT in this preset, so the
                                         MCP boundary itself is under-
                                         observed; DETECT-008's raw
                                         material is thinner)

  Residual under PRESET-003: the failure is largely PREVENTED at
  design time (edges 1-2), but the boundary's own observability is
  partial -- tool-scope denials (CTRL-MCP-002), session binding
  (CTRL-MCP-004), and signed tool registry provenance (CTRL-MCP-006)
  are absent, and any NEW server admitted before the policy existed
  inherits the old exposure.
```

Then the same scenario under **PRESET-004 (Zero-trust target)** — every stage's preventive set plus detective, responsive, and recovery coverage. What changes is not one big thing but six small ones: CTRL-MCP-002 authorizes every tool invocation against scopes tied to the calling agent's task (so even an authenticated caller cannot invoke out-of-task tools — verification: out-of-scope calls are denied and logged with agent identity); CTRL-MCP-004 binds sessions to the authenticated agent and transport (hijack negative test rejected); CTRL-MCP-006 signs tool descriptors at registration (unsigned descriptor rejected); CTRL-MCP-005 logs every invocation and issuance with correlation IDs, feeding DETECT-008 with complete raw material; CTRL-MON-002 keeps detections versioned and tested against the synthetic fixtures; and the responsive layer (CTRL-IR-002) gives pre-approved containment — disable the path, revoke the issuance, isolate the host. The lesson in one line: PRESET-003 makes SIM-004 *hard to deploy*; PRESET-004 makes it *hard to miss and cheap to contain* if it happens anyway.

## Practice exercises

1. **Assumption audit.** A colleague reads a simulator run showing SIM-006's blast radius shrinking from fourteen weighted components to two and says: "so our annual loss expectancy drops 85%." Write the two-sentence correction citing the documented assumptions — which assumption rules out the dollar claim, and which one warns that unmodeled paths (say, credential theft *outside* the cache) are not in the number?
2. **Preset math.** PRESET-002 (identity first) is running and SIM-005 fires: a shared credential plus linked servers propagating across all four warehouses (COMP-012..015). Walk the edges: which of SIM-005's relevant controls (CTRL-DATA-001, CTRL-DATA-003, CTRL-DATA-005) are *absent* from PRESET-002's control list, and what does the registry's expected exposure ("one warehouse becomes four; per-workload identities and linked-server governance cap it at one") predict for this run?
3. **Capstone design.** Choose STAGE-12 (sensitive customer data exposure). Design its defense path as a table: for each of CTRL-SP-001, CTRL-SP-002, CTRL-SP-003, CTRL-SP-004, CTRL-SP-005, plus the responsive CTRL-IR-002/003, write (a) the threat it interrupts — THREAT-012's header-spoofing chain, (b) the control's registry verification criterion, and (c) the telemetry that proves it in production (TELEM-013 fields, TELEM-014 alerts). Your table should be reviewable by an auditor without reading this tutorial.

## Expected outcomes

You can think and argue in blast radii: name the reachable-component metric, honor the simulator's five documented assumptions, and explain edge-by-edge why a preset changes an outcome. You can walk any scenario-plus-preset combination from the registry and predict the residual exposure before checking the documented answer. You can produce a capstone defense-design table mapping controls to threats, verification criteria, and telemetry — the deliverable that turns this series' content into an auditable plan. And you can articulate the chain pattern: the case study's breach was never one weakness, but twelve individually survivable ones, chained.

## Knowledge check

1. SIM-008's failure is not an attack at all: DLP and volume analytics are silently disabled during a migration. Why does the registry call this "a deliberate lesson," and which control family answers it?

   **Answer:** Because a defense you cannot see failing is worse than a defense you know is missing — the exfiltration was "visible only after the fact," and the registry states the lesson plainly: *control health monitoring is itself the control that fails here.* CTRL-MON-001/002 (the telemetry pipeline and detection-as-code lifecycle) are the answer: controls must report their own health, and detection rules must be tested continuously so a silently disabled control shows up as a telemetry gap, not a surprise.

2. Under PRESET-003, SIM-004's configuration would fail to deploy. Is the enterprise therefore safe from STAGE-08? Give the precise answer.

   **Answer:** Mostly — for that failure, going forward. CTRL-MCP-001's admission policy blocks `authType=None` at deployment and CTRL-MCP-003's broker caps leases, which is the expected-exposure statement's "scoped short-lived access remains." But assumption three applies: controls interrupt only their own edges. Tool-scope authorization, session binding, tool provenance, and full MCP invocation logging arrive only with PRESET-004's CTRL-MCP-002/004/005/006 — and any MCP server admitted before the policy existed still carries the old exposure until remediated.

3. Why does blast radius weight components by criticality instead of counting them?

   **Answer:** Because reachability is not impact: reaching a low-criticality component and reaching the corporate SAML identity provider (COMP-002, critical) are different events. Weighting keeps the metric honest about *what* is reachable — while assumption five keeps it from pretending to price the outcome in dollars.

4. The glossary defines a *chained failure* as several individually survivable weaknesses combining into a single enterprise-level breach. Using this series, name the chain's first and last links and one control that, deployed alone, would have snapped it.

   **Answer:** First link: STAGE-01's identity trust failure (weak SAML validation plus a publicly reachable administrative interface). Last link: STAGE-12's spoofable `ApplicationName` header in front of customer data. Any single well-chosen control breaks the chain where it sits — the canonical example is CTRL-IAM-002 (strict SAML validation), because every later stage inherits the session obtained at stage one; CTRL-SP-001 (cryptographic application identity) independently caps the final stage even if everything upstream fails.

## Summary

- The simulator teaches structure, not prophecy: five documented assumptions bound every exposure number — educational indicators over a synthetic dependency model, edge-specific controls, sampled failure modes, no dollar estimates.
- Blast radius is reachable components weighted by criticality; SIM-009 exists to show compounding, which is why defense in depth is "an architecture property, not a product count."
- SIM-004 under PRESET-003 is prevented at the edges admission and the broker own; under PRESET-004 the boundary is also observable, scoped, session-bound, provenance-checked, and cheap to contain — "hard to deploy" versus "hard to miss."
- The capstone deliverable is a defense-path table: stage, threats, control IDs, and each control's registry verification criterion, with the telemetry that proves it in production.
- The chain pattern is the series' organizing lesson: twelve survivable weaknesses chained into one breach; every defense path snaps the chain at the edge it owns — and the registry gives you a verification criterion for each link.

## What's next

The repository is yours to work through: run the SOC lab investigations (SOCINV-001..008) against `content/telemetry/soc-lab.ndjson`, replay the tabletop waves, exercise the simulator presets yourself, and rebuild this series' defense paths in your own environment — one verified control at a time.

## References

- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
- [REF-006] Artificial Intelligence Risk Management Framework (AI RMF 1.0) — NIST
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
