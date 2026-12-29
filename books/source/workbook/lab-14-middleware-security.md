# Lab 14: Middleware Security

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


**Maps to:** STAGE-11 · **Registry IDs:** LAB-014, CTRL-MID-001, CTRL-MID-002, CTRL-MID-003 · **Difficulty:** Intermediate

> All hosts, partners, credentials, and specification content in this lab are synthetic (`.example` domains, fabricated keys that open nothing). The oversized specification is inert text; downloading it from anywhere is not part of the lab. Paper review only.

## Scenario

Northbank's B2B middleware platform — `SMTPAP.bsp`, running at `middleware.corp.example` (registry component COMP-016) — is the reachability front door for the customer master data store. Partners connect from the partner zone across boundary TB-08, and today the platform "knows" them mainly by a self-declared `ApplicationName` header. Worse: the integration team publishes the platform's Swagger specification — all ~190 KB of it — from an unauthenticated URL, and somewhere inside those thousands of lines sits a live-looking basic-auth credential the team once pasted in as a convenience sample. The case study calls this STAGE-11, middleware and API specification exposure (THREAT-011): architecture knowledge and credentials leaking through the documentation channel. Your job is to review the as-found integration, then design the three-part fix — service identity for every endpoint, specification governance, and credential vaulting — and the detection that watches the boundary (DETECT-011).

## Learning objectives

- Explain why network-obscurity trust and self-declared headers are not authentication (CTRL-MID-001).
- Design specification governance: authenticated access, credential-pattern linting, versioned contracts (CTRL-MID-002).
- Design integration credential vaulting with per-partner grants and rotation (CTRL-MID-003).
- Interpret DETECT-011 middleware logs to spot unauthenticated or unknown-identity specification downloads.
- Run a negative test plan that proves the fixes hold from the partner zone and the edge.

## Prerequisites

- Reading of Chapter 14 (Middleware and Integration Security); Lab 8's vault concepts transfer directly here.
- Vocabulary: *Swagger/OpenAPI specification* — a machine-readable contract describing an API's endpoints and parameters; *mTLS* — mutual TLS, where both caller and server present certificates; *client credentials* — an OAuth2 flow giving a service its own identity; *spec fetch* — a download of that contract.
- No systems are used; all review is of the inline fixture.

## Required synthetic files and fixtures

**Fixture 1 — `middleware-as-found.example.txt`** (integration review notes; fully synthetic):

```text
SMTPAP.bsp integration review — AS-FOUND (SYNTHETIC)
- Platform: middleware.corp.example (COMP-016); partner zone callers via TB-08.
- Partner identity: HTTP header "ApplicationName: MMAB2B" — self-declared,
  never verified; requests are trusted by source network ("partners are firewalled").
- Specification: published at http://middleware.corp.example/bsp/specification
  (no authentication, no rate limit). Documented size: ~190 KB Swagger 2.0,
  214 endpoints, 5,100+ lines describing every partner flow and parameter.
- Credential material found in the spec (line ~1,240 of the YAML):
    securityDefinitions:
      partnerBasic:
        type: basic
        description: "Partner demo creds (working!): b2b-partner / Summ3r-2026-SYNTHETIC"
- Rotation: none. The demo credential has been "temporarily" valid since 2024.
- Logging: platform logs record application_name, authenticated flag, operation,
  and a spec_fetch flag (registry schema TELEM-012).
```

