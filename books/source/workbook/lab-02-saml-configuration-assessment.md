# Lab 2: SAML Configuration Assessment

## In plain language: Identity and SAML

> **Picture it like this:** A passport office stamps you once and other desks trust the stamp.

- **What:** SAML lets one login service vouch for you to other applications.
- **Why it matters:** A forged or badly checked stamp lets someone pose as you.
- **When to care:** Whenever staff use single sign-on, especially administrators.
- **How to defend:** Verify signatures and recipients, use phishing-resistant MFA, and limit who can reach admin pages.

```flow
1. You sign in
2. Login service issues a signed assertion
3. App checks it
4. App starts a session
```


**Maps to:** STAGE-01 · **Registry IDs:** LAB-002, CTRL-IAM-002 · **Difficulty:** Intermediate

> The configuration block below is a synthetic teaching fixture. The endpoints, entity IDs, and values are all `.example` fictions. You will only read and rewrite JSON — never send anything anywhere.

## Scenario

Northbank's admin-portal (the administrative web interface from Lab 1) has been rewritten, and the federation team has exported its SAML service-provider settings as JSON for review before go-live. SAML works by exchanging signed XML *assertions*: the identity provider (IdP) asserts "this user authenticated at this time," and the service provider (SP) decides whether to believe it. Believing correctly is entirely a configuration exercise — which fields are enforced, which are optional, and what happens when a message arrives with odd content. Your lead asks you to assess the exported block against CTRL-IAM-002 (SAML validation hardening), find every gap, and produce a remediated configuration plus the negative-test list the team should automate in CI.

## Learning objectives

- Enumerate the six validation requirements of CTRL-IAM-002: signature scope and key pinning, audience, recipient, destination, timestamps, and replay rejection.
- Read a synthetic SP configuration and reason about each flag's effect on assertion acceptance.
- Predict which misconfigurations enable assertion replay or acceptance of assertions meant for another application.
- Write a corrected configuration and a negative-test suite specification.

## Prerequisites

- Lab 1 (identity trust concepts) or equivalent reading.
- Vocabulary: *audience* — the intended recipient application named inside an assertion; *recipient/ACS URL* — the exact endpoint the SP designates for receiving assertions; *assertion ID* — the unique identifier that makes an assertion single-use; *clock skew* — tolerated time difference between IdP and SP clocks.

## Required synthetic files and fixtures

**Fixture 1 — `admin-portal.saml-config.example.json`** (synthetic, as-found):

```json
{
  "_synthetic": "Northbank admin-portal SAML SP settings, pre-production export",
  "spEntityId": "https://admin.northbank.example/saml/metadata",
  "idpEntityId": "https://idp.northbank.example/saml/metadata",
  "acsUrl": "https://admin.northbank.example/saml/acs",
  "validation": {
    "requireSignature": true,
    "signatureScope": "assertion-only",
    "verificationKeys": "from-message",
    "trustedCertificates": [],
    "enforceAudienceRestriction": false,
    "expectedAudience": null,
    "enforceRecipientCheck": false,
    "enforceDestinationCheck": false,
    "enforceNotBefore": true,
    "enforceNotOnOrAfter": false,
    "clockSkewSeconds": 900,
    "rejectDuplicateAssertionIds": false,
    "requireOneTimeUse": false,
    "maxAssertionAgeSeconds": 7200
  },
  "nameIdFormat": "urn:oasis:names:tc:SAML:2.0:nameid-format:persistent"
}
```

## Instructions

1. Build a six-row checklist from CTRL-IAM-002's implementation text: signature validation over the full response against pinned trusted certificates; audience restriction; recipient check; destination check; NotBefore/NotOnOrAfter enforcement; rejection of duplicated assertions.
2. Walk the fixture line by line. For each checklist row, record: satisfied / partially satisfied / not satisfied, and quote the JSON keys that decide it.
3. For each gap, write one sentence describing a *synthetic* acceptance scenario — e.g., an assertion issued for a different Northbank application, or the same assertion presented twice. These are thought experiments about validation logic, not instructions.
4. Decide a sane `clockSkewSeconds` and `maxAssertionAgeSeconds` and justify both numbers (hint: skew should cover small clock drift, not minutes of attacker-favorable slack).
5. Write the remediated configuration as a complete JSON block.
6. Draft the negative-test suite: six tests, one per checklist row, each stating input mutation and required outcome ("must reject") — mirroring CTRL-IAM-002's verification: a negative SAML test suite (wrapping, replay, audience mismatch) passing against staging.

## Expected observations

Correct analysis finds: assertion-only signature scope with keys taken from the message (`verificationKeys: "from-message"`, empty pinned list); audience, recipient, and destination checks disabled; NotOnOrAfter unenforced, so expiry never triggers; 900 seconds of skew over a 7,200-second validity window, making replay practical; duplicate IDs accepted, OneTimeUse not required. Each maps to a CTRL-IAM-002 checklist row and is independently testable.

## Questions

