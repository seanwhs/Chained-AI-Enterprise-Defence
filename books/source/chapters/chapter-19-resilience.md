# Chapter 19: Resilience Engineering and Blast-Radius Reduction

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


> **In this chapter** — Controls fail. Resilience is what happens next. This chapter teaches failure-domain thinking, cell-based architecture, and recovery objectives, then puts you in the registry's resilience simulator: nine control-failure scenarios (SIM-001..009) and four configuration presets (PRESET-001..004). We close with an honest reading of the simulator's own assumptions — its scores are educational indicators, not calibrated risk measurements.

## Learning objectives

- Explain failure-domain thinking and why cell-based architecture caps cascading failures.
- Define recovery objectives qualitatively and connect them to CTRL-IR-004 validation.
- Run control-failure simulations (SIM-001..009) and interpret expected exposure.
- Compare control presets (PRESET-001..004) to prioritize security investment.
- Apply the simulator's five documented assumptions when presenting results.
- Explain why control health monitoring is itself a control (the SIM-008 lesson).

## Key concepts and terminology

- **Resilience** — the property of a system that limits damage when a control fails and returns to a validated normal state quickly.
- **Failure domain** — the set of components that can be taken down by a single fault. Resilience design shrinks and isolates failure domains.
- **Cell-based architecture** — partitioning a system into independent cells (own data, own compute, own identity context) so a failure in one cell cannot cascade into others.
- **Blast radius** — per the registry glossary, "the set of systems, data, and users affected when a given control fails or an attacker reaches a given point."
- **Residual exposure** — per the registry glossary, the risk remaining after controls are deployed; no control is assumed perfect.
- **Control-failure simulation** — deliberately modeling what happens when a specific control is absent, misconfigured, or silently disabled.
- **Recovery objectives** — explicit statements of how fast the enterprise must detect, contain, and restore validated service; they make resilience measurable and rehearsed.
- **Preset** — a named bundle of deployed controls used by the simulator to compare exposure across configurations.

## Why it matters

The case study is a cascade study. STAGE-09's root cause reads like a failure-domain postmortem: shared credentials "one secret now unlocks four critical systems," and STAGE-10 adds linked servers so "a query on one server silently executes with authority on another." SIM-005 compresses this into one sentence: "One warehouse becomes four; per-workload identities and linked-server governance cap it at one." That sentence is resilience engineering in miniature — the question is never only *whether* a control fails, but *how far the failure travels*.

Defense-in-depth is the same idea viewed defensively. SIM-009's conclusion is worth quoting because it is the chapter's thesis: compounding exposure growth "demonstrates why defense in depth is an architecture property, not a product count." You cannot buy resilience; you design it by partitioning failure domains and rehearsing recovery.

## When these controls apply

Failure-domain thinking applies whenever a shared dependency serves multiple critical systems: shared service accounts (STAGE-09), linked servers (STAGE-10), a single cache holding everyone's sessions (STAGE-06), one MCP integration issuing credentials for many warehouses (STAGE-07/08). The simulator applies when you must *prioritize*: SIM-001..009 and PRESET-001..004 give you a comparative, model-based way to argue which controls interrupt which failure paths. Recovery objectives apply the moment you write an IR runbook — CTRL-IR-004's checklist (rotations complete, signed workflow versions restored, monitoring green) is a recovery objective expressed as validation.

## How to implement

### 19.1 Failure domains and cells

A cell is a self-contained slice of the platform: its own workload identities, its own data partition, its own egress policy. A fault — or an attacker — that lands in one cell should find walls, not corridors.

```
   SHARED FABRIC (what the case study had)      CELLS (the resilience shape)

   ┌────────────────────────────────┐           ┌─────────┐  ┌─────────┐
   │  one shared service account    │           │ Cell A  │  │ Cell B  │
   │  one Redis for all sessions    │           │ own id  │  │ own id  │
   │  four warehouses, linked       │           │ own data│  │ own data│
   │  standing trust everywhere     │           │ own     │  │ own     │
   │                                │           │ egress  │  │ egress  │
   │  a fault in any layer          │           └────┬────┘  └────┬────┘
   │  propagates to ALL layers      │                │  explicit, │
   └────────────────────────────────┘                ▼  audited  ▼
                                              [ control plane: per-cell
                                                scoping, no lateral trust ]
```

**Practical example.** Split the four warehouse banks into cells: each gets a unique per-workload login (CTRL-DATA-001), least-privilege grants (CTRL-DATA-002), and no standing linked-server trust (CTRL-DATA-003). Cross-cell queries become explicit, brokered, and logged (TELEM-011). When STAGE-09's credential leak then happens, SIM-005's "with" outcome applies: the blast radius is one cell, not four.

### 19.2 Control-failure simulation: SIM-001..009

Run each scenario twice — baseline preset and target preset — and read the *delta*, not the number. The registry's scenarios and their documented expected exposure:

