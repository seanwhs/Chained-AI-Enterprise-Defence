# Chapter 14: Middleware and Integration Security

## In plain language: Middleware and sensitive data

> **Picture it like this:** The mail room that sees every letter passing through.

- **What:** Middleware sits between applications and passes messages along.
- **Why it matters:** It may log or expose personal data in transit.
- **When to care:** Whenever customer data crosses services.
- **How to defend:** Check authorisation at the data, mask logs and collect only what you need.

```flow
1. App sends a request
2. Middleware forwards it
3. Data service authorises it
4. Only needed fields return
```


> **In this chapter** — Middleware is the connective tissue between an enterprise and its partners, and its documentation describes exactly how customer data moves. In the case study's eleventh stage, a middleware endpoint and an exposed ~190 KB Swagger 2.0 specification reveal operations, integration partners, and parameter structures to anyone who can reach them (STAGE-11). This chapter covers service-to-service identity, specification governance, credential vaulting, and API lifecycle discipline.

## Learning objectives

- Explain why middleware endpoints deserve cryptographic service identity rather than network obscurity (CTRL-MID-001, CTRL-API-004).
- Govern API specifications: gate access by partner identity, strip credential material, version contracts in a catalog (CTRL-MID-002).
- Vault integration credentials with per-partner grants and rotation (CTRL-MID-003, CTRL-SEC-001).
- Run an API lifecycle that catches specification exposure before release (CTRL-API-001 through CTRL-API-004).
- Detect specification downloads by unknown or unauthenticated parties (DETECT-011, TELEM-012).
- Connect the STAGE-11 failure — the SMTPAP.bsp endpoint and the exposed ~190 KB Swagger 2.0 spec — to its defensive architecture.

## Key concepts and terminology

| Term | Definition |
| --- | --- |
| Middleware | The integration platform through which internal systems and external partners exchange business transactions. |
| API (Application Programming Interface) | A defined contract through which software services request operations from each other. |
| Specification | A machine-readable contract document — OpenAPI/Swagger in the case study — describing routes, parameters, and responses. |
| Swagger 2.0 | An older format for describing REST APIs; the case study's exposed artifact is a Swagger 2.0 document of roughly 190 KB. |
| Service identity | A cryptographic identity for a service — mutual TLS (mTLS) certificates or OAuth 2.0 client credentials — authenticating machine-to-machine calls. |
| mTLS (mutual TLS) | Transport security where *both* parties present certificates, authenticating the client as well as the server. |
| OAuth 2.0 client credentials | An authorization grant where a service authenticates with its own credentials to obtain a short-lived access token. |
| Credential vaulting | Keeping integration secrets in a managed vault with per-partner grants and rotation, never in specs or configs (CTRL-MID-003). |
| API catalog | The registry of every API contract with version, owner, environment, and gateway policy (CTRL-API-002). |
| TB-08 | The partner-to-middleware trust boundary, broken when spoofable identity substitutes for credentials. |

## Why it matters

Middleware contracts are a map of the business. A complete specification tells a reader which operations exist, which partners integrate, what parameters each flow takes, and — in the case study's exposed artifact — how customer data moves between systems. Handing that map to unauthenticated readers converts attacker reconnaissance from weeks of probing into a single download. The registry's stage summary is blunt: partner-facing integration surface mapped, abuse of business flows becomes low-effort.

The deeper failure is architectural. Middleware endpoints that rely on network obscurity instead of authentication have no real boundary at TB-08: anyone who finds the address is a "partner." The root causes generalize beyond this incident: specifications treated as public documentation rather than internal assets; endpoints without service identity; integration credentials embedded in specification examples and shared environments; no lifecycle governance for API contracts. Stage eleven is the bridge stage of the chain — it applies the API exposure lesson of STAGE-03 at partner scale and sets up STAGE-12, where the same unverified-identity pattern reaches customer data.

## When these controls apply

Apply middleware and integration controls wherever systems exchange business transactions across a boundary: partner integrations, B2B gateways, internal service meshes at zone crossings, and every specification artifact describing them. The controls bind at design time (every endpoint gets a service-identity requirement), at publication time (specifications are gated, linted, and cataloged), at onboarding time (each partner receives vaulted, scoped credentials), and continuously (downloads and access patterns monitored). They apply to internal specifications too — an internal contract exposed at the edge leaks topology just as a partner contract does.

## How to implement

### Give every endpoint a service identity (What and Why)

CTRL-MID-001 and CTRL-API-004 state the rule: authenticate every middleware endpoint with service identities — mTLS certificates or OAuth 2.0 client credentials — with no anonymous internal trust. Mutual TLS suits high-assurance partner links because the client certificate *is* the partner identity; OAuth 2.0 client credentials suit high-volume machine traffic and pair naturally with short-lived tokens. The registry's defensive architecture for STAGE-11 states the goals plainly: endpoints authenticated with service identities, specification access gated by partner identity, credential material stripped from published contracts, every contract registered in the catalog with version and owner.

