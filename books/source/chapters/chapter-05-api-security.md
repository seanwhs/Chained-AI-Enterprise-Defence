# Chapter 5: API Security and Documentation Exposure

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


> **In this chapter** — Your API documentation is a gift to attackers if they can fetch it and a gift to your team if they cannot. An unauthenticated docs endpoint collapses weeks of reconnaissance into one request: routes, parameters, role names, operational hints — all handed over in machine-readable form. This chapter covers the four controls that fix it: inventory, documentation hygiene, gateway policy, and disclosure scanning.

## Learning objectives

- Explain why exposed API documentation accelerates every later attack stage.
- Build and maintain an API inventory with owners and environments (CTRL-API-002).
- Disable or authenticate documentation endpoints in production (CTRL-API-001) and block metadata paths at the gateway.
- Operate information-disclosure scanning with canary fixtures (CTRL-API-003).
- Extend the same discipline to partner-facing specifications and middleware (STAGE-11, CTRL-MID-002).
- Use detection DETECT-004 (and DETECT-011) to catch documentation reconnaissance.

## Key concepts and terminology

| Term | Working definition |
| --- | --- |
| API (application programming interface) | The contract through which systems request services and data from each other. |
| OpenAPI / Swagger | Machine-readable API description formats from which interactive documentation is generated. |
| Metadata route | A path that describes the API (docs, schemas, health/actuator pages) rather than performing business operations. |
| API gateway | The edge policy-enforcement point that authenticates, routes, and rate-limits API traffic (in the reference architecture, COMP-005). |
| API inventory | The authoritative catalog of every API: owner, environment, authentication policy, data sensitivity. |
| Information disclosure | Any response that reveals topology, structure, credentials, or operational details to parties who should not have them. |
| Canary fixture | A planted, synthetic example (a fake secret or endpoint) used to verify that scanners actually work. |
| WAF (web application firewall) | Edge filtering service for malicious requests; part of the TB-01 enforcement pair with the gateway. |

## Why it matters

Fact: in the case study, an unauthenticated `openapi.json` endpoint handed the attacker a complete map of the internal API — routes, parameters, role names, and operational hints — so reconnaissance that would take weeks of probing became a single HTTP GET (STAGE-03). The registry classifies the lost asset, ASSET-003 (API surface and topology documentation), as *internal*, and its business impact is apt: accelerated attacker planning and higher-quality targeting of later stages, plus compliance exposure from an unmanaged API inventory.

This is why API exposure is rarely the final breach step but is very often the *accelerant*. STAGE-03 feeds STAGE-04 (knowing which internal services exist), STAGE-05 (topology hints), and eventually STAGE-11, where the same failure class returns at partner scale: an exposed ~190 KB Swagger 2.0 specification (ASSET-009) revealed middleware operations, integration partners, and parameter structures. The OWASP mappings the registry uses are direct: A05:2021 Security Misconfiguration for docs defaults left on, and API9:2023 Improper Inventory Management for APIs nobody owns.

The defensive economics are favorable: inventory and configuration hygiene are cheap relative to the recon value they deny, and both are verifiable by automated release checks rather than heroic review effort.

## When these controls apply

- **Every environment, but especially production**: docs endpoints are fine in development; they are release-blocking findings in production.
- **At every API's birth**: inventory registration happens when the API is registered, not after an external scan finds it.
- **Partner and middleware integrations**: specifications shared with partners need the same treatment plus identity-gated access (TB-08).
- **When frameworks or frameworks' defaults change**: version upgrades frequently re-enable docs paths — a classic regression source.
- **Continuously, not once**: disclosure scanning runs in every release pipeline; inventory reconciliation runs quarterly.

## How to implement

### API exposure defense in one diagram

```text
                    INTERNET
                        |  [TB-01: WAF + gateway policy]
                        v
 +---------------------------------------------------------------+
 | EDGE ZONE (COMP-005 API gateway)                              |
 |  deny: /openapi.json, /swagger*, /api-docs*, /actuator*       |
 |        unregistered routes (catalog-driven deny-by-default)   |
 |  require: workload identity on every registered route         |
 +---------------------------------------------------------------+
                        |  only registered, authenticated routes
                        v
             APPLICATION / SERVICE ZONES
        (each service: docs disabled in production builds)

 PIPELINE CHECKS (every release):
   1. build scan: docs endpoints must NOT respond on prod build
   2. crawl staging surfaces for docs patterns + secret signatures
   3. canary disclosure fixture MUST be caught (CTRL-API-003)
```