| Scenario | Failure modeled | Expected exposure (registry) |
|---|---|---|
| SIM-001 Compromised identity | Forged privileged session inherited downstream | All IdP-trusting systems reachable; with revocation + per-request verification, collapses to the first application |
| SIM-002 Exposed service | Docs/specification endpoints answer unauthenticated | Architecture knowledge leaks even with hardened data paths; inventory + gateway policies cap leakage |
| SIM-003 Sandbox isolation failure | Nested execution, internal ranges reachable | Without egress control the sandbox reaches the data zone; allowlists + workload identity keep it inside the isolation zone |
| SIM-004 Misconfigured MCP integration | `authType=None`, long-TTL dynamic credentials | Unauthenticated tool access to warehouses; broker + admission policy reduce it to scoped, short-lived access |
| SIM-005 Database trust expansion | Shared credential + linked servers across four warehouses | One warehouse becomes four; per-workload identities and governance cap it at one |
| SIM-006 Cache/session exposure | Cache accepts unauthenticated connections, bulk session material | Mass session compromise; minimization + encryption + revocation make stolen tokens dead tokens |
| SIM-007 Missing trust boundary | Partner traffic reaches customer data with header identity | Full customer-record access; cryptographic identity + object-level authorization restore the boundary |
| SIM-008 DLP disabled (misconfiguration) | Detection layer silently off during a migration | Bulk exports visible only after the fact; control health monitoring is the failed control — a deliberate lesson |
| SIM-009 Multiple simultaneous failures | Any two scenarios combined | Compounding reachable-asset growth; defense in depth as architecture property |

Note SIM-008 carefully: the *detection layer* is the thing that fails. Resilience must therefore include control health monitoring — a control that watches whether your controls are still on.

### 19.3 Presets: comparing before you buy

PRESET-001 (baseline, as-found: no controls), PRESET-002 (identity first: CTRL-IAM-001..004, 006 + CTRL-MON-001), PRESET-003 (defense in depth: 18 layered controls across zones, no zero-trust policy), PRESET-004 (zero-trust target: 51 controls including CTRL-ZT-001/002 and recovery). Use them as a decision instrument:

```
   INVESTMENT COMPARISON (run each preset, read the delta)

   exposure ┤
            │ ● PRESET-001 baseline (as-found)
            │  \
            │   ● PRESET-002 identity first   ← biggest single drop
            │    \
            │     ● PRESET-003 defense in depth ← steady reduction
            │       \
            │         ● PRESET-004 zero-trust target ← policy + recovery
            └──────────────────────────────────▶ controls deployed
```

The shape of that curve — identity controls buying the most safety earliest — is also your roadmap argument for Chapter 21.

### 19.4 Recovery objectives without the theater

A recovery objective has three testable parts, all visible in CTRL-IR-004 and the TTX waves: time to *detect* (detections from Chapter 16 firing), time to *contain* (pre-approved playbook actions from Chapter 17), and time to *validated restore* (rotations complete, signed versions restored, monitoring green). Rehearse them in game-days; CTRL-IR-002 is verified by "containment actions execute in a quarterly game-day," which is a recovery objective wearing a drill uniform.

### 19.5 The simulator's assumptions: read them before you quote it

The registry documents five assumptions, and every report you produce from simulator output must carry them:

1. **"Exposure scores are educational indicators computed from this registry's documented dependency model, not calibrated measurements of any real environment."** Never present a score as "our risk is 42 percent lower." Present it as "in this teaching model, these controls interrupt these edges."
2. **All components are synthetic**; reachability uses only the documented dependency graph and trust boundaries. Real networks have undocumented paths; the model does not.
3. **A deployed control reduces exposure only for the specific edges it interrupts; no control is assumed to be perfect.** Overlap matters: deploying controls that all interrupt the same edge buys less than the control count suggests.
4. **Failure modes are sampled from the documented scenario list**; unmodeled failure paths are not simulated. Absence from SIM-001..009 is not safety.
5. **Blast radius counts reachable components weighted by criticality; it does not estimate business dollar impact.** Translating to money is your job, with your business's data.

Used honestly, the simulator is a superb argument-winner: relative comparisons (preset deltas, scenario with/without contrasts) are exactly what its model supports.

## Case-study connection

- **SIM-001 ↔ STAGE-01:** identity failure propagation and the revocation/per-request-verification fix (CTRL-IAM-004, CTRL-ZT-002).
- **SIM-003 ↔ STAGE-04:** sandbox isolation failure; CTRL-SBX-001/002/003 keep exposure inside the isolation zone (TTXW-2 rehearses it).
- **SIM-004 ↔ STAGE-07/08:** MCP misconfiguration; CTRL-MCP-001/003/005 shrink standing access to scoped short-lived grants (TTXW-4).
- **SIM-005 ↔ STAGE-09/10:** the four-warehouse blast radius and the per-workload identity fix (CTRL-DATA-001/003/005).
- **SIM-006 ↔ STAGE-06:** cache/session exposure; CTRL-CACHE-001/002 + CTRL-IAM-004 make stolen tokens dead (TTXW-3).
- **SIM-007 ↔ STAGE-12:** the missing partner boundary; CTRL-SP-001/002 + CTRL-MID-001 restore it (TTXW-5).
- **SIM-008 ↔ STAGE-07/12:** the disabled-DLP lesson — monitor your controls' health (CTRL-MON-001, CTRL-SP-003/004).
- **SIM-009:** everything at once — the argument for defense in depth as an architecture property.