```
 ┌────────────────┐  mTLS client cert           ┌──────────────────────────┐
 │ Partner zone   │  (identity = partner A)     │ Integration zone         │
 │ partner app ───┼────────────────────────────►│ Gateway / policy PEP     │
 │ mmab2b.        │                             │  verify cert or token    │
 │ partner.example│                             │  check partner catalog   │
 └───────┬────────┘   spec request (gated; only   └───────────┬──────────────┘
         │            after identity check)                    │ authenticated,
         ▼                                                     │ scoped forward
 ┌────────────────┐                                ┌────────────▼─────────────┐
 │ Credential     │  per-partner grants + rotation │ Middleware (SMTPAP.bsp   │
 │ vault          │◄───────────────────────────────┤ pattern, synthetic) —    │
 │ (CTRL-MID-003, │                                │ service identity on every│
 │  CTRL-SEC-001) │                                │ operation; no secrets in │
 └────────────────┘                                │ configs                  │
         ▲                                         └──────────────────────────┘
         │ downloads of spec artifacts monitored (TELEM-012, DETECT-011)
```

### Govern the specification (CTRL-MID-002)

Treat the specification as a classified artifact, not documentation. Three practices: gate access by partner identity — a partner authenticates and receives the contract sections relevant to its integration; strip credential material — examples never contain real or realistic secrets, and linting enforces it; catalog every contract with version and owner so exposure is discoverable. The generic rule comes from CTRL-API-001: documentation endpoints are disabled or authenticated in production; generated docs are build artifacts, not live routes.

### Vault integration credentials (CTRL-MID-003)

Partner and integration credentials live in the vault with per-partner grants and rotation — never in specifications, configuration files, or shared environments. The vault pattern from Chapter 12 applies unchanged: ownership metadata, automatic rotation, issuance at connection time. The registry lists "integration credentials referenced in spec examples" among stage eleven's root causes, making specification linting and secret scanning (CTRL-SEC-002) part of middleware security, not just application security.

### Run an API lifecycle (When)

Specifications are versioned artifacts with a lifecycle: design (contract reviewed, sensitivity classified), publish (gateway policy attached, catalog updated, docs gated), operate (access monitored), deprecate (old versions retired on schedule, stale contracts removed from the edge). Two pipeline controls close the loop: information-disclosure scanning (CTRL-API-003) checks releases and surfaces for exposed documentation and credential material before they ship; inventory reconciliation (CTRL-API-002) compares live routes against the catalog so an undocumented endpoint is an alert, not a shrug. The registry maps this stage to OWASP API9:2023 Improper Inventory Management (REF-008) and A05:2021 Security Misconfiguration (REF-007) — both are "the artifact existed, and nobody owned it" failures.

### Monitor specification access (DETECT-011)

The middleware access log (TELEM-012) records the self-declared application name, whether a verified credential was present, the operation invoked, and a specification-download flag. DETECT-011 alerts on specification downloads that are unauthenticated or come from applications outside the partner catalog. This is the same defensive pattern as Chapter 15's header lesson: the declared name is an untrusted label; the *authenticated* boolean is what matters. Monitoring downloads also tells you what an attacker now knows — essential input to containment if a specification leaks. *Trade-off:* gating specifications by partner identity adds onboarding friction, and some partners will ask for "just the PDF." The trade is explicit: a gated spec costs an onboarding step; an exposed spec costs the confidentiality of your entire integration design.

## Case-study connection

STAGE-11 is this chapter's stage: the SMTPAP.bsp middleware endpoint (COMP-016, synthetic name) and an exposed ~190 KB Swagger 2.0 specification (asset ASSET-009) reveal operations, partners, and parameter structures (THREAT-011), crossing boundaries TB-01 and TB-08. Preventive controls: CTRL-MID-001, CTRL-MID-002, CTRL-MID-003, CTRL-API-002, CTRL-API-004. Detective controls: CTRL-API-003 and CTRL-MON-001, realized as DETECT-011 over TELEM-012. AI threats THREATAI-026 and THREATAI-029 extend the same inventory-and-identity lesson to AI infrastructure. Framework mappings: API9:2023 (REF-008), A05:2021 (REF-007), NIST CSF 2.0 ID.AM Asset Management (REF-002). Workbook lab LAB-014, tutorial TUTORIAL-009, telemetry scenario TSCEN-007, tabletop wave TTXW-5, simulator scenario SIM-002, and investigation SOCINV-007 rehearse the stage; consequences carry into STAGE-12.

