# Chapter 18: Zero Trust Enterprise Architecture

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


> **In this chapter** — The twelve-stage chain worked because of one shared flaw: things trusted each other because of *where they were*, not *who they were*. Zero trust, as framed by NIST SP 800-207 [REF-001], replaces location-based implicit trust with per-request, policy-driven verification. This chapter maps those ideas onto the registry's eight trust boundaries (TB-01..TB-08) and shows a maturity path from "as-found" to a zero-trust target — plus how to spot zero-trust theater.

## Learning objectives

- State the core zero-trust tenets from NIST SP 800-207 in plain language [REF-001].
- Explain the policy decision point (PDP) / policy enforcement point (PEP) split and map it to CTRL-ZT-001/002.
- Describe all eight registry trust boundaries and what crosses each one.
- Explain per-request verification: which signals are evaluated and why network position is not one of them.
- Build a maturity roadmap using registry presets PRESET-001..004.
- Recognize and correct "zero-trust theater" — the failure mode where the label exists but the architecture does not.

## Key concepts and terminology

- **Zero trust** — per the registry glossary, "an architecture posture in which no request is trusted for reasons of network position; every access is verified per session."
- **PDP (Policy Decision Point)** — the component that decides, per request, whether access is allowed, using identity, device, workload, and context signals.
- **PEP (Policy Enforcement Point)** — the component that *applies* that decision at a boundary (gateway, service mesh sidecar, broker).
- **PIP (Policy Information Point)** — a source of context the PDP consults, such as an identity provider or device posture service.
- **Trust boundary** — a line where trust changes and must be re-established; the registry defines eight, TB-01..TB-08.
- **Segmentation** — dividing the enterprise into zones with default-deny crossing policies between them (CTRL-ZT-001).
- **Implicit trust** — trust inherited from network position ("it's inside the firewall, so it's fine"). The thing zero trust removes.
- **Blast radius** — "the set of systems, data, and users affected when a given control fails" (registry glossary); segmentation exists to cap it.

## Why it matters

Look at what actually failed in the case study and you will find inherited trust at every step. In STAGE-01, one forged session was "then trusted by every downstream system." In STAGE-05, internal services were assumed unreachable from outside until boundary drift exposed them. In STAGE-09 and STAGE-10, four warehouses were one flat trust fabric — a query on one server executed with authority on another. In STAGE-12, a spoofable `ApplicationName` header *was* the identity check at the partner boundary. None of these required exotic attacks; they required one system to believe another without verifying.

NIST SP 800-207's answer [REF-001] is structural: no implicit trust by network location; access is granted per request, by policy, based on verifiable signals; the resource decides nothing on its own. The registry operationalizes this in two controls: **CTRL-ZT-001** (zero-trust segmentation — zones with default-deny crossing policies, drift monitoring, verified by "zone-crossing negative tests denied per policy matrix") and **CTRL-ZT-002** (continuous verification policy engine — evaluate identity, device, workload, and context at each request; "no inherited trust from network position," verified by "policy simulation shows per-request evaluation on synthetic traffic").

## When these controls apply

CTRL-ZT-001 is mapped in the registry to STAGE-03, STAGE-05, STAGE-09, STAGE-10, and STAGE-12 — the stages where crossing an uncontrolled boundary is the whole story. CTRL-ZT-002 maps to STAGE-01 and STAGE-08 — where a single decision (a session, a credential) was inherited far beyond its context.

Zero-trust thinking applies whenever a request crosses a trust boundary — which is always. In AI-native enterprises it becomes *more* important, not less: agents (TB-06) and sandboxes (TB-07) generate enormous volumes of machine-to-machine requests, and per-request verification is the only affordable way to keep them scoped.

## How to implement

### 18.1 The eight boundaries and their enforcement points

The registry's trust boundaries define the segmentation map. Each one gets a PEP and a default-deny crossing policy:

