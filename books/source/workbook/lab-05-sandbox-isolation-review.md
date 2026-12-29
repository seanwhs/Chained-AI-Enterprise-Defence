# Lab 5: Sandbox Isolation Review

## In plain language: Sandboxes and egress

> **Picture it like this:** A sealed lab room with one guarded door.

- **What:** A sandbox runs untrusted code in isolation. Egress is traffic leaving it.
- **Why it matters:** Code that can call anywhere can steal data or reach internal systems.
- **When to care:** Whenever users or AI agents run code.
- **How to defend:** Block outbound traffic by default, allow named destinations, and drop extra privileges.

```flow
1. Untrusted code runs
2. It asks to connect out
3. Allowlist is checked
4. Unlisted destinations are blocked
```


**Maps to:** STAGE-04 · **Registry IDs:** LAB-005, CTRL-SBX-001, CTRL-SBX-004, CTRL-SBX-005 · **Difficulty:** Intermediate

> The policy file below is synthetic. Class names, image tags, and values are fictional. You will review and rewrite configuration text only — no containers are run, and no isolation controls are tested against any real system.

## Scenario

Northbank's sandbox code-execution service runs user-supplied analysis code — the classic "paste a script, get a chart" feature. In the case study's fourth stage, that code launched nested interpreters and reached internal network services, proving the isolation zone had neither process containment nor egress control. The platform team recovered the as-found sandbox policy below and asks you, the reviewing security engineer, to assess it against three registry controls: one-shot isolated execution (CTRL-SBX-001), resource and runtime limits (CTRL-SBX-004), and admission policy for immutable images (CTRL-SBX-005). Egress design is deliberately out of scope — it gets its own lab (Lab 6). Produce findings, the corrected policy, and the verification tests that prove the new policy holds.

## Learning objectives

- Explain what a *one-shot sandbox* is: a fresh microVM or hardened container per task, destroyed afterward, sharing no state.
- Audit a policy for CTRL-SBX-001's containment properties: no nested interpreters, read-only root, dropped capabilities, seccomp profiles.
- Specify resource and runtime limits (CPU, memory, processes, wall clock) and what each contains.
- Design admission policy: allowlisted signed images only, no privileged workloads, no writable roots.

## Prerequisites

- Vocabulary: *microVM* — a minimal virtual machine giving kernel-level separation between tasks; *capabilities* — individual Linux privileges a container can hold, droppable to shrink what a compromised process can do; *seccomp profile* — a kernel-side filter listing which system calls a process may make; *admission control* — a policy gate rejecting non-compliant workloads before they start. [REF-005], [REF-019]

## Required synthetic files and fixtures

**Fixture 1 — `northbank-sandbox-policy.example.yaml`** (synthetic, as-found):

```yaml
# Sandbox code-execution service — policy as found (SYNTHETIC)
class: python-analysis
runtime:
  image: "ubuntu:latest"            # pulled from public registry at run time
  imageSignatureCheck: false
  reuseContainerBetweenRuns: true   # "faster warm starts"
  allowNestedProcesses: true        # "users ask for multiprocessing"
  rootFilesystem: writable
  capabilities: ["ALL"]
  seccompProfile: "unconfined"
  privileged: true
limits:
  cpuCores: none
  memoryMB: none
  maxProcesses: none
  wallClockSeconds: 0               # 0 = unlimited
admission:
  mode: permissive
  allowUnsignedImages: true
  allowPrivilegedWorkloads: true
telemetry:
  isolationTestsInCI: false
```

## Instructions

1. Build a containment checklist from CTRL-SBX-001: fresh environment per run, no nested interpreters, read-only root, dropped capabilities, seccomp profile. Record pass/fail per item with the offending key.
2. Repeat for CTRL-SBX-004's limits: CPU, memory, processes, wall clock. For each unlimited value, state the abuse it permits (fork storms, memory exhaustion of neighbors, never-terminating jobs).
3. Repeat for CTRL-SBX-005 (unsigned images, privileged workloads, permissive mode), and note that `reuseContainerBetweenRuns: true` also breaks one-shot semantics: state persists between tenants' runs.
4. Rewrite the policy as corrected YAML with concrete limits, each justified in one line.
5. Write the verification test list — one test per corrected property, stated as setup / action / expected outcome, mirroring the registry's verification sentences.

## Expected observations

Every containment property fails: nested processes allowed, writable root, `capabilities: ["ALL"]` with `privileged: true`, unconfined seccomp, container reuse across runs, and an unsigned image pulled live from a public registry — a mutable, unverified supply chain. All limits are absent or zero, so a buggy or hostile script can starve neighbors indefinitely. Admission is permissive on every axis. The corrected policy must change nine distinct keys, and each needs a test.

## Questions

1. Why does container reuse break the isolation guarantee even if all runtime flags were otherwise hardened?
2. Which single as-found key most directly enabled the STAGE-04 "nested interpreter" observation, and which corrected key blocks it?
3. What does `seccompProfile: "unconfined"` remove that a restrictive profile would keep?
4. Why must admission reject *unsigned* images even when the image is pinned by digest?

