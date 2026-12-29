# Part 4: Sandbox Isolation and Egress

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


> **What you'll learn** — How to run untrusted code without giving it an address inside your enterprise: one-shot isolation, the nested-execution ban, egress allowlists, workload identity, resource limits, and the admission policy that enforces the rules. You will inspect a synthetic sandbox policy the way the repo's `sandbox-egress-validator` does, and meet DETECT-005 — the tripwire for isolation testing and escape attempts.

## Prerequisites

- Part 1's blast-radius concept: a sandbox exists to make the blast radius of arbitrary code equal to *one task*.
- Part 3's CTRL-API-004 idea of workload identity returns here in stronger form.
- Optional: the repository running locally (`npm install`), since this part references the `apps/sandbox-egress-validator` tool conceptually.

## Learning objectives

- Explain what a one-shot sandbox is and why freshness (no shared state) is a security property (CTRL-SBX-001).
- State the nested-execution ban and its rationale, plus the runtime hardening flags that accompany it.
- Design an egress allowlist with default-deny networking and identity-bound destinations (CTRL-SBX-002, boundary TB-07).
- Assign each sandbox task a distinct workload identity so egress and audit can attribute its actions (CTRL-SBX-003).
- Enforce resource limits (CTRL-SBX-004) and cluster admission policy for immutable images (CTRL-SBX-005), and verify all of it with negative tests.

## Concept

**What** is a sandbox in this series? A *one-shot sandbox* is an execution environment created fresh for a single task and destroyed afterward, with no shared state. AI agents and user features increasingly run generated or uploaded code; STAGE-04 names the failure when containment is theater: code executed in the sandbox ran *nested processes across the sandbox boundary* and *reached internal network services* — neither process containment nor egress control existed.

**Why** do both halves matter? Isolation without egress control is a locked room with a mail slot to the data center. The registry models this as trust boundary TB-07, "Sandbox egress boundary": *code executed in sandboxes must cross an explicit egress allowlist; default-deny networking is required.* Meanwhile egress control without process isolation is a guard at the gate of a building whose interior doors are all open — which is why CTRL-SBX-001 mandates fresh microVMs or hardened containers with no nested interpreters, read-only root, dropped capabilities, and seccomp profiles (system-call filters), per NIST SP 800-190's isolation guidance (REF-005).

**When** do sandboxes fail? When convenience flags survive from development into production: `nestedExecutionAllowed: true`, writable roots, `SYS_ADMIN`-style capabilities, "trusted internal network" shortcuts, and `egress: allow-all`. Each flag individually looks harmless; together they convert user code into an internal foothold (THREAT-004). That is why the controls push configuration out of human memory and into *policy*: CTRL-SBX-005 makes cluster admission control reject non-allowlisted images, privileged pods, and writable root filesystems, with exceptions requiring recorded approval — policy as code, checked at admission time, not at audit time.

**How** do you attribute what a sandbox did? Give every task its own *workload identity* — a cryptographic identity assigned to a service or task (CTRL-SBX-003). SPIFFE-style identities or platform-issued certificates propagate to the egress proxy and to logs, so the line "sandbox denied a connection to X" becomes "task `wh-etl-job-231` was denied X at 14:02." Add resource and runtime limits (CTRL-SBX-004 — CPU, memory, process count, network, wall clock) so even *legitimate* runaway tasks terminate instead of becoming incidents. The tools layering all this (Docker-style runtimes, gVisor-style user-space kernels) are references, not strategies — the strategy is default-deny plus verification (REF-019, REF-020).

## Worked example

The repository ships `apps/sandbox-egress-validator`, a linter that grades synthetic sandbox policies against these controls (its rules include EGRESS-001..004, RUNTIME-001..005, HEADER-001..002, RES-001, AUDIT-001). Here is an **inline synthetic policy** for a sandbox class that runs user-supplied analysis code:

```
 sandbox-policy-user-code-std.json   (synthetic — review draft)

 {
   "sandboxClass": "user-code-std",
   "egress": {
     "mode": "allowlist",
     "destinations": [
       { "host": "pypi-mirror.corp.example", "port": 443,
         "identityBound": true }
     ]
   },
   "runtime": {
     "nestedExecutionAllowed": false,
     "readOnlyRoot": true,
     "capabilities": [],
     "seccompProfile": "runtime/default",
     "trustedInternalNetwork": false
   },
   "resources": { "cpuLimit": "1", "memoryMb": 512,
                  "maxDurationSeconds": 300 },
   "headerTrust": {
     "acceptedForwardedHeaders": ["x-request-id"],
     "requireSignedHeaders": true,
     "identityBinding": "workload"
   },
   "audit": { "enabled": true, "correlationIds": true }
 }
```

Walking the fields the way the validator does:

- **Egress**: `allowlist` mode with one identity-bound destination — the package mirror. Everything else is denied by default (CTRL-SBX-002, TB-07). `identityBound: true` means the allowlist entry is checked against the task's workload identity, not just the destination name (CTRL-SBX-003).
- **Runtime**: nested execution banned, read-only root, zero capabilities, a seccomp profile, and no "trusted internal network" shortcut (CTRL-SBX-001). The nested-execution ban matters because user code that can spawn another interpreter has effectively escaped its resource and language-level limits.
- **Resources**: one CPU, 512 MB, five minutes wall clock — a breach kills the task and raises an event (CTRL-SBX-004).
- **Header trust**: only signed forwarding headers accepted, identity bound to the workload — so a sandbox cannot *claim* to be someone else by writing a header (this closes the spoofable-header pattern the case study meets again in STAGE-12).
- **Audit**: enabled with correlation IDs, so every decision joins the SOC pipeline.

