# Lab 19: Architecture Resilience Simulation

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


**Maps to:** STAGE-01 · STAGE-04 · STAGE-08 · STAGE-10 (Chapter 19) · **Registry IDs:** LAB-019, CTRL-MCP-003, CTRL-MCP-001, CTRL-DATA-001, CTRL-MON-001 · **Difficulty:** Intermediate

> The simulator models the project's *synthetic* enterprise — eighteen fabricated components and the registry's documented dependency graph. Its scores are educational indicators, not measurements of any real environment. Run only the project's own local tools; nothing here touches an external system.

## Scenario

Northbank's architecture review board keeps asking the right question the wrong way: "if we buy control X, how much safer are we?" Blast-radius questions are hard to answer with prose, so the project ships a resilience simulator: a web portal (`apps/web-portal`, route `/simulator`) backed by a deterministic engine (`services/resilience-engine/engine.py`) that deploys control presets onto the case-study enterprise, breaks a chosen control, and reports how far compromise spreads. You are the resilience engineer asked to answer one question with numbers: **how much does the dynamic credential broker (CTRL-MCP-003) actually reduce exposure in the misconfigured-MCP scenario (SIM-004)?** You will deploy PRESET-003 (defense in depth), break CTRL-MCP-003, record the blast-radius change — and then be honestly puzzled by the result, which is exactly the teaching moment this lab is built around.

## Learning objectives

- Run the resilience engine over a scenario and preset, and read its output fields (reachable components, blast radius, exposure score, detection coverage).
- Deploy and break a specific control (`--fail CTRL-MCP-003`) and interpret the blast-radius delta honestly.
- Compare PRESET-003 (defense in depth) with PRESET-004 (zero-trust target) on the same failure.
- State the model's documented assumptions and explain what the numbers *do not* mean.
- Explain the engine's "fully defended stage" rule and why partial control sets can silently do nothing.

## Prerequisites

- Reading of Chapter 19 (Resilience Engineering and Blast-Radius Reduction); Lab 9's MCP boundary context helps.
- Vocabulary: *preset* — a named control-deployment set (PRESET-001 as-found, PRESET-002 identity-first, PRESET-003 defense-in-depth, PRESET-004 zero-trust target); *blast radius* — the registry glossary defines it as the set of systems affected when a control fails or an attacker reaches a given point; here it is scored as the sum of criticality weights (low=1, medium=2, high=4, critical=8) over reachable components; *exposure score* — blast radius as a percentage of the fully-connected baseline.
- Tools: Python 3 and the repository. Either use the CLI or click through the portal's `/simulator` route — the numbers are identical.

## Required synthetic files and fixtures

**Fixture 1 — the local tools (committed in this repository):**

```text
services/resilience-engine/engine.py   # deterministic simulator; reads the registry
apps/web-portal  (route /simulator)    # same engine behind a UI

# CLI (from the repo root):
python3 services/resilience-engine/engine.py --scenario SIM-004 --preset PRESET-001
python3 services/resilience-engine/engine.py --scenario SIM-004 --preset PRESET-003
python3 services/resilience-engine/engine.py --scenario SIM-004 --preset PRESET-003 --fail CTRL-MCP-003
python3 services/resilience-engine/engine.py --scenario SIM-004 --preset PRESET-004 --fail CTRL-MCP-003
```

