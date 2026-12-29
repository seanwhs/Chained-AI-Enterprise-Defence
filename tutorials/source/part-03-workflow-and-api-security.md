# Part 3: Workflow and API Security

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


> **What you'll learn** — Why a workflow's *name* is not its identity, how clone-and-rename attacks bend business logic, and what immutable versioning and execution provenance do about it. Then the API side: why an exposed documentation endpoint is a map handed to strangers, and how inventory plus gateway policy turns "unknown routes" into "denied routes." Covers STAGE-02 and STAGE-03, controls CTRL-ORCH-001..003 and CTRL-API-001..004, detections DETECT-003/004.

## Prerequisites

- Part 1's chain model and Part 2's lesson that inherited trust is dangerous: here, a *session* inherits a workflow's permissions, and a *gateway* inherits an API's policies.
- Ability to read small JSON event records — all fixtures in this part are synthetic.

## Learning objectives

- Explain why workflow identity must be immutable and version-bound (CTRL-ORCH-001/002), not name-bound.
- Describe execution provenance: version hash, approver, initiator — and why authorization checks the version, not the label.
- Maintain an API inventory and enforce gateway policy on every registered route (CTRL-API-002), with documentation endpoints disabled in production (CTRL-API-001).
- Read workflow audit telemetry (TELEM-003) and gateway logs (TELEM-004) through detections DETECT-003 and DETECT-004.
- Require workload authentication for service-to-service calls (CTRL-API-004) instead of anonymous internal trust.

## Concept

**What** broke in STAGE-02? The registry's stage summary: workflows were cloned and renamed, and the platform executed the modified copies *as if they were the trusted originals* because workflow identity was mutable and change control was advisory, not enforced. The threat (THREAT-002) is *unauthorized workflow modification* — silently altering business logic under inherited permissions. In plain terms: the orchestration platform asked "what is this workflow called?" when it should have asked "which exact, signed version of this workflow is this?"

**Why** does that matter so much? Workflows are business logic with privileges — payments, provisioning, data transfers. If identity is a mutable name, then "approve-payment-v2" executed yesterday can quietly become a different artifact tomorrow, still wearing the same name and the same inherited permissions. The fix is *provenance* — the verifiable history of an artifact: who created, changed, approved, and executed it. CTRL-ORCH-001 treats workflow definitions as signed, versioned artifacts where production changes require approval and produce immutable new versions. CTRL-ORCH-002 binds execution authorization to the specific immutable version and records who changed, approved, and executed it — authorization checks the *version hash*, not the name. CTRL-ORCH-003 adds drift monitoring: nightly reconciliation of deployed definitions against the approved registry, with real-time alerts on any clone, rename, or delete.

**When** does STAGE-03 happen? The moment a framework ships with developer conveniences switched on. The stage summary: an unauthenticated `openapi.json` endpoint hands the attacker a complete map of the internal API — routes, parameters, role names, operational hints — so reconnaissance that would take weeks of probing becomes a single HTTP GET (THREAT-003, *API map disclosure*). Documentation endpoints are build artifacts; in production they are information disclosure. OWASP classifies the family as A05:2021 Security Misconfiguration (REF-007), and OWASP API Security Top 10 (2023) names the root cause API9:2023 Improper Inventory Management (REF-008): you cannot protect routes you never inventoried.

**How** do you defend this layer? Three moves. First, *inventory* — CTRL-API-002 maintains a complete API catalog as code, with owners and environments, and the gateway denies unregistered routes; quarterly reconciliation drives unowned routes to zero. Second, *disable the docs* — CTRL-API-001 switches off or authenticates OpenAPI/Swagger UI endpoints per environment, blocks metadata paths at the gateway, and makes the release check fail if docs endpoints respond on a production build. Third, *scan continuously* — CTRL-API-003 crawls releases and surfaces for exposed documentation, verbose errors, topology hints, and credential material, with a canary fixture that must be caught in CI. Finally, CTRL-API-004 closes the internal shortcut: every service-to-service call needs a workload identity (mTLS — mutual TLS — or OAuth2 client credentials), never anonymous internal trust.

Notice the shared architecture between the two halves of this part. Workflow governance and API governance are the same discipline applied to different artifacts: *make identity immutable* (a signed version hash, a registered route), *make change visible* (audit events, gateway logs), *make drift loud* (reconciliation jobs, disclosure scans), and *make denial the default* (unapproved executions refused, unregistered routes dropped). A team that internalizes that pattern can govern the next artifact class — models, datasets, agent tool registrations — without learning a new theory.

## Worked example

Two synthetic fixtures, one workflow and one gateway.

**Fixture A — workflow audit events (TELEM-003 shape):**

```
 workflow-audit.jsonl  (synthetic)

 {"ts":"09:02:11","actor":"svc-deploy-bot","action":"update",
  "workflow_before":"invoice-sync v14","workflow_after":"invoice-sync v15",
  "approved":true}                          <- healthy: new immutable version
 {"ts":"09:14:37","actor":"auditor_temp","action":"clone",
  "workflow_before":"invoice-sync v15",
  "workflow_after":"invoice-sync v15 (copy)","approved":false}
 {"ts":"09:15:02","actor":"auditor_temp","action":"rename",
  "workflow_before":"invoice-sync v15 (copy)",
  "workflow_after":"invoice-sync v15","approved":false}
```

