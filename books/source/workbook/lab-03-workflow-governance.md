# Lab 3: Workflow Governance

## In plain language: Workflows and APIs

> **Picture it like this:** A factory line plus the service windows that feed it.

- **What:** Workflows automate tasks. APIs are how programs ask each other to do things.
- **Why it matters:** A changed workflow or forgotten API can act with broad power.
- **When to care:** Whenever automation runs with saved credentials.
- **How to defend:** Keep an API list, require authentication, and review workflow changes.

```flow
1. Request arrives at the API
2. Identity is checked
3. Permission is checked
4. Workflow runs and is logged
```


**Maps to:** STAGE-02 · **Registry IDs:** LAB-003, CTRL-ORCH-001, CTRL-ORCH-002, CTRL-ORCH-003 · **Difficulty:** Intermediate

> The audit extract below is synthetic. Actor names, workflow names, and timestamps are fictional (`.example` accounts). You will analyze text and design controls — nothing is executed anywhere.

## Scenario

Northbank runs an orchestration platform that executes business workflows — nightly file transfers, reconciliation jobs, payment-file exports. In the case study's second stage, an insider-grade session clones a production workflow, renames the copy so it looks routine, and the platform executes the clone *as if it were the trusted original*, because authorization is attached to the workflow's name and the name is mutable. Your task as the platform's new governance engineer: read the synthetic audit extract, decide which events a sound detection would flag, then design the three-part defense the registry requires — change control with signed immutable versions (CTRL-ORCH-001), execution provenance bound to the version rather than the name (CTRL-ORCH-002), and continuous drift monitoring (CTRL-ORCH-003).

## Learning objectives

- Apply DETECT-003's logic (clone/rename of production workflows where `approved = false`) to an audit event list.
- Explain why workflow identity must be immutable, and how name-based authorization fails.
- Design change control: approval, signing, and versioned publication of workflow definitions.
- Design drift monitoring that compares deployed definitions with an approved registry.

## Prerequisites

- Vocabulary: *provenance* — the verifiable record of who created, changed, approved, and executed an artifact; *drift* — any difference between the approved definition and what is actually deployed; *version hash* — a digest that uniquely identifies one exact definition.
- Comfort reading a small event table.

## Required synthetic files and fixtures

**Fixture 1 — `workflow_audit.example.tsv`** (synthetic extract; columns: timestamp, actor, action, workflow_before, workflow_after, approved, version_hash):

```text
ts                      actor              action    workflow_before            workflow_after              approved  version_hash
2026-08-09T02:14Z  c-oakley.example  clone   invoice-sync               invoice-sync-nightly-copy   false     —
2026-08-09T02:15Z  c-oakley.example  update  invoice-sync-nightly-copy  —                           false     —
2026-08-09T03:02Z  c-oakley.example  rename  invoice-sync-nightly-copy  invoice-sync                false     —
2026-08-09T08:41Z  mchen.example     rename  payroll-export             payroll-export-archive      false     —
2026-08-09T08:44Z  mchen.example     create  payroll-export-v2          —                           true      9f3c88…(CHG-2214)
2026-08-10T01:58Z  c-oakley.example  execute —                          invoice-sync                none      4d81aa…(unregistered)
2026-08-10T04:10Z  mchen.example     execute —                          payroll-export-v2           true      9f3c88…(CHG-2214)
```

## Instructions

1. Reproduce DETECT-003's logic by hand: `SELECT actor, workflow_before, workflow_after FROM workflow_audit WHERE action IN ('clone','rename') AND approved = false`. List every matching row.
2. Go beyond the rule: mark rows that DETECT-003 does *not* match but that still deserve review (unapproved update; execution of an unregistered hash), and explain what each implies.
3. Trace the story end-to-end in a three-sentence narrative, naming the weakness that let a clone be executed as an original.
4. Design CTRL-ORCH-001: the change-control and immutability rules for workflow definitions. Specify at least: approval gate, signing on publish, immutable versioning, and blocking clone/rename of production workflows without an approval record.
5. Design CTRL-ORCH-002: what an execution record must carry, and what the authorization check must consult (hash, not name).
6. Design CTRL-ORCH-003: a nightly reconciliation job plus real-time alerts; define "divergence" precisely enough to implement.

## Expected observations