## Common mistakes

- Publishing specification endpoints with framework defaults enabled and no authentication — the STAGE-03 pattern at partner scale.
- Trusting network position: "partners are on the integration VLAN" is obscurity, not authentication (CTRL-MID-001, CTRL-API-004).
- Leaving realistic credentials in specification examples "for clarity" — example secrets are harvested like real ones; lint specs (CTRL-SEC-002).
- Running middleware contracts outside the API catalog, so versions, owners, and exposures are unknowable (CTRL-API-002, API9:2023).
- Letting integration credentials live in shared environments instead of per-partner vault grants (CTRL-MID-003).
- Treating a specification download as harmless — it is disclosure of your business-logic map; DETECT-011 exists so you know when it happens.

## Defensive checklist

- [ ] Every middleware endpoint requires mTLS or OAuth 2.0 client credentials; anonymous access fails gateway policy (CTRL-MID-001, CTRL-API-004).
- [ ] Specification endpoints are disabled or authenticated in production (CTRL-API-001).
- [ ] Specification access is gated by partner identity and scoped to relevant contract sections (CTRL-MID-002).
- [ ] Contract linting and secret scanning strip credential material before publication (CTRL-MID-003, CTRL-SEC-002).
- [ ] Every contract is registered in the API catalog with version, owner, and environment (CTRL-API-002).
- [ ] Integration credentials are vaulted per partner with automatic rotation (CTRL-MID-003, CTRL-SEC-001).
- [ ] Information-disclosure scanning runs in the release pipeline for docs endpoints and credential patterns (CTRL-API-003).
- [ ] DETECT-011 monitors specification downloads and alerts on unauthenticated or unknown-application fetches (TELEM-012).
- [ ] Deprecated contract versions are retired on schedule and removed from the edge.
- [ ] The incident playbook covers leaked specifications: rotate exposed credentials, enumerate what the contract reveals, notify affected integration owners (CTRL-IR-002).

## Knowledge checks

1. Why is "partners are reachable, so they must be allowed" insufficient at the partner-to-middleware boundary?
   **Answer:** Reachability is not identity. Without cryptographic service identity — mTLS certificates or OAuth 2.0 client credentials — anyone who finds the endpoint is treated as a partner, which is the TB-08 failure in STAGE-11 (CTRL-MID-001, CTRL-API-004).

2. What three practices constitute specification governance under CTRL-MID-002?
   **Answer:** Gate specification access by partner identity; strip credential material from published contracts (enforced by linting); register every contract in the API catalog with version and owner, so exposure is discoverable and deprecation is possible.

3. An exposed Swagger 2.0 document (~190 KB in the case study) is found on a middleware host. Beyond removing it, what must the response include?
   **Answer:** Treat it as disclosure of the integration map: rotate any credential material the contract referenced (CTRL-MID-003), enumerate which operations and partners the spec reveals, review gateway policy for the metadata path (CTRL-API-001/002), and use DETECT-011 history to determine who downloaded it.

4. What does DETECT-011 watch, and which telemetry event feeds it?
   **Answer:** Middleware specification downloads that are unauthenticated or come from applications not in the partner catalog — sourced from TELEM-012 middleware access logs, which record the declared application name, the verified-credential flag, operations, and a spec-fetch flag (CTRL-MID-001, CTRL-MID-002).

5. Which two OWASP mappings does the registry attach to STAGE-11, and what do they describe?
   **Answer:** API9:2023 Improper Inventory Management (middleware contracts outside inventory and governance) and A05:2021 Security Misconfiguration (specification exposure without authentication) — both ownership and lifecycle failures, not exotic attacks (REF-008, REF-007).

## Chapter summary

- Middleware contracts are business maps; exposing them converts reconnaissance into a download (STAGE-11, ASSET-009, THREAT-011).
- Every middleware endpoint needs a cryptographic service identity; network obscurity is not a boundary (CTRL-MID-001, CTRL-API-004).
- Specifications are classified, gated, linted, cataloged artifacts — not documentation (CTRL-MID-002, CTRL-API-001/002/003).
- Integration credentials live in the vault with per-partner grants and rotation, never in specs or shared environments (CTRL-MID-003).
- Specification downloads are monitored events: DETECT-011 over TELEM-012 tells you when the map leaves the building.
- The same unverified-identity pattern that exposed the spec returns in STAGE-12 as a spoofable application header — the bridge to Chapter 15.

### References and further reading

- [REF-008] OWASP API Security Top 10 (2023) — OWASP Foundation
- [REF-007] OWASP Top 10:2021 — OWASP Foundation
- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
- [REF-017] OWASP Secrets Management Cheat Sheet — OWASP Foundation
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
