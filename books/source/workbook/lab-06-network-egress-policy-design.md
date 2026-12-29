# Lab 6: Network Egress Policy Design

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


**Maps to:** STAGE-04 · **Registry IDs:** LAB-006, CTRL-SBX-002, CTRL-SBX-003 · **Difficulty:** Intermediate

> All destinations and identities below are synthetic `.example` names. This is a design exercise on paper — you will not configure, probe, or scan any network.

## Scenario

Lab 5 hardened how Northbank sandbox tasks *run*; this lab decides what they may *reach*. In the case study, sandbox code reached internal services freely because egress defaulted to allow — the isolation zone had no policy at its boundary (TB-07). You are the network security engineer designing egress for the `report-generator` sandbox class, which renders monthly customer statement PDFs. It needs exactly four things: an internal package mirror, an internal artifacts service (read templates, write finished PDFs), internal DNS, and internal time sync. Everything else must be denied by default. Design the identity-aware allowlist (CTRL-SBX-002), give each task a workload identity so every log line attributes itself (CTRL-SBX-003), and write the canary tests that prove default-deny holds.

## Learning objectives

- Design a default-deny egress allowlist driven by task need, not convenience.
- Key policy on *workload identity* rather than network address, and explain why that makes logs attributable.
- Write a policy table an implementer could execute directly.
- Design canary negative tests and the telemetry proving deny decisions are logged and alertable.

## Prerequisites

- Vocabulary: *egress allowlist* — a default-deny outbound policy listing the destinations a workload may reach; *workload identity* — a cryptographic identity assigned to a service or task, enabling per-workload authentication and attribution; *identity-aware proxy* — the enforcement point matching each connection against policy keyed on the caller's identity. [REF-001]
- Lab 5 recommended.

## Required synthetic files and fixtures

**Fixture 1 — `report-generator.task-needs.example.md`** (synthetic):

```markdown
# Sandbox class: report-generator — declared task needs (SYNTHETIC)
Purpose: render monthly customer statement PDFs from templates.
1. Install approved Python packages ONLY from internal mirror
   pypi-mirror.northbank.example (HTTPS 443). Direct internet PyPI is forbidden.
2. Fetch templates: artifacts.northbank.example (443), /templates/*.
3. Upload PDFs:   artifacts.northbank.example (443), /reports/<task-id>/.
4. Resolve names via resolver.internal.northbank.example:53.
5. Time sync via time.northbank.example:123 (NTP).
Nothing else. No databases, no admin services, no generic internet.
Tasks run ≤ 15 minutes, one batch each.
```

**Fixture 2 — identity scheme:** tasks receive identity `sbx:report-generator:<task-id>`; the proxy verifies it before evaluating rules.

## Instructions

1. Convert each declared need into one or more rules. Decide whether the artifacts service needs separate path-scoped rules for read and write, and justify.
2. Write the policy table: Rule ID | Workload identity | Destination | Proto/Port | Action | Justification | Owner | Review trigger. Include an explicit final default-deny rule; mark DNS and NTP as operational necessities, not application needs — convenience rules are where scope creep enters.
3. Assign each rule a review trigger (task-pattern change, certificate rotation, quarterly); rules without review dates rot into implicit allow-all.
4. Write the deny-handling design: what the proxy logs per denial (identity, task ID, destination, port, rule matched), where logs go, and the alert pattern for probing (repeated denies from one identity).
5. Write four canary negative tests: direct PyPI, an internal database host, an arbitrary internet site, and a second class's destination — each must be denied *and logged*.

## Expected observations

The policy converges to six rules: mirror, artifacts read, artifacts write, internal DNS, NTP, and default-deny-all. Workload identity makes every rule and log line attributable to a single task, so a compromised task cannot borrow another class's reach. Deny-repetition — three or more denies from one identity to one destination within ten minutes — is the alert pattern DETECT-005 describes for "repeated egress attempts after deny."

## Questions

1. Why key policy on workload identity instead of source IP address?
2. Why forbid direct internet PyPI when the mirror carries the same packages?
3. What does the explicit default-deny rule add if the proxy already "denies everything not matched"?
4. A canary denial produced *no log entry*. Is the control working? What do you investigate?

## Deliverables