## Common mistakes

- **Reading simulator scores as risk measurements.** The first documented assumption forbids it: educational indicators, not calibrated risk. Report deltas and interrupted edges, not percentages of "real" risk.
- **Optimizing control count instead of edge coverage.** Since controls only interrupt the edges they touch, five controls on one path may buy less than two controls on two paths.
- **Shared dependencies without cells.** One service account, one cache, one credential for many warehouses — every shared artifact is a blast-radius multiplier (STAGE-06, STAGE-09).
- **Standing lateral trust.** Linked servers and always-on cross-system credentials turn one failure into a fabric failure (STAGE-10); make lateral access explicit and brokered.
- **Recovery objectives that are never rehearsed.** An unrehearsed restore is a guess with a deadline; quarterly game-days are the registry's answer.
- **Ignoring control health.** SIM-008 shows the detection layer itself failing silently; if nothing watches whether controls are enabled and receiving data, resilience is an assumption, not a property.

## Defensive checklist

- [ ] Failure domains are documented: every shared identity, cache, and credential is listed with the systems that depend on it.
- [ ] Critical systems are partitioned into cells with distinct workload identities (CTRL-DATA-001, CTRL-SBX-003).
- [ ] Standing lateral trust is eliminated or brokered; linked servers are cataloged and governed (CTRL-DATA-003).
- [ ] Cache and session stores are segmented per tenant or application, with minimized and encrypted session data (CTRL-CACHE-001/002).
- [ ] All nine SIM scenarios have been run at baseline (PRESET-001) and target (PRESET-004), with deltas recorded.
- [ ] Preset comparisons (PRESET-002/003) inform the security roadmap and are revisited annually.
- [ ] Recovery objectives for detect / contain / validated-restore are written and rehearsed quarterly (CTRL-IR-002/004).
- [ ] Control health monitoring covers the detection layer itself — a silent TELEM-014 stream alerts (the SIM-008 lesson).
- [ ] Every published simulation result repeats the registry's five assumptions verbatim or by reference.
- [ ] Blast-radius estimates are expressed as reachable components and criticality weights, never as financial figures from the model.

## Knowledge checks

1. What is a failure domain, and how does cell-based architecture change it?
   **Answer:** A failure domain is the set of components a single fault can affect. Cells partition the platform into independent slices with their own identities, data, and egress, so a fault or attacker in one cell finds walls instead of corridors.
2. SIM-005's expected-exposure line offers two futures for a warehouse credential leak. State both.
   **Answer:** Without controls, one warehouse becomes four (shared credential plus linked servers); with per-workload identities and linked-server governance, the blast radius is capped at one.
3. Why does SIM-008 describe control health monitoring as "the control that fails here"?
   **Answer:** The scenario models DLP and volume analytics silently disabled during a migration — the failure is in the monitoring layer itself, so bulk exports are visible only after the fact; watching control health is the compensating control.
4. Which preset should you expect to show the largest single exposure improvement, and why is that a roadmap lesson?
   **Answer:** PRESET-002 (identity first) — because identity is the root of trust all later stages inherit; hardening it first buys the most safety earliest, which is also Chapter 21's sequencing argument.
5. A colleague reports "simulator says our risk dropped 37 percent." What is wrong with that sentence?
   **Answer:** Per the registry's assumptions, exposure scores are educational indicators from a documented dependency model, not calibrated measurements of a real environment; the honest claim is about relative deltas and which edges specific controls interrupt.

## Chapter summary

- Resilience is failure-domain engineering: shrink what one fault can reach by partitioning into cells with distinct identities and explicit, brokered crossings.
- SIM-001..009 model the chain's failure modes and their with/without-control outcomes; the deltas — not absolute scores — are the message.
- PRESET-001..004 turn resilience into a prioritization instrument: identity first, defense in depth, then zero-trust policy and recovery.
- Recovery objectives (detect / contain / validated restore) only count when rehearsed; CTRL-IR-002 and CTRL-IR-004 are verified through game-days and TTX waves.
- SIM-008 is the chapter's sharpest lesson: the monitoring layer can fail silently, so control health is itself a control.
- The simulator's five assumptions bound honest reporting: educational indicators, synthetic components, edge-specific effects, modeled failures only, no dollar estimates.

### References and further reading

- [REF-005] NIST SP 800-190: Application Container Security Guide — NIST
- [REF-020] gVisor: Application Kernel for Containers — Google / gVisor project
- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