**Fixture 2 — the scenario definition (from the registry's `resilience` block):**

```text
SIM-004 "Misconfigured MCP integration": the MCP server runs with authType=None
and long-TTL dynamic credentials. Entry components: COMP-010 (AI agent platform),
COMP-011 (MCP SQL server), COMP-012 (warehouse A). Relevant controls:
CTRL-MCP-001 (admission), CTRL-MCP-003 (dynamic credential broker), CTRL-MCP-005
(invocation auditing).
```

## Instructions

1. **Read the model before trusting it.** Open the engine's docstring and the registry's `resilience.assumptions` (five entries). Write down the three rules that will govern every number you see: edges are dependencies plus stage-chain links; a stage is *defended* only when **every** preventive control mapped to it is deployed; blast radius counts reachable components weighted by criticality.
2. **Measure the as-found baseline.** Run SIM-004 on PRESET-001. Record reachable count, blast radius, exposure score, and the reachable component list. (Expect: everything — 18 components, blast radius 110, exposure 100.)
3. **Deploy defense in depth.** Run SIM-004 on PRESET-003. Record the same fields. (Expect: 14 reachable, blast radius 82, exposure 75.) Note which components remain reachable and what the engine reports as *barriers remaining* — the preventive controls not yet deployed that would matter.
4. **Break the broker.** Run PRESET-003 with `--fail CTRL-MCP-003`. Record the numbers. **They should not change** (14 / 82 / 75). Before moving on, write one hypothesis explaining why breaking a deployed control produced zero delta. (Hint: check whether PRESET-003 fully defends STAGE-08 under the engine's rule — list STAGE-08's preventive set from the registry against PRESET-003's contents.)
5. **Compare the zero-trust target.** Run SIM-004 on PRESET-004: (expect 3 reachable — COMP-010/011/012 — blast radius 20, exposure 18). Then run it with `--fail CTRL-MCP-003`: (expect 6 reachable — warehouses B, C, D join — blast radius 44, exposure 40). The same broken control that did nothing under PRESET-003 *doubles* the blast radius under PRESET-004. Record both deltas.
6. **Explain the asymmetry.** In a short paragraph: under PRESET-003, STAGE-08 was never fully defended (its preventive set needs CTRL-MCP-001/002/003/004/006 and CTRL-API-004; PRESET-003 deploys only MCP-001 and MCP-003), so by the engine's reachability rule the stage already propagates compromise — removing MCP-003 changes nothing. Under PRESET-004 the stage *is* fully defended, so the broker is load-bearing, and failing it costs 20 → 44 blast radius (18% → 40% exposure). State the management lesson in one sentence.
7. **Write the assumptions and limitations section.** Quote or faithfully paraphrase all five registry assumptions (educational indicators, synthetic reachability, controls only interrupt their documented edges, sampled failure modes, blast radius ≠ business impact). Add two limitations of your own that you observed — for example: the model scores *deployment*, not *health* (a misconfigured control still counts), and detection coverage is reported as a fraction per stage, not as alert latency.

## Expected observations

SIM-004 progresses across presets: PRESET-001 = 18 reachable / blast 110 / exposure 100; PRESET-003 = 14 / 82 / 75 with STAGE-08 still undefended; PRESET-004 = 3 / 20 / 18. Breaking CTRL-MCP-003 under PRESET-003 changes nothing (14 / 82 / 75) while breaking it under PRESET-004 doubles the blast radius (20 → 44; exposure 18 → 40). The engine's output also reports detection coverage per affected stage (PRESET-003 averages roughly half) and ends every run with its disclaimer line — keep that line in your write-up verbatim.

## Questions

1. PRESET-003 deploys 18 controls yet leaves exposure at 75%. Which *category* of gap dominates the remaining barriers list, and what does that say about "defense in depth" as a purchasing plan?
2. If a stakeholder concluded "CTRL-MCP-003 is useless — breaking it changed nothing," what would you show them, and what is the correct conclusion?
3. The engine treats a stage as defended only when its *entire* preventive set is deployed. Give one real-world argument for and one against that rule.
4. Why does the model refuse to express results in dollars or days, and which registry assumption carries that refusal?

## Deliverables

- Results table: preset × (reachable count, blast radius, exposure score), plus the two `--fail` runs.
- The STAGE-08 preventive-set comparison showing why PRESET-003 never defended it.
- The asymmetry paragraph and one-sentence management lesson.
- Assumptions and limitations section (five registry assumptions + two observed).
- The engine's disclaimer line quoted in the write-up.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Correct tool runs | All five runs executed with matching recorded numbers | 5 |
| Model comprehension | Fully-defended-stage rule correctly applied to the zero-delta case | 5 |
| Comparison analysis | PRESET-003 vs PRESET-004 asymmetry explained with the 20→44 delta | 4 |
| Honesty of write-up | Assumptions quoted; two genuine limitations; disclaimer kept | 4 |
| Management lesson | One sentence a non-engineer could act on | 2 |
| **Total** | | **20** |

## Hints

1. When a delta is zero, suspect the *rule* before the tool: recompute STAGE-08's preventive set against the preset by hand before trusting any explanation.
2. The engine prints `barriersRemaining` — the preventive controls not deployed that would interrupt the compromise path. Compare that list across presets to see what "zero trust" adds beyond defense in depth.
3. Read the disclaimer at the bottom of every engine output as part of the run, not as boilerplate — this lab grades how you handle it.

## Solution

**Why each step matters.** A simulator is only useful to people who know what it assumes. Reading the assumptions first (step 1) is what makes step 4's zero delta a *finding* instead of a bug report — the engine is behaving exactly as documented, and the documentation is where the lesson lives.

**Results (model answer).**

| Run | Reachable | Blast radius | Exposure |
|---|---|---|---|
| PRESET-001 (as-found) | 18 | 110 | 100 |
| PRESET-003 (defense in depth) | 14 | 82 | 75 |
| PRESET-003 + fail CTRL-MCP-003 | 14 | 82 | 75 (no change) |
| PRESET-004 (zero-trust target) | 3 | 20 | 18 |
| PRESET-004 + fail CTRL-MCP-003 | 6 | 44 | 40 |

**The zero-delta explanation (model answer).** The engine's rule: a stage stops propagating compromise only when *every* preventive control mapped to it is deployed. STAGE-08's preventive set is CTRL-MCP-001, CTRL-MCP-002, CTRL-MCP-003, CTRL-MCP-004, CTRL-MCP-006, and CTRL-API-004. PRESET-003 deploys only MCP-001 and MCP-003 — so STAGE-08 was already undefended in run 2, and by the reachability rule the MCP boundary already let compromise flow to the warehouses. Removing MCP-003 from a stage that was never defended is a no-op; the `barriersRemaining` list even keeps printing MCP-003, now as a *missing* barrier. Correct conclusion for the stakeholder: the broker is not useless — it is *incomplete without its siblings*. Under PRESET-004, where the full set holds the stage, failing the same control doubles the blast radius (20 → 44, exposure 18 → 40). Control value is a property of the *set*, not the part.

**Management lesson (model answer).** "Defense in depth" that arrives as a partial control set can spend the entire budget without closing the one stage it targeted — buy stages, not components, and verify deployment completeness the way the engine does.

**Assumptions and limitations (model answer).** Registry assumptions: scores are educational indicators from the documented dependency model, not calibrated measurements; all components are synthetic and reachability uses the documented graph only; a deployed control reduces exposure only for the specific edges it interrupts, and no control is assumed perfect; failure modes come from the documented scenario list, so unmodeled paths are not simulated; blast radius weights reachable components by criticality and deliberately does not estimate business dollar impact. Observed limitations (any two): deployment is binary — a *misconfigured* broker still counts as deployed, so the model cannot see SIM-008's failure class; detection coverage is a static fraction per stage with no latency, so "how long until we noticed" is out of scope. The engine's disclaimer closes the write-up: *educational indicator derived from the registry dependency model; not a calibrated real-world risk measurement.*

**Question answers.** Q1: the remaining barriers under PRESET-003 are dominated by zero-trust and mid-layer preventive sets (API-002/004, ZT-001/002, SBX-003..005, MID-002/003, SP-001/003/005, and the rest of the MCP set) — layered buying without completing any stage leaves every stage-chain edge open; PRESET-004's 18% exposure versus 75% is the demonstration. Q2: show the last two table rows and the STAGE-08 set comparison; the broker is load-bearing only inside a complete control set, so its value is conditional — and the condition is stage completeness. Q3: for the rule — attackers chain through whichever gap remains, and partial deployment is invisible to operations ("we bought it" ≠ "it defends"); against — real control sets interact redundantly (MCP-005 auditing can compensate for some MCP-002 gaps), so all-or-nothing defensiveness understates partial value. Q4: the model has no cost, latency, or frequency data — only a graph and weights; the fifth assumption carries the refusal: blast radius "does not estimate business dollar impact."

## Common pitfalls

- Treating the zero delta as a simulator bug and "fixing" it, instead of reading the defended-stage rule that explains it.
- Comparing presets by control *count* (PRESET-004 has 51) rather than by stage completeness — the table teaches the wrong lesson that way.
- Quoting exposure scores to stakeholders without the disclaimer; an 18 vs 75 comparison invites decisions the model cannot support.
- Ignoring `detection` in the output; deployment percentiles without detective coverage quietly assume every breach is instantly visible.

## Further challenges

1. Run SIM-005 (database trust expansion) across all four presets and test whether `--fail CTRL-DATA-001` shows the same completeness dependence as MCP-003.
2. Construct a custom deployment with `--deploy CTRL-MCP-002 --deploy CTRL-MCP-004 --deploy CTRL-MCP-006 --deploy CTRL-API-004` on top of PRESET-003, then break CTRL-MCP-003 — you should now see a delta. Explain it with the same rule.
3. Write the one-page memo to the review board: what the numbers support deciding this quarter, and what they explicitly do not.