- Policy table (six rows) complete in every column.
- Deny-handling design paragraph with the alert threshold.
- Canary test table: Test ID | Attempted destination | Expected result | Log assertion.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Rule derivation | Every need covered; nothing more | 4 |
| Table completeness | All columns filled; review triggers sensible | 5 |
| Default-deny and platform rules | Explicit final rule; DNS/NTP marked operational | 3 |
| Identity attribution | Identity wired to rules and logs | 3 |
| Deny handling and canary tests | Threshold defined; four tests with log assertions | 5 |
| **Total** | | **20** |

## Hints

1. The artifacts service is one hostname serving two needs — scope by path, not just host, so a compromised task cannot use its read right to write.
2. Ask of every rule: "if this class were compromised tomorrow, what could this rule let it do?" — then shrink until the answer is boring.
3. DNS is the classic leak valve: tasks that can query arbitrary names can still exfiltrate via lookups; restrict DNS to the internal resolver and monitor query volume.

## Solution

**Reasoning.** STAGE-04's defensive architecture routes *all* sandbox egress through an identity-aware allowlist proxy with default-deny (CTRL-SBX-002) and gives each task an attributable identity (CTRL-SBX-003). Identity beats IP because task addresses are ephemeral and shared, while identity is unique, verified, and present in both the enforcement decision and the log line [REF-001].

**Policy table (model answer):**

| Rule ID | Identity | Destination | Proto/Port | Action | Justification | Owner | Review |
|---|---|---|---|---|---|---|---|
| EG-01 | `sbx:report-generator:*` | pypi-mirror.northbank.example | TCP/443 | Allow | Approved installs only | platform-net | Mirror rename |
| EG-02 | `sbx:report-generator:*` | artifacts…/`/templates/*` | TCP/443 | Allow GET | Template fetch | platform-net | Service change |
| EG-03 | `sbx:report-generator:*` | artifacts…/`/reports/*` | TCP/443 | Allow PUT | Publish PDFs | platform-net | Path change |
| EG-04 | `sbx:report-generator:*` | resolver.internal.northbank.example | UDP+TCP/53 | Allow | Internal resolution only | platform-net | Quarterly |
| EG-05 | `sbx:report-generator:*` | time.northbank.example | UDP/123 | Allow | TLS clock sync | platform-net | Quarterly |
| EG-06 | `*` | * | * | **Deny** | Default-deny closing rule | platform-net | Quarterly |

**Why these choices.** Path-scoped EG-02/EG-03 separate read from write, so a compromised task cannot overwrite templates with its upload right. Direct PyPI stays forbidden because the mirror adds vetting and one audit choke point; an internet allow would make EG-06 meaningless. The explicit default-deny row documents intent and is what canaries assert against. Three or more denials from one identity to one destination within ten minutes raises a sandbox-probing alert (DETECT-005's shape); every denial logs identity, task ID, destination, port, rule matched.

**Canary tests:** C1 fetch `pypi.org` — deny + log; C2 connect `wh-a.northbank.example:1433` — deny + log; C3 fetch `cloud.example-cdn.example` — deny + log; C4 a canary mis-tagged `sbx:invoice-sync:*` attempts EG-02 — deny + log, proving cross-class isolation. This is CTRL-SBX-002's verification verbatim: egress negative tests from a canary sandbox all denied and logged.

**Answers.** Q1: IPs are ephemeral, shared, spoofable; identity is unique, verified, and carried into logs — attribution and least privilege depend on it. Q2: the mirror adds version pinning, scanning, and a single audit point; the internet endpoint offers none. Q3: documentation and testability — canaries assert against an explicit rule, and audits read intent. Q4: no — enforcement without logging is unobservable; investigate the logging path, pipeline, and whether the connection bypassed the proxy entirely (a worse finding).

## Common pitfalls

- Per-hostname rules only, letting the write path inherit the read right.
- "Temporary" broad rules for a broken build instead of fixing the build; they outlive their cause.
- Keying policy on source IP ranges, silently re-creating network-position trust.
- Testing only allows; an unlogged deny is an unmonitored boundary.

## Further challenges

1. Design the rules for `invoice-sync` and identify which would wrongly succeed if identities were not enforced cross-class.
2. Draft the proxy log schema and map each field to a SOC use.
3. Argue one build step through a general HTTP proxy versus a mirror-only rule.
