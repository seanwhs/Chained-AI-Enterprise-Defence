# Chapter 6: Sandbox Architecture and Network Isolation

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


> **In this chapter** — A sandbox exists to run code you do not trust, safely. That promise only holds if the sandbox is genuinely one-shot, cannot spawn processes across its boundary, cannot talk to networks you did not allow, and is verifiably isolated — not just labeled "isolated." In the case study, the label was there and the reality was not. This chapter shows how to make the promise true and how to prove it with tests.

## Learning objectives

- Architect one-shot isolated execution: fresh microVM or hardened container per task, no nested interpreters, read-only root, dropped capabilities, seccomp profiles (CTRL-SBX-001).
- Assign a distinct workload identity to every sandbox task (CTRL-SBX-003) so network policy and audit can attribute its actions.
- Enforce a default-deny, identity-aware egress allowlist (CTRL-SBX-002) across the sandbox egress boundary TB-07.
- Apply CPU, memory, process, network, and wall-clock limits (CTRL-SBX-004).
- Enforce admission policy: only allowlisted, signed, immutable images with no privileged mode or writable roots (CTRL-SBX-005).
- Verify isolation continuously with negative tests and DETECT-005 telemetry.

## Key concepts and terminology

| Term | Working definition |
| --- | --- |
| One-shot sandbox | An execution environment created fresh for a single task and destroyed afterward, with no shared state. |
| microVM | A minimal virtual machine with a tiny attack surface, providing hardware-level isolation between tasks. |
| seccomp profile | A Linux kernel filter restricting which system calls a process may make; part of least-functionality hardening. |
| Dropped capabilities | Removing Linux capability bits (for example, mounting, raw networking) that a workload does not need. |
| Read-only root filesystem | The container's root volume is immutable at runtime; writes go to explicit, scoped scratch areas only. |
| Egress allowlist | A default-deny outbound policy listing the destinations a workload may reach. |
| Workload identity | A cryptographic identity assigned to a service or task (for example, SPIFFE-style), enabling per-workload authentication and authorization. |
| Admission control | A cluster policy gate that rejects workloads violating allowlisted-image, privilege, and filesystem rules before they start. |
| Nested execution | Running an interpreter or process from inside the sandbox that spawns further processes — the pattern STAGE-04 abused to cross the sandbox boundary. |

## Why it matters

Fact: in STAGE-04, code executed in the sandbox ran nested Python processes across the sandbox boundary and reached internal network services — proving the isolation zone had neither process containment nor egress control. The registry's impact statement is blunt: user-supplied code became a foothold inside the internal network, shared infrastructure was contaminated, and customers lost the isolation guarantee they believed they had.

Sandboxes are where the enterprise's trust model meets code it does not control: user uploads, AI agent code execution, third-party analysis jobs. If egress is default-allow, the sandbox is not an isolation zone — it is a *launch pad* with a friendly name. If tasks share identities, you cannot tell which execution touched what, so both network ACLs (access control lists) and audit lose their meaning. And if isolation is never tested, every claim about it is marketing.

The frameworks anchor this firmly: NIST SP 800-190 (Application Container Security Guide) provides the isolation and least-functionality guidance mapped to CTRL-SBX-001, and MITRE ATT&CK's T1611 (Escape to Host) is the technique family these controls aim to prevent.

## When these controls apply

- **Everywhere untrusted code runs**: user-submitted scripts, AI agent tool execution, data-science jobs, document-processing pipelines, third-party plugins.
- **Whenever a sandbox can reach a network**: the moment a sandbox shares a subnet with internal services, egress policy becomes a trust boundary (TB-07).
- **In multi-tenant platforms**: one-shot semantics and per-task identity are what make tenant separation honest.
- **When adding AI agents**: agent-driven code execution inherits every sandbox requirement — and adds the agent-to-tool boundary discussed in Chapter 10 (TB-06).

## How to implement

### The one-shot sandbox architecture

```text
  TASK SUBMISSION (app.corp.example)
        |  1. admission check (CTRL-SBX-005):
        |     allowlisted + signed image? privileged? writable root?
        |        | pass                   | reject
        v        v                         v
 +------------------------------------------------------------+
 | ISOLATION ZONE: one-shot microVM  "sandbox-run-7"          |
 |  - fresh VM/container per task; destroyed afterward        |
 |  - read-only root; scratch volume only                     |
 |  - capabilities dropped; seccomp profile applied           |
 |  - NO nested interpreters (policy + runtime enforcement)   |
 |  - workload identity: sbx-task-7identity (CTRL-SBX-003)    |
 |  - limits: CPU / memory / processes / wall-clock (004)     |
 +------------------------------------------------------------+
        |  2. ALL egress -> identity-aware proxy  [TB-07]
        v
 +------------------------------------------------------------+
 | EGRESS ALLOWLIST PROXY (CTRL-SBX-002)                      |
 |   allow: pypi-mirror.packages.example.internal             |
 |          api.corp.example (scoped path, this task only)    |
 |   deny:  everything else (default-deny)                    |
 |   log:   every allow/deny with task identity -> SOC        |
 +------------------------------------------------------------+
        |                                   |
        v                                   v
  APPROVED DESTINATIONS          DENIED (logged as TELEM-006;
  (TELEM-005 execution metadata)  DETECT-005 watches retries)
```