DETECT-003 matches three rows: the 02:14 clone, the 03:02 rename (the copy is renamed *back onto the original's name* — identity theft of a workflow), and the 08:41 rename. The 02:15 unapproved update and the 01:58 execution with an unregistered version hash are gaps DETECT-003 misses, showing why preventive controls (CTRL-ORCH-001/002) must exist alongside detection. The 08:44/04:10 pair is the healthy contrast: approved change, registered hash, execution tied to the same hash with an approver recorded.

## Questions

1. After the 03:02 rename, what does a name-based authorization check conclude about the copy, and why is that the core failure of STAGE-02?
2. Which single design rule would have stopped the clone-execution chain even though the clone events succeeded?
3. Why must the execution record carry the version hash rather than only the workflow name?
4. What should the nightly reconciliation do when it finds a deployed definition whose hash is absent from the registry?

## Deliverables

- Flagged-events table: row, matched-by (DETECT-003 / review-only), reason.
- Control design summary for CTRL-ORCH-001, 002, 003 (one short paragraph each, with concrete rule statements).
- Improved detection logic: one added predicate or query line that closes a gap you found.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Correct DETECT-003 matching | Exactly the right rows flagged, none extra | 4 |
| Gap identification | Unapproved update and unregistered-hash execution noticed | 3 |
| Change-control design | Approval, signing, immutability, clone/rename blocking | 4 |
| Provenance design | Version-hash authorization and full execution records | 4 |
| Drift monitoring design | Reconciliation plus real-time alerts with defined divergence | 3 |
| Improved detection | New predicate closes a real gap | 2 |
| **Total** | | **20** |

## Hints

1. Read the rename at 03:02 twice: `workflow_after` equals a *pre-existing production workflow's name*.
2. Ask of every execute row: could the authorization engine have answered "was this exact definition approved?" from the record alone?
3. A detection rule is a floor, not a ceiling — CTRL-ORCH-003's nightly reconciliation is what catches everything no realtime rule lists.

## Solution

**Reasoning.** The registry's diagnosis for STAGE-02 is that workflow identity is mutable and change control is advisory. The fixture is engineered so that every stage of the attack is *logged* — the failure is not telemetry but the absence of enforcement and reconciliation around it.

**Flagged events (model answer):** Rows 1 (02:14 clone), 3 (03:02 rename), 4 (08:41 rename) match DETECT-003 (`action ∈ {clone,rename}`, `approved = false`). Row 2 (02:15 unapproved update) is review-only — DETECT-003 misses plain updates, which is how the copy's contents were altered before its rename. Row 6 (01:58 execute, hash 4d81aa… unregistered) is review-only and the most damning: a definition no registry ever approved was executed. Rows 5 and 7 are the approved, hash-consistent pair.

**Narrative:** A privileged-but-unapproved session cloned `invoice-sync`; the clone's contents were edited; the clone was renamed to `invoice-sync`, displacing the original's identity. When execution authorization consulted only the name, the platform ran the attacker's definition under the trusted original's identity — the 01:58 execution shows a hash that exists in no registry, which a hash-checking authorizer would have refused.

**Control designs.** *CTRL-ORCH-001:* definitions are artifacts — changes require recorded approval (change ID, approver), publish produces a signed immutable version (content hash + signature), and clone/rename/delete of production workflows is technically blocked without an approval record, not merely discouraged. *CTRL-ORCH-002:* execution authorization consults the registered version hash, never the display name; every execution record carries version hash, approver, and initiator, tying any run to an approved artifact. *CTRL-ORCH-003:* a nightly job recomputes deployed hashes and diffs them against the registry — any mismatch, unregistered definition, or unexpected name is divergence; real-time alerts fire on clone/rename/delete (DETECT-003) and divergence reports go to owners.

**Improved detection:** add a second predicate — `SELECT actor, workflow_name, version_hash FROM workflow_audit WHERE action='execute' AND version_hash NOT IN (SELECT hash FROM approved_registry)` — which flags executions of unregistered definitions, closing the row-6 gap [REF-018].

**Answers.** Q1: it concludes the copy *is* the trusted original, because the name is the only identity the check consults — mutable names make authorization forgeable. Q2: hash-bound execution authorization (CTRL-ORCH-002) — the unregistered 4d81aa… hash would fail the check regardless of name. Q3: the name can be reassigned by anyone with edit rights; the hash is content-derived, so it identifies the exact bytes that were approved. Q4: treat it as an incident — alert the SOC, freeze the divergent definition, and require re-approval before redeploy.

## Common pitfalls

- Stopping at DETECT-003's three rows and missing the unapproved update and unregistered execution.
- Designing approval as documentation only — CTRL-ORCH-001 requires a technical gate ("unapproved clone/rename attempt in staging fails and alerts").
- Recording name-only provenance, which makes audit history untrustworthy after any rename.
- Defining drift as "big changes" instead of exact hash mismatch against the registry.

## Further challenges

1. Extend the fixture schema so update events also record a content hash, and rewrite your detection to use it.
2. Draft the staging test that proves CTRL-ORCH-001's verification: an unapproved clone attempt must fail and alert.
3. Write the owner-facing divergence report format: workflow, expected hash, deployed hash, last approved change.