The topology this policy enforces:

```
   user task "wh-etl-job-231"  (workload identity: sbx://user-code-std/job-231)
        |
        v
 +---------------------------+        allowlist check (CTRL-SBX-002)
 |  ONE-SHOT SANDBOX         |        dest pypi-mirror.corp.example:443 -> ALLOW
 |  fresh microVM/container  |  egress proxy    dest metrics.internal.example -> DENY
 |  - no nested execution    |<---------->  every decision logged with workload identity
 |  - read-only root         |        |      (TELEM-006: sandbox egress events)
 |  - no capabilities        |        v
 |  - seccomp profile        |   +---------------------+
 +---------------------------+   |  INTERNAL NETWORKS  |
        |  TB-07: the only       |   |  app zone, data     |
        |  crossing is through   |   |  zone, ...          |
        |  the proxy; default    |   +---------------------+
        |  deny everything else  |
        v
   TELEM-005 (execution metadata: process, nested_execution flag)
   TELEM-006 (egress: destination, allowed, bytes_out)
        |
        v
   DETECT-005: nested execution OR >=3 denied egress retries to the
   same destination within 10 minutes -> alert
```

Verification closes the loop — the controls' own tests: the isolation suite blocks nested-execution attempts; egress negative tests from a canary sandbox are all denied *and logged*; egress log entries carry the sandbox task identity; a limit-breach test terminates execution and raises an event; and a privileged-pod fixture is rejected by admission policy (CTRL-SBX-005). A sandbox you have not negatively tested is a hypothesis, not a control.

## Practice exercises

1. **Break the draft, then fix it.** Rewrite the policy above as the "legacy" variant a team might ship in a hurry (nested execution allowed, writable root, `SYS_ADMIN` capability, `egress: allow-all`, audit disabled). List, field by field, which validator rule and which CTRL-SBX control each violation trips — then diff it back to the hardened version.
2. **Write the allowlist.** Your sandbox class must fetch packages and reach one synthetic internal API (`analysis-api.corp.example:8443`). Write the `egress` block, decide for each destination whether `identityBound` should be true, and justify each decision in one line.
3. **Design DETECT-005's threshold.** The detection fires on three denied egress attempts to the same destination within 10 minutes. Argue for a stricter and a looser threshold in your environment: what legitimate behavior could false-alarm, and what slow exfiltration could slip under the threshold?

## Expected outcomes

You can specify a one-shot sandbox as policy-as-code — isolation flags, egress allowlist, workload identity, resource limits, signed header trust, audit — and name the control behind each field. You can explain why nested execution and "trusted internal network" shortcuts quietly void the rest of the design, and why admission policy (CTRL-SBX-005) must enforce the configuration at deployment time. Finally, you can state the verification tests that separate a real sandbox from a hopeful one, and describe what DETECT-005 watches in TELEM-005/006.

## Knowledge check

1. Why must a sandbox be "one-shot" rather than a shared long-lived environment?

   **Answer:** Fresh-per-task execution means no shared state: leftover files, cached credentials, or background processes from one task cannot influence or be reached by another. Reuse converts a sandbox into shared infrastructure — precisely the state STAGE-04's escape exploits.

2. What two boundary failures define STAGE-04, and which controls address each?

   **Answer:** Nested process execution across the sandbox boundary (process containment — CTRL-SBX-001: no nested interpreters, read-only root, dropped capabilities, seccomp) and uncontrolled network reach into internal services (egress — CTRL-SBX-002: identity-aware default-deny allowlist proxy at TB-07).

3. What does `identityBinding: "workload"` with `requireSignedHeaders: true` prevent?

   **Answer:** A sandbox task cannot assert another identity by writing forwarding headers; only cryptographically signed headers tied to the task's workload identity are accepted, so attribution in egress logs and audit is trustworthy (CTRL-SBX-003).

4. What pattern does DETECT-005 match across TELEM-005 and TELEM-006?

   **Answer:** Either a nested-execution flag on a sandbox execution, or three or more denied egress attempts to the same destination within ten minutes — repeated retries after deny indicate isolation probing or escape attempts.

## Summary

- One-shot isolation (CTRL-SBX-001): fresh hardened container or microVM per task — no nested interpreters, read-only root, no capabilities, seccomp profile; freshness is the security property.
- Egress is a boundary, not a courtesy: default-deny allowlist proxy (CTRL-SBX-002) at TB-07, with destinations identity-bound to the task's workload identity (CTRL-SBX-003).
- Limits contain failure: CPU, memory, process, network, and wall-clock quotas that kill and alert on breach (CTRL-SBX-004); admission policy rejects privileged pods, writable roots, and unsigned images before they run (CTRL-SBX-005).
- Verification is part of the control: negative egress tests, nested-execution blocks, identity-carrying egress logs, limit-breach tests.
- DETECT-005 turns TELEM-005/006 into an escape-attempt alarm: nested execution or repeated denied retries are signal, not noise.

## What's next

Part 5 follows the data the sandbox could not reach: caches, search clusters, the sessions inside them, and the secrets hiding in configuration.

## References

- [REF-005] NIST SP 800-190: Application Container Security Guide — NIST
- [REF-020] gVisor: Application Kernel for Containers — Google / gVisor project
- [REF-019] Docker Engine Security — Docker
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