### One-shot, hardened execution (CTRL-SBX-001)

Build a single execution template and make it mandatory:

- **Fresh environment per task**: a new microVM or hardened container for every execution, destroyed afterward. No task inherits state, sockets, or files from a predecessor — "one-shot" means no shared state, full stop.
- **No nested interpreters**: the runtime policy blocks spawning further interpreters or nested processes from inside the sandbox. This is STAGE-04's core abuse, and the registry's verification for CTRL-SBX-001 is an isolation test suite that blocks nested execution attempts.
- **Read-only root** with writes confined to a scoped scratch volume.
- **Dropped capabilities and seccomp profiles** so the task's kernel reach is minimal (NIST SP 800-190's least-functionality principle).
- **Immutable runtime images only** — no `pip install into the live runtime`, no hot-patching the sandbox image.

### Give every task an identity (CTRL-SBX-003)

Anonymous workloads cannot be governed. Issue each sandbox task a distinct workload identity — a SPIFFE-style identity or platform-issued certificate — and propagate it to the egress proxy and the logs. The payoff is attribution: egress log entries carry the sandbox task identity (the registry's verification), so "something called the internal API" becomes "task sbx-run-7 called the internal API," and network ACLs can distinguish tasks from each other.

### Default-deny egress (CTRL-SBX-002)

Route all sandbox egress through an identity-aware allowlist proxy. Policy lives per sandbox class: a data-analysis sandbox may reach a package mirror; it has no reason to reach `wh-a.sql.example` or the cache at `cache-01.data.example.internal`. Operationalize it with:

- **Canary tests that verify deny**: scheduled negative tests from a canary sandbox must all be denied and logged — the registry's verification for this control.
- **Egress logs joined to the SOC pipeline** (TELEM-006), where repeated denied attempts are themselves a signal (DETECT-005: nested execution or denied-egress retries indicate isolation testing or escape attempts).

### Limits and admission policy (CTRL-SBX-004, CTRL-SBX-005)

- **Resource and runtime limits**: CPU, memory, process count, network bandwidth, and wall-clock time per execution, enforced as per-class quotas in the scheduler. Verification per the registry: a limit-breach test terminates the execution and raises an event. Limits contain not only adversaries but also runaway jobs and accidental forks.
- **Admission policy**: an admission controller rejects non-allowlisted images, privileged pods, and writable root filesystems for sandbox workloads. Images are verified by signature; exceptions require recorded approval with an expiry. Verification: a privileged-pod fixture is rejected by admission policy.

### Verify isolation like you verify backups

Isolation claims decay silently as platforms evolve, so verification is a scheduled test suite, not a one-time review: nested-execution attempts are blocked (CTRL-SBX-001's suite), egress negative tests from a canary sandbox are denied and logged (CTRL-SBX-002), limit-breach tests terminate and alert (CTRL-SBX-004), and privileged-pod and unsigned-image fixtures are rejected (CTRL-SBX-005). The labs LAB-005 ("Sandbox isolation review") and LAB-006 ("Network egress policy design") are structured versions of exactly this exercise.

## Case-study connection

STAGE-04 is the registry's cautionary tale: root causes map one-to-one onto the controls above — nested execution and shared kernel primitives versus CTRL-SBX-001; default-allow egress versus CTRL-SBX-002; no workload identity versus CTRL-SBX-003; and isolation claims never verified versus the negative-test suite, backed by DETECT-005 watching TELEM-005/006. The asset at stake is ASSET-004 (sandbox execution context — code, environment variables, mounted secrets), and the boundary is TB-07, where the registry states plainly that default-deny networking is *required*. The MITRE ATT&CK framing (T1611, Escape to Host) is defensive: these controls exist so that escape attempts fail loudly and are logged. The same isolation discipline carries into AI chapters: agent code execution and MCP tool sandboxes (Chapter 10) inherit every control in this chapter, and CTRL-API-004 extends workload identity to whatever the sandbox legitimately calls.

## Pitfall Trap Lab 6.1: The Nested Interpreter Trap

*Conceptual scenario.* A platform team builds a code-execution service. The container is nicely hardened: non-root user, read-only root, modest memory limits. Review passes. Weeks later, an audit question — "can a task run arbitrary child processes?" — uncovers the gap: the sandbox's own runtime supports launching nested interpreter sessions as a debugging feature, and the network allows it because egress is default-allow. The hardening story and the actual containment story were different documents.

*What reviewers miss.* Isolation reviews tend to check the container's *configuration* (flags, limits, users) and skip the *behavior* the platform itself enables. A debugging or REPL (read–eval–print loop) affordance is legitimate tooling that quietly defeats the one-shot model, because containment was never tested as an adversarial question — "what can this task cause to run?" — only as a configuration checklist.

*The defensive fix:*

- Treat nested execution as a policy violation: the execution template and admission policy block spawning further interpreters, and the verification suite includes a nested-execution attempt that must fail (CTRL-SBX-001's own test).
- Remove or hard-gate debugging affordances in sandbox images; if a REPL is needed for support, it runs in a separate, stricter class.
- Pair process containment with egress default-deny (CTRL-SBX-002), so even unexpected child processes cannot reach internal services — and denied retries surface as DETECT-005 events.
- Schedule the negative tests: containment that is not continuously verified is a configuration, not a control.

## Common mistakes

- **"Isolated" as a label, not a property** — the sandbox shares the office network and everyone hopes for the best.
- **Default-allow egress** with a note that "we will tighten it later"; later is STAGE-04.
- **Shared task identities**, so every execution looks like every other and ACLs cannot do their job.
- **Writable runtimes and hot-installed packages**, which blur what code the sandbox is even running.
- **No admission policy**, so any developer can run a privileged image on the sandbox cluster.
- **Verification by documentation**: the isolation guarantees live in a slide deck and are never re-tested after platform upgrades.

## Defensive checklist

- [ ] Every untrusted execution runs in a fresh microVM or hardened container, destroyed after the task.
- [ ] Nested interpreter and nested-process execution is blocked by policy and by the runtime template.
- [ ] Root filesystem is read-only; writes go to scoped scratch volumes only.
- [ ] Capabilities dropped and seccomp profiles applied per execution class (NIST SP 800-190 baseline).
- [ ] Each sandbox task carries a distinct workload identity, propagated to proxy and logs (CTRL-SBX-003).
- [ ] All egress traverses an identity-aware allowlist proxy; everything else is default-deny (CTRL-SBX-002, TB-07).
- [ ] CPU, memory, process, network, and wall-clock limits enforced per class with breach alerts (CTRL-SBX-004).
- [ ] Admission policy rejects unsigned images, privileged pods, and writable roots (CTRL-SBX-005).
- [ ] Canary sandbox negative tests (nested execution, denied egress) run on schedule and are logged.
- [ ] Egress logs (TELEM-006) and execution metadata (TELEM-005) stream to the SOC; DETECT-005 is enabled.
- [ ] Isolation verification suite runs after every platform upgrade.

## Knowledge checks

1. What two capabilities did STAGE-04's sandbox lack, and what did each enable?
   **Answer:** Process containment (nested interpreters could spawn across the boundary) and egress control (default-allow networking let the sandbox reach internal services). Together they turned user-supplied code into an internal network foothold.

2. Why does a per-task workload identity matter if the network already has ACLs?
   **Answer:** ACLs keyed to shared or anonymous sandboxes cannot distinguish tasks, so policy is coarse and audit cannot attribute actions. A distinct identity per task makes egress rules, network policy, and logs all attributable to a specific execution (CTRL-SBX-003).

3. What is the verification test for CTRL-SBX-002 (egress allowlist proxy)?
   **Answer:** Egress negative tests from a canary sandbox are all denied and logged — default-deny is proven by attempting the forbidden connections on schedule, not by reading the policy.

4. Name three things a sandbox admission policy must reject, per CTRL-SBX-005.
   **Answer:** Non-allowlisted (unsigned) images, privileged pods, and writable root filesystems for sandbox workloads — with exceptions only under recorded approval.

5. What does DETECT-005 look for in sandbox telemetry, and why are *repeated* denials a signal?
   **Answer:** Nested execution attempts and denied-egress retries. Isolated, denied egress is usually a bug; repeated retries after deny indicate isolation testing or escape attempts, and deserve SOC attention.

## Chapter summary

- Sandboxes earn the name only with one-shot semantics: fresh per task, no shared state, destroyed afterward (CTRL-SBX-001, per NIST SP 800-190).
- The egress boundary TB-07 must be default-deny and identity-aware; a sandbox with open networking is a launch pad (CTRL-SBX-002).
- Per-task workload identity makes network policy, egress rules, and audit attributable (CTRL-SBX-003) — the foundation for AI tool boundaries later in the book.
- Limits and admission policy contain both adversaries and accidents (CTRL-SBX-004, CTRL-SBX-005).
- Isolation is a test suite, not a slide: nested-execution, deny, breach, and admission fixtures must run continuously, with DETECT-005 watching the telemetry.

### References and further reading

- [REF-005] NIST SP 800-190: Application Container Security Guide — NIST
- [REF-020] gVisor: Application Kernel for Containers — Google / gVisor project
- [REF-019] Docker Engine Security — Docker
- [REF-011] MITRE ATT&CK Knowledge Base — MITRE
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