Read the chain: a clone, then a rename that *reuses the trusted name*. If authorization is name-based, the copy inherits everything. Under CTRL-ORCH-001 the rename of a production workflow is blocked outright without approval; under CTRL-ORCH-002 execution still refuses, because the runner checks the version hash recorded at approval time — and `invoice-sync v15 (copy)` has a different hash from any approved artifact. DETECT-003 (production workflow clone or rename) watches exactly these two events with `approved=false` in TELEM-003 and alerts immediately; CTRL-ORCH-003's nightly reconciliation catches any divergence that slipped through.

```
  APPROVED REGISTRY                      ORCHESTRATION PLATFORM
  (signed versions only)                 (runs *something* at 09:20)
  +------------------------+             +---------------------------+
  | invoice-sync v15       |             | request: "run invoice-sync"
  |  hash 9f2c... (signed) |  compare    |                           |
  |  approver: ops-lead    |<----------->| candidate hash: 41aa...   |
  |  owner: finance-eng    |  hash,not   |                     MISMATCH
  +------------------------+   name      | => REFUSE execution       |
        ^        |                         | => alert (DETECT-003)     |
        |        | nightly reconcile       | => provenance recorded:   |
        |        v                         |    who/what/which version |
  +------------------------+              +---------------------------+
  | CTRL-ORCH-003 drift    |
  | report -> owner        |
  +------------------------+
```

**Fixture B — gateway access logs (TELEM-004 shape):**

```
 gateway-log.jsonl  (synthetic, production)

 {"path":"/api/v1/invoices","authenticated":true,"status":200}
 {"path":"/openapi.json","authenticated":false,"status":200}   <- should be 404/401
 {"path":"/swagger/ui","authenticated":false,"status":200}     <- should be 404/401
 {"path":"/api/v2/_internal/roles","authenticated":false,"status":200}
```

Three 200s where there should be denials: the internal API is publishing its own map. Defenses stack: the framework flag that disables docs in production (CTRL-API-001), the gateway rule denying unregistered metadata paths (CTRL-API-002), and DETECT-004, which alerts on any *successful* fetch of documentation endpoints in production — its hypothesis says any such fetch signals misconfiguration and reconnaissance. CTRL-API-003's scanner would also flag the verbose `_internal/roles` route during release checks. And if other internal services call this API, CTRL-API-004 means each caller presents its own workload credential; an anonymous internal call must fail in staging.

## Practice exercises

1. **Name versus hash.** Using fixture A, explain in three sentences why checking the workflow *name* at execution time fails, then write the two-line authorization rule that fixes it. Which control does your rule implement, and which detection would have fired first?
2. **Inventory from logs.** From fixture B (plus any route you saw), build a mini API inventory table: route, owner, environment, authentication required, registered in gateway (yes/no). Mark every route that would be denied under CTRL-API-002's "deny unregistered routes" policy.
3. **Release gate.** Design a release check for CTRL-API-001: given a production build, list the endpoint patterns it should probe (paper exercise — synthetic hosts only, e.g. `api.corp.example`), the responses that pass, and the responses that fail the release.

## Expected outcomes

You can articulate why workflow authorization must bind to immutable version hashes with recorded provenance, and why "advisory" change control is no change control. You can describe the three API defenses — inventory, docs disabled, continuous disclosure scanning — and explain how a gateway turning unknown routes into denials shrinks the attack surface. You can also read TELEM-003/TELEM-004 records and state which detection fires on which event, turning raw logs into chain-link tripwires.

## Knowledge check

1. In STAGE-02, why did the modified workflow copy execute as if trusted?

   **Answer:** Because workflow identity was mutable (name-based) and change control was advisory rather than enforced. The clone-and-rename made a modified artifact wear the trusted original's name and inherited permissions, and the platform authorized by name. CTRL-ORCH-001/002 fix this with signed immutable versions and version-hash authorization.

2. What does execution provenance record under CTRL-ORCH-002?

   **Answer:** The version hash, the approver identity, and the initiator of the execution — so every production run can be tied in audit to one approved immutable version.

3. Which OWASP items map to the documentation-exposure failure, and what is the registry's root-cause framing?

   **Answer:** A05:2021 Security Misconfiguration (OWASP Top 10:2021) for the misconfigured default, and API9:2023 Improper Inventory Management (OWASP API Security Top 10:2023) for the root cause — routes without inventory and ownership cannot be protected or denied.

4. What does DETECT-004 alert on, and why treat even a single success as significant?

   **Answer:** Any successful fetch of documentation endpoints in production (TELEM-004). Its hypothesis: such a fetch signals both a misconfiguration and active reconnaissance — the map is gone even if the fetcher was harmless.

## Summary

- Workflow identity must be an immutable, signed version — never a mutable name; execution authorization checks the version hash with recorded provenance (CTRL-ORCH-001/002), and drift monitoring reconciles deployed reality against the registry (CTRL-ORCH-003).
- Clone-and-rename is the signature move of STAGE-02; DETECT-003 alerts on unapproved clone/rename events in TELEM-003.
- Documentation endpoints are build artifacts: disabled or authenticated in production (CTRL-API-001) and blocked at the gateway (CTRL-API-002), with scanning (CTRL-API-003) catching what slips through (DETECT-004).
- Inventory first, then policy: an API catalog with owners and deny-by-default gateway routing turns unknown routes into denied routes.
- Service-to-service calls carry workload identities — mTLS or OAuth2 client credentials — never anonymous internal trust (CTRL-API-004).

## What's next

Part 4 goes inside the sandbox: one-shot isolation, the nested-execution ban, egress allowlists, workload identity, and the admission policy that enforces all of it.

## References

- [REF-008] OWASP API Security Top 10 (2023) — OWASP Foundation
- [REF-007] OWASP Top 10:2021 — OWASP Foundation
- [REF-013] CIS Critical Security Controls, Version 8 — Center for Internet Security