### Inventory first (CTRL-API-002)

You cannot protect an API you do not know exists. Maintain an **API catalog as code**: every API registered with an owner, its environments, its authentication policy, and its data classification. The gateway then enforces policy per registered route and **denies unregistered routes** — unknown endpoints fail closed rather than passing through on the strength of network position. Run a quarterly inventory reconciliation; the registry's verification bar for CTRL-API-002 is a reconciliation report showing zero unowned routes. The OWASP API Security Top 10 (2023) item API9 (Improper Inventory Management) is the framework anchor.

Practical tip: derive candidate inventories mechanically — gateway route tables, service-registry entries, and external attack-surface scans — then reconcile the three lists. Routes that appear in scans but not in the catalog are your fastest findings.

### Turn documentation into a build artifact (CTRL-API-001)

Treat generated documentation as a build artifact, not a live route:

- Set framework documentation flags **per environment**: enabled in development, disabled (or authentication-gated) in production. Verify the setting survives framework upgrades — a release check must fail when docs endpoints respond on a production build.
- **Block metadata paths at the gateway** — `/openapi.json`, `/swagger`, `/api-docs`, actuator-style endpoints — so even a misconfigured service cannot publish through the edge.
- If teams need live docs internally, publish them from the build to an access-controlled developer portal instead of serving them from production services.

### Scan for disclosure continuously (CTRL-API-003)

Pipeline-stage scanning makes disclosure a build failure rather than an incident:

- Crawl staging surfaces for documentation patterns, verbose error responses, topology hints, and credential-shaped strings.
- Include a **canary disclosure fixture** — a synthetic, clearly marked fake secret in a test build. If the scanner misses the canary, the scanner is broken; the registry's verification for CTRL-API-003 is precisely that the canary is caught in CI.
- Pair internal scanning with a **periodic external scan** of your actual internet-facing surface, so configuration drift between environments is caught from the attacker's point of view.

### Extend to partner specifications (CTRL-MID-002)

STAGE-11 is the same failure at the partner boundary: a specification published without authentication, middleware endpoints relying on network obscurity, and credentials embedded in spec examples. Apply CTRL-MID-002: gate specification access by partner identity (a contract portal behind authentication), lint published specs for credential material before they ship, and version contracts in the catalog with lifecycle approvals. Detection DETECT-011 (middleware specification download) flags unauthenticated or unusual-identity downloads; DETECT-004 does the same for production docs endpoints. Both consume gateway access logs (TELEM-004).

**Trade-off to acknowledge.** Hiding docs slightly slows legitimate developers; that is the point of developer portals — move the convenience behind authentication rather than deleting it. Keeping public docs "for partner ease" trades your entire integration map for a smaller onboarding email.

## Case-study connection

STAGE-03 is this chapter's core case: an unauthenticated documentation endpoint at trust boundary TB-01 (internet to edge), where gateway policy covered data routes but not metadata routes, and no inventory existed to notice the exposure. Its threat is THREAT-003 (API map disclosure) and its detection DETECT-004 (any successful production fetch of documentation endpoints signals misconfiguration and reconnaissance). STAGE-11 repeats the pattern at partner scale — THREAT-011, DETECT-011, boundary TB-08 — where the exposed ~190 KB Swagger 2.0 contract mapped middleware operations for the MMAB2B partner application's world. The controls line up as a set: CTRL-API-001 (docs off in production), CTRL-API-002 (inventory and gateway deny-by-default), CTRL-API-003 (disclosure scanning), CTRL-MID-002 (specification governance), with CTRL-API-004 (service-to-service authentication) ensuring that even correctly discovered routes demand a workload identity. Zero-trust segmentation (CTRL-ZT-001) reinforces the edge itself: internal services must not be quietly reachable from outside — the boundary-drift lesson STAGE-05 also teaches.