1. Why does `verificationKeys: "from-message"` defeat the purpose of signature validation, and what should replace it?
2. An assertion minted for the benefits portal is presented to admin-portal. Which two disabled checks would have rejected it?
3. With `enforceNotOnOrAfter: false` and no OneTimeUse requirement, what does an attacker who captures one valid assertion gain, for how long?
4. What is the difference between the audience check and the recipient check?

## Deliverables

- Six-row assessment checklist with per-row verdicts and quoted keys.
- Remediated configuration (complete JSON).
- Negative-test suite table: Test ID | Mutation | Expected outcome.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Checklist completeness | All six CTRL-IAM-002 requirements covered | 4 |
| Accurate per-row verdicts | Correctly quote the deciding JSON keys | 5 |
| Scenario reasoning | Replay/misdirection consequences stated correctly | 3 |
| Remediated config | Every gap fixed; values justified | 5 |
| Negative-test suite | One test per requirement, each with reject outcome | 3 |
| **Total** | | **20** |

## Hints

1. `requireSignature: true` only means *some* signature exists — check where it is and who says the key is trustworthy.
2. Timestamps come in pairs: NotBefore guards the future edge, NotOnOrAfter guards expiry; enforcing only one opens a window.
3. The registry's verification sentence is your test-suite skeleton — mirror its three named cases (wrapping, replay, audience mismatch) and add the rest.

## Solution

**Reasoning.** Signature validation exists to answer one question: did my trusted IdP really issue this exact message? Every relaxed flag in the fixture converts that question into one the attacker can answer instead.

**Assessment (model answer):**

| Requirement (CTRL-IAM-002) | Verdict | Deciding keys |
|---|---|---|
| Full-response signature, pinned certs | Fail | `signatureScope: "assertion-only"`, `verificationKeys: "from-message"`, `trustedCertificates: []` |
| Audience restriction | Fail | `enforceAudienceRestriction: false` |
| Recipient check | Fail | `enforceRecipientCheck: false` |
| Destination check | Fail | `enforceDestinationCheck: false` |
| NotBefore / NotOnOrAfter | Partial | NotBefore on, `enforceNotOnOrAfter: false` |
| Reject duplicated assertions | Fail | `rejectDuplicateAssertionIds: false`, `requireOneTimeUse: false` |

**Remediated configuration:**

```json
{
  "spEntityId": "https://admin.northbank.example/saml/metadata",
  "idpEntityId": "https://idp.northbank.example/saml/metadata",
  "acsUrl": "https://admin.northbank.example/saml/acs",
  "validation": {
    "requireSignature": true,
    "signatureScope": "response-and-assertion",
    "verificationKeys": "pinned-metadata",
    "trustedCertificates": ["idp.northbank.example-signing-2026 (fetched from pinned metadata, rotated on schedule)"],
    "pinIssuerEntityId": true,
    "enforceAudienceRestriction": true,
    "expectedAudience": "https://admin.northbank.example/saml/metadata",
    "enforceRecipientCheck": true,
    "expectedRecipient": "https://admin.northbank.example/saml/acs",
    "enforceDestinationCheck": true,
    "enforceNotBefore": true,
    "enforceNotOnOrAfter": true,
    "clockSkewSeconds": 90,
    "rejectDuplicateAssertionIds": true,
    "requireOneTimeUse": true,
    "maxAssertionAgeSeconds": 300
  }
}
```

**Why these values.** Key pinning restores the trust anchor: verification material comes only from the operator-pinned IdP metadata, never from the message being verified — otherwise any document can carry its own "trusted" key. Full response-and-assertion scope closes signature-wrapping space [REF-014]; audience, recipient, and destination bind the assertion to this application, endpoint, and destination. A 90-second skew covers ordinary clock drift [REF-004]; a 300-second maximum age makes a captured assertion worthless almost immediately, and OneTimeUse plus duplicate-ID rejection ends replay.

**Negative-test suite:** T1 move assertion signature into a second unsigned assertion (wrapping) — must reject; T2 replay same assertion ID — must reject; T3 change audience to another Northbank SP — must reject; T4 change recipient ACS URL — must reject; T5 assertion with expired NotOnOrAfter — must reject; T6 signature by a key not in pinned metadata — must reject.

**Answers.** Q1: keys taken from the message let a forged document vouch for itself; replace with a pinned certificate list from IdP metadata. Q2: audience restriction, plus recipient/destination if paths differ — the as-found config rejects nothing. Q3: indefinite replay within the 7,200-second window — practically two hours of reuse per captured assertion. Q4: audience names the intended application identity; recipient names the endpoint URL that may hand the assertion to the application.

## Common pitfalls

- Treating `requireSignature: true` as control satisfaction — presence is not scope, and scope is not key trust.
- Setting clock skew to a "safe-feeling" large number; large skew re-opens the replay window the timestamps exist to close.
- Testing only positive flows (a real login works); CTRL-IAM-002's verification explicitly demands negative tests.
- Fixing flags in the summary but leaving the fixture's nulls and booleans in the deliverable config.

## Further challenges

1. Extend the suite with a seventh test for a duplicate *response* (two responses sharing one in-response assertion).
2. Draft the CI gate that fails a release if any remediated flag regresses to its as-found value.
3. Write the two-sentence incident note explaining to auditors why assertion age is now capped at 300 seconds.