```
                 ZERO-TRUST SEGMENTATION MAP (CTRL-ZT-001)

   [ Internet ]  (untrusted networks)
        │
        ▼  ◆ PEP TB-01  Internet → edge        WAF + API gateway policy
   [ Edge services zone ]
        │
        ▼  ◆ PEP TB-02  Edge → identity        SAML federation, strict
   [ Identity zone ]                           validation, phishing-resistant MFA
        │
        ▼  ◆ PEP TB-03  Identity → application per-application authorization;
   [ Application zone ]                        sessions never inherit authority
        │
        ▼  ◆ PEP TB-04  Application → data     service identity + network ACLs
   [ Data zone: cache, search, config ]
        │
        ▼  ◆ PEP TB-05  Cross-warehouse trust  linked-server governance,
   [ Warehouse zone ]                          cataloged lateral flows only

   Boundary PEPs on side paths (same rules, different doors):
   ◆ TB-06  Agent → tool        MCP server authentication, tool scopes,
                                brokered short-TTL credentials (CTRL-MCP-001..003)
   ◆ TB-07  Sandbox egress      default-deny allowlist proxy, workload identity
                                (CTRL-SBX-001..003)
   ◆ TB-08  Partner → middleware cryptographic application identity,
                                never spoofable headers (CTRL-SP-001, CTRL-MID-001)
```

**Practical rule of thumb:** for each boundary, answer two questions. What legitimately crosses here? And what is the *technical* check that proves it should? In the case study, TB-08's answer to the second question was "a header string" — which is why STAGE-12 failed with a header.

### 18.2 Per-request verification: the PDP/PEP split

**What** gets evaluated on every request? CTRL-ZT-002 names the signal families: identity (who), device/workload (what is asking), and context (when, from where, for what purpose, at what sensitivity).

**Why** per request rather than per login? Because in the case study the damage happened *after* authentication: a valid-looking session crossed from identity through application into data zones without re-checks. Per-request evaluation caps the value of any single stolen credential — SIM-001 states the payoff: without controls, all systems trusting the identity provider are reachable; "with revocation and per-request verification, exposure collapses to the first application."

**When** does the PDP decide? At every boundary crossing: every gateway request (TB-01/04/08), every tool invocation (TB-06), every egress connection (TB-07), every linked-server query (TB-05).

**How** is it enforced? The PEPs. The registry's implementation note for CTRL-ZT-002: "Policy decision point integrated with gateways and service mesh; context signals from EDR/IdP." Central decisioning, distributed enforcement — exactly the SP 800-207 pattern [REF-001].

### 18.3 A maturity roadmap with the registry's presets

The resilience presets double as a zero-trust maturity ladder:

```
  PRESET-001          PRESET-002          PRESET-003            PRESET-004
  Baseline      ───▶  Identity first ───▶ Defense in      ───▶  Zero-trust
  (as-found)          CTRL-IAM-001..004   depth                 target
  no deployed         + CTRL-IAM-006      layered preventive    adds CTRL-ZT-001,
  controls            + CTRL-MON-001      + detective controls  CTRL-ZT-002, provenance,
  observable          identity zone       across zones (no      data governance,
  to attacker         hardened first      zero-trust policy)    IR + recovery (51 controls)
```

Use it honestly: run each preset in the resilience simulator, compare exposure scores, and let the *delta* justify the next investment. PRESET-002 typically shows the biggest single improvement — identity is the root of trust — while the PRESET-003 → PRESET-004 delta demonstrates why policy (CTRL-ZT-002) adds something that more perimeter gear cannot.

### 18.4 Verification: negative tests, not slideware

CTRL-ZT-001's verification line is the antidote to theater: *"Zone-crossing negative tests denied per policy matrix."* For each boundary, maintain a policy matrix (who/what may cross, with which signals) and continuously run the negative test — a request that should not cross must be denied and logged. If your zero-trust program has never *denied* anything in production, it is decoration.

## Case-study connection

- **STAGE-01:** sessions inherited trust across TB-02/TB-03; CTRL-ZT-002's per-request evaluation and CTRL-IAM-004 revocation cap the blast radius (SIM-001).
- **STAGE-03 and STAGE-05:** documentation and search endpoints reachable across TB-01/TB-04 — boundary drift and missing gateway policy for metadata routes; DETECT-004 and DETECT-013 catch it, CTRL-ZT-001 prevents it.
- **STAGE-09 and STAGE-10:** flat warehouse fabric across TB-05; shared credentials plus linked servers expand one login into four systems (SIM-005, DETECT-009/010).
- **STAGE-08:** the agent-to-tool boundary TB-06 simply did not exist (`authType=None`); per-request tool-scope authorization is CTRL-ZT-002 thinking applied to AI (DETECT-008, SIM-004).
- **STAGE-12:** TB-08 enforced identity by header string; CTRL-SP-001 replaces it with cryptographic identity (DETECT-012, SIM-007).
- **SIM-009** (multiple simultaneous failures) shows the zero-trust dividend directly: compounding blast radius is what segmentation and continuous verification exist to break.

## Common mistakes