## Common mistakes

- **Docs left on by framework defaults** — the single most common API misconfiguration.
- **Inventory as a spreadsheet** that is stale the week after it is made, instead of a catalog derived from gateway and deployment state.
- **Gateway policy covering data routes only**, so metadata paths pass unauthenticated straight through.
- **One-off scans** with no canary, so nobody notices when the scanner silently stops matching anything.
- **Specifications emailed to partners** with example credentials included, and no lifecycle versioning.
- **Assuming "internal" means unreachable** — boundary drift (new routes, moved services, forgotten tunnels) makes internal surfaces external without anyone deciding to.

## Defensive checklist

- [ ] Every API is registered in a catalog with owner, environments, authentication policy, and data classification.
- [ ] The gateway denies unregistered routes; quarterly reconciliation reports zero unowned routes.
- [ ] Documentation endpoints are disabled or authentication-gated in production, with the setting verified per release.
- [ ] Gateway blocks known metadata paths (`/openapi.json`, `/swagger`, `/api-docs`, actuator-style routes).
- [ ] Release pipeline fails when docs endpoints respond on a production build (CTRL-API-001 verification).
- [ ] Disclosure scanner runs in CI and catches a planted canary fixture every run (CTRL-API-003).
- [ ] Periodic external scan validates the internet-facing surface against the catalog.
- [ ] Partner specifications are served from an identity-gated portal, linted for credential material, and versioned (CTRL-MID-002).
- [ ] DETECT-004 and DETECT-011 are enabled on gateway logs (TELEM-004).
- [ ] All service-to-service calls on registered routes require workload identities (CTRL-API-004).

## Knowledge checks

1. Why does exposed API documentation matter so much even though it contains "no secrets"?
   **Answer:** Because structure is intelligence: routes, parameters, role names, and operational hints eliminate weeks of attacker reconnaissance and raise the quality of every later attack stage. The registry records exactly this impact for STAGE-03.

2. What are the two verification tests the registry attaches to CTRL-API-001 and CTRL-API-003?
   **Answer:** CTRL-API-001: the release check fails when docs endpoints respond on a production build. CTRL-API-003: a canary disclosure fixture is caught by the scanner in CI — proving the scanner still works.

3. What does API9:2023 Improper Inventory Management describe, and which control addresses it?
   **Answer:** The risk from APIs that exist outside governance — unknown, unowned, or non-production versions left live. CTRL-API-002 addresses it with a catalog as code, gateway deny for unregistered routes, and quarterly reconciliation to zero unowned routes.

4. Your gateway allows `/docs` on one service "temporarily" for a partner demo. Which two detections could catch this, and what would they see?
   **Answer:** DETECT-004 (any successful fetch of documentation endpoints in production) and, if the service is middleware-facing, DETECT-011 (unauthenticated or unusual-identity specification downloads). Both fire from gateway access logs (TELEM-004).

5. What is the difference in kind between STAGE-03 and STAGE-11?
   **Answer:** Same failure class, different boundary: STAGE-03 exposes an internal API map at the internet-to-edge boundary (TB-01); STAGE-11 exposes partner integration contracts at the partner-to-middleware boundary (TB-08), revealing how customer data moves between systems — so the remediation adds specification governance (CTRL-MID-002) and partner identity (CTRL-MID-001's service identities).

## Chapter summary

- Exposed documentation converts reconnaissance from weeks to one request (STAGE-03); the fix is inventory plus configuration hygiene, not obscurity.
- An API catalog as code with gateway deny-by-default (CTRL-API-002) makes unknown endpoints fail closed.
- Documentation belongs in build artifacts and access-controlled portals, never as live unauthenticated production routes (CTRL-API-001).
- Disclosure scanning with canary verification (CTRL-API-003) catches regressions before release, from the attacker's point of view.
- Partner contracts need the same discipline with identity gating (CTRL-MID-002) — STAGE-11 is STAGE-03's warning shot across the partner boundary.

### References and further reading

- [REF-008] OWASP API Security Top 10 (2023) — OWASP Foundation
- [REF-007] OWASP Top 10:2021 — OWASP Foundation
- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls for Information Systems and Organizations — NIST
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