**Fixture 2 — synthetic middleware log lines** (same schema as the dataset's TELEM-012 events, shown inline for the detection step):

```json
{"event_type":"TELEM-012","ts":"2026-12-14T05:40:00+00:00","correlation_id":"corr-s7-0361","application_name":null,"authenticated":false,"operation":"GET /bsp/specification","spec_fetch":true}
{"event_type":"TELEM-012","ts":"2026-12-14T09:02:00+00:00","correlation_id":"corr-partner-01","application_name":"MMAB2B","authenticated":false,"operation":"POST /orders","spec_fetch":false}
```

## Instructions

1. **Triage the findings.** From Fixture 1, list every weakness with its exposure: unauthenticated specification endpoint (214 endpoints readable by anyone), embedded working credential in the contract, header-only partner identity, network-position trust, no rotation. Rank them by how much *capability* each hands an outsider.
2. **Design service identity (CTRL-MID-001).** Replace header-trust with cryptographic identity: each partner gets an mTLS client certificate or OAuth2 client-credential pair issued per partner, enforced at the gateway; the `ApplicationName` header is demoted to an untrusted label that must *match* the verified identity, never substitute for it. Write the two-line policy: identity comes from credentials; headers are labels.
3. **Design specification governance (CTRL-MID-002).** Move the contract behind partner-identity-gated access; version it in the API catalog (CTRL-API-002); and add a lifecycle gate: contract linting that blocks publication when credential patterns (basic-auth pairs, keys, tokens) appear in the spec — the control's own verification is "contract lint blocks credential material in published specs." Add the information-disclosure scanner (CTRL-API-003) as the detective backstop.
4. **Design credential vaulting (CTRL-MID-003).** Every partner and integration credential moves to the vault with per-partner grants and automatic rotation; runtime code fetches credentials from the vault, never from specs or config files. Schedule the revocation of the fixture's demo credential and a forced partner re-issue.
5. **Write the negative test plan.** Four checks, each with expected result: unauthenticated spec request from the edge → 401; authenticated but unregistered partner credential → 403; spoofed `ApplicationName: MMAB2B` with no partner credential → authorization failure (this is STAGE-12's verification test for CTRL-SP-001, previewed here because the same middleware fronts the customer data path); registered partner with valid credential → success, and the audit row shows the verified identity, not just the label.
6. **Express DETECT-011.** Using TELEM-012 fields, write the detection: flag `spec_fetch = true` where `authenticated = false` or `application_name` is not in the partner catalog. Evaluate it against Fixture 2's two log lines and say which fires and why.
7. **Connect to the bigger chain.** In the synthetic dataset, the unauthenticated spec download at 05:40 shares correlation `corr-s7-0361` with warehouse metadata enumeration and an unauthenticated cache scan — reconnaissance across systems. Write one sentence on why specification secrecy is a detective-control multiplier, not just tidiness.

## Expected observations

Step 1 surfaces five weaknesses, the two most damaging being the public contract (an attacker learns every endpoint, parameter, and partner flow — TSCEN-007 shows exactly this knowledge being harvested) and the embedded working credential (knowledge converts directly into access). Step 6: the first log line fires DETECT-011 (spec fetch, `authenticated=false`, no application name); the second does *not* fire even though it carries `ApplicationName: MMAB2B`, which is the lesson — the current design records identity as a self-declared string, so the platform cannot distinguish the real partner from a spoofer. After the redesign, `authenticated` means a verified credential, and the false-confidence gap closes.

## Questions

1. The team argues the spec URL is "secret by obscurity — nobody knows the path." Give two reasons this fails, using the fixture and the synthetic recon chain as evidence.
2. Why must the gateway still enforce authorization *after* mTLS succeeds? What does mTLS prove, and what does it not prove?
3. The demo credential has been valid since 2024. Which single design change makes this class of finding impossible to recur, and which control verifies it stays fixed?
4. What is the difference between the `application_name` log field before and after your redesign, and why does that difference matter to DETECT-012 downstream?

## Deliverables

- Findings triage table with exposure ranking.
- Service-identity design (per-partner credentials, header demotion policy).
- Specification-governance design (gated access, catalog versioning, lint rule, scanner backstop).
- Vaulting design with revocation schedule.
- Negative test plan (four checks with expected results).
- DETECT-011 rule text and its evaluation against Fixture 2.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Findings triage | All five weaknesses ranked by capability granted | 4 |
| Service identity | Credential-based identity; headers demoted to labels | 4 |
| Spec governance | Gated access + catalog versioning + lint gate + scanner | 4 |
| Vaulting | Per-partner grants, rotation, revocation of the demo credential | 3 |
| Negative test plan | Four checks with correct expected outcomes | 3 |
| DETECT-011 evaluation | Correct logic; explains why line 2 is the false-confidence case | 2 |
| **Total** | | **20** |

## Hints

1. Rank findings by the *next step they enable*, not by how ugly they look: a credential in a spec is worth more than an undocumented endpoint, because it converts reading into access immediately.
2. The middleware is also the front door for customer data (COMP-016 → COMP-017); your identity design here is the foundation Lab 15 builds on.
3. For DETECT-011, remember the registry's field semantics: `authenticated` is "verified credential present," and `application_name` is explicitly documented as an untrusted label.

## Solution

**Why each step matters.** STAGE-11's failure mode is quiet: nothing breaks, no alert fires, while the integration surface and one working credential sit in public view. The redesign attacks the two channels separately — the *capability* channel (credentials: CTRL-MID-003) and the *knowledge* channel (specifications: CTRL-MID-002) — and then replaces the trust model underneath both (CTRL-MID-001).

**Findings triage (model answer).** (1) Embedded working credential — converts a reader into an authenticated caller immediately; highest capability grant. (2) Unauthenticated spec — full architecture disclosure: 214 endpoints, partner flows, parameter structures; enables targeted attacks (THREAT-011) and powered the synthetic recon chain. (3) Header-only identity — any caller that can reach the platform can *be* MMAB2B; breaks TB-08 by design. (4) Network-position trust — one misconfiguration away from zero enforcement; contradicts CTRL-ZT-001. (5) No rotation — the exposure window is measured in years. Remediation order follows the ranking: revoke and re-issue first, gate the spec second, re-plumb identity third.

**Service identity (model answer).** Each partner receives its own mTLS certificate or OAuth2 client-credential pair, issued via the vault with per-partner grants (CTRL-MID-003); the gateway terminates the credential and resolves the verified identity before routing. Policy lines: *identity is proven by credential, asserted never by header; a self-declared ApplicationName that does not match the verified identity is a security event, not a formatting problem.* This satisfies CTRL-MID-001's verification — "unauthenticated middleware call fails from partner zone" — by construction.

**Specification governance (model answer).** Contract moves to the authenticated partner portal; every published version is recorded in the API catalog (CTRL-API-002) so drift is visible; a lifecycle lint gate scans each candidate contract for credential-shaped strings (basic-auth pairs, key patterns, JWT shapes) and blocks publication on a hit — CTRL-MID-002's verification test. CTRL-API-003's disclosure scanner is the detective backstop: a canary credential fixture in CI proves the pipeline still catches leaks. The ~190 KB spec that already escaped must be treated as disclosed — rotate the credential it contained, assume its contents are known.

**Vaulting (model answer).** Partner and integration credentials migrate to the vault with per-partner grants and automatic rotation (90-day window); runtime fetch replaces embedded samples; the 2024 demo credential is revoked today, partners re-issued within the week, and the quarterly scan verifies no integration credential exists outside the vault (CTRL-MID-003's verification).

**Negative test plan (model answer).** (a) Unauthenticated GET `/bsp/specification` from the edge → 401, logged. (b) Valid credential not in the partner catalog → 403, alert (DETECT-011's unknown-identity branch). (c) Spoofed `ApplicationName: MMAB2B` with no partner credential → authorization failure — identical to STAGE-12's CTRL-SP-001 verification test, because this platform fronts the customer-data path. (d) Registered partner with valid credential → 200, and the audit row records the verified identity with the header as a matched label.

**DETECT-011 (model answer).** `SELECT application_name, authenticated, count(*) FROM middleware_logs WHERE spec_fetch = true AND (authenticated = false OR application_name NOT IN partner_catalog) GROUP BY application_name` — alert. Line 1 fires: spec fetch, unauthenticated, no name. Line 2 does not fire — fetch is false — but it exposes the deeper flaw: its "identity" is only the unverified header string. Pre-redesign, DETECT-011 (and downstream DETECT-012, which sums `records_returned` grouped by that same untrusted label) inherits the platform's false confidence; post-redesign, `authenticated=true` certifies a verified credential, so the detections measure reality. In the synthetic dataset, the 05:40 spec download shares `corr-s7-0361` with warehouse and cache recon — specification secrecy denies adversaries the map that makes their reconnaissance efficient.

**Question answers.** Q1: the path appears verbatim in the public contract itself, and TSCEN-007 shows an unauthenticated fetch of exactly this endpoint succeeding at 05:40; obscurity fails the moment any one disclosure occurs, and the disclosure already happened. Q2: mTLS proves the caller holds a private key for an issued certificate — *who holds a credential*, not *what that caller may do*; authorization is a separate decision per operation. Q3: vault custody with automatic rotation — a credential that rotates on schedule and never appears in artifacts cannot be "temporarily" valid since 2024; CTRL-MID-003's quarterly scan verifies the negative. Q4: before, it is a spoofable string typed by the caller; after, it is a verified identity attribute attached at the gateway — which is why DETECT-012's grouping by `application_name` only becomes trustworthy after this lab's redesign.

## Common pitfalls

- Fixing the spec URL but leaving the credential valid — the knowledge channel and the capability channel must both close, and revocation comes first.
- Treating the header match as the fix ("we check that the header equals the certificate name") without demoting the header to a label; the enforcement point must be the credential.
- Re-publishing a cleaned spec while forgetting that the old one is already public — assume full disclosure of everything that escaped.
- Writing DETECT-011 to alert on volume instead of on the two boolean conditions; the signal is `spec_fetch` plus unverified identity, not download counts.

## Further challenges

1. Draft the partner onboarding checklist that issues the mTLS identity, registers the catalog entry, and runs the four negative tests before go-live.
2. Design the credential-shaped-string lint rules: which patterns (basic-auth pairs, `AKIA…`, JWT shapes) justify blocking publication, and which only warn?
3. Trace COMP-016 → COMP-017 in the registry's dependency graph and explain how this lab's identity design changes SIM-007's blast radius.