## Deliverables

- Three checklists (one per control) with pass/fail and quoted keys.
- Corrected policy YAML with one-line justifications for limit values.
- Verification test table: Test ID | Setup | Action | Expected outcome.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Containment checklist | All CTRL-SBX-001 properties assessed with keys quoted | 4 |
| Limits analysis | Every unlimited resource tied to a failure mode | 4 |
| Admission analysis | Unsigned/privileged/permissive gaps identified | 3 |
| Corrected policy | All problems fixed; plausible justified limits | 5 |
| Verification tests | One test per property with expected outcomes | 3 |
| Scope discipline | Egress left to Lab 6; nothing invented | 1 |
| **Total** | | **20** |

## Hints

1. "One-shot" is about lifecycle, not just flags — look for anything carrying state from run to run.
2. `privileged: true` quietly makes several other keys meaningless; note which.
3. The registry's verification sentences are written as tests — copy their structure for your table.

## Solution

**Reasoning.** Isolation fails here in layers: lifecycle (reuse), containment (nested exec, writable root, full capabilities, no seccomp), resources (nothing bounded), admission (anything runs). All four layers must be fixed — a perfect container that is reused still leaks state; a fresh container with `ALL` capabilities still escapes.

**Findings (model answer):** `reuseContainerBetweenRuns: true` defeats one-shot semantics; `allowNestedProcesses: true` directly enabled the case study's nested interpreters; `rootFilesystem: writable` permits persistence and tampering; `capabilities: ["ALL"]` plus `privileged: true` grant host-equivalent power and nullify seccomp; `seccompProfile: "unconfined"` filters nothing; `image: ubuntu:latest` with `imageSignatureCheck: false` is an unverified, mutable supply chain (CTRL-SBX-005); unset limits starve co-tenants and never reclaim jobs (CTRL-SBX-004); `mode: permissive` admits all of it.

**Corrected policy:**

```yaml
class: python-analysis
runtime:
  image: "northbank.example/sandbox/python-analysis@sha256:deadbeef…"   # signed, pinned digest
  imageSignatureCheck: true
  reuseContainerBetweenRuns: false        # one-shot: fresh per task, destroyed after
  allowNestedProcesses: false             # blocked by policy and runtime template
  rootFilesystem: read-only               # writable tmp only, size-capped
  capabilities: drop: ["ALL"], keep: []   # none required for pure analysis
  seccompProfile: "northbank-analysis-restricted"
  privileged: false
limits:
  cpuCores: 2
  memoryMB: 2048
  maxProcesses: 64
  wallClockSeconds: 900
admission:
  mode: enforce                           # reject non-conforming workloads before start
  allowUnsignedImages: false
  allowPrivilegedWorkloads: false
telemetry:
  isolationTestsInCI: true
```

**Why these values.** Two cores and 2,048 MB fit the analysis class with headroom while bounding blast radius; 64 processes kills fork storms without breaking multiprocessing-style libraries; 900 seconds reclaims hung jobs. Dropping all capabilities is safe for pure computation — future needs are granted explicitly per class [REF-005], [REF-020].

**Verification tests:** V1 spawn a subprocess in a canary run — denied and logged; V2 write to `/usr/bin` — read-only rejection; V3 submit an unsigned image — admission rejection; V4 submit a privileged workload spec — rejected (CTRL-SBX-005's verification); V5 memory loop — killed at 2,048 MB with a limit-breach event (CTRL-SBX-004's verification); V6 infinite job — terminated at 900 s. All six belong in the CI suite (`isolationTestsInCI: true`): the registry lists "isolation claims are never verified by tests" as a root cause of STAGE-04.

**Answers.** Q1: reuse carries state — files, environment, possibly another tenant's data — across trust boundaries in time; one-shot means no shared state by definition. Q2: `allowNestedProcesses: true`; the corrected pair `allowNestedProcesses: false` plus a restricted seccomp profile blocks spawn-style escape. Q3: the default-allow posture — unconfined permits every system call, so the kernel filter contains nothing. Q4: a digest pins bytes but not approval; signature verification ties the image to the build pipeline's identity, closing substitution even with a known digest.

## Common pitfalls

- Fixing runtime flags but leaving `reuseContainerBetweenRuns: true` — lifecycle and flags are separate axes.
- Copying another class's capability list instead of justifying from the workload's actual needs.
- Treating limits as performance tuning; here they are containment (CTRL-SBX-004) — kills must raise events.
- Writing verification as a one-off test instead of a repeatable CI suite.

## Further challenges

1. Design a second class `r-dataframe-heavy` with doubled, justified limits and its admission rejections.
2. Draft the admission-policy-as-code rule (three conditions) encoding CTRL-SBX-005.
3. Propose how limit-breach events feed the SOC pipeline, and what pattern suggests deliberate probing rather than a bug.