- **Zero-trust theater.** Buying a product, relabeling the network diagram, and changing nothing about how decisions are made. If requests are still trusted because of where they originate, you have re-skinned implicit trust.
- **Treating segmentation as the finish line.** VLANs and ACLs cap movement but are still position-based; without a PDP evaluating context per request (CTRL-ZT-002), a single valid session still crosses zones — the STAGE-01 pattern.
- **Ignoring the AI-specific boundaries.** TB-06 and TB-07 carry agent and sandbox traffic that many zero-trust programs never inventory. Unauthenticated MCP servers and default-allow egress are zero-trust failures with AI logos.
- **Enforcement without telemetry.** PEPs that deny nothing observable cannot be verified; the policy matrix and its negative tests are the proof.
- **Big-bang migration.** Trying to flip all eight boundaries at once. The preset ladder (PRESET-002 → 003 → 004) exists because identity-first sequencing is both safer and fundable.
- **Forgetting recovery.** PRESET-004 includes CTRL-IR-002 and CTRL-IR-004 for a reason: zero trust reduces blast radius, it does not eliminate failure.

## Defensive checklist

- [ ] All eight trust boundaries TB-01..TB-08 are documented with owners and a policy matrix.
- [ ] Each boundary has a technical PEP, and crossing is default-deny (CTRL-ZT-001).
- [ ] Zone-crossing negative tests run continuously and denials are logged and reviewed.
- [ ] A PDP evaluates identity, workload, and context per request at gateways and service mesh (CTRL-ZT-002).
- [ ] No production system grants authority based on network position alone — audited by policy simulation on synthetic traffic.
- [ ] Administrative interfaces are reachable only through authenticated, restricted paths (CTRL-IAM-003 at TB-02/TB-03).
- [ ] Agent-to-tool and sandbox-egress boundaries (TB-06/TB-07) enforce authentication, scopes, and allowlists.
- [ ] Partner and middleware identity is cryptographic, never header-declared (TB-08, CTRL-SP-001).
- [ ] Segmentation drift monitoring is in place (undocumented crossings alert — the STAGE-05 lesson).
- [ ] Maturity is tracked against the preset ladder (PRESET-001..004) with simulator-observed exposure deltas.
- [ ] Boundary changes go through review, and the documentation updates with them.

## Knowledge checks

1. In one sentence each, what do the PDP and PEP do in a zero-trust architecture?
   **Answer:** The PDP decides, per request, whether access is allowed using identity, workload, and context signals; the PEP enforces that decision at the boundary where the request crosses (gateways, mesh, brokers).
2. Which registry trust boundary failed "with a header" in STAGE-12, and what control replaces header-declared identity?
   **Answer:** TB-08 (partner → middleware); CTRL-SP-001 binds partner applications to cryptographic identities and treats header names as untrusted labels.
3. Why is network segmentation alone not zero trust?
   **Answer:** Segmentation is still position-based — a request inside a zone inherits trust. Zero trust additionally requires per-request policy evaluation (CTRL-ZT-002), so one stolen session does not automatically cross zones.
4. What does SIM-001 predict happens to exposure when per-request verification and revocation are deployed for a compromised identity?
   **Answer:** Exposure collapses from "all systems trusting the IdP" to just the first application — the blast radius is capped at the initial crossing.
5. What is the registry's concrete verification that segmentation is real rather than theoretical?
   **Answer:** "Zone-crossing negative tests denied per policy matrix" — requests that should not cross a boundary must actually be denied and logged in production.

## Chapter summary

- Zero trust replaces location-based implicit trust with per-request, policy-based verification — the SP 800-207 model [REF-001] of PDP decision and PEP enforcement.
- The registry's eight trust boundaries (TB-01..TB-08) are the segmentation map; each needs a default-deny PEP and a written policy matrix (CTRL-ZT-001).
- Continuous verification (CTRL-ZT-002) evaluates identity, device/workload, and context at every crossing — capping what any single stolen credential is worth.
- The preset ladder PRESET-001 → 002 → 003 → 004 gives a fundable maturity path: identity first, then layered controls, then policy and recovery.
- Verification is empirical: negative tests and policy simulation on synthetic traffic, or it is zero-trust theater.
- Zero trust shrinks blast radius (SIM-001, SIM-009) but does not remove failure — recovery controls stay in the target state.

### References and further reading

- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
- [REF-004] NIST SP 800-63B: Digital Identity Guidelines — Authentication and Lifecycle Management — NIST
- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls for Information Systems and Organizations — NIST
