# Lab 1: Identity Trust Review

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


**Maps to:** STAGE-01 · **Registry IDs:** LAB-001, CTRL-IAM-001, CTRL-IAM-002, CTRL-IAM-003, CTRL-IAM-006 · **Difficulty:** Beginner

> All hostnames, usernames, and accounts in this lab are synthetic (`.example` domains, fictional staff). Every step is a paper review. Never run any step against a real system.

## Scenario

You have just joined Northbank, a fictional retail bank, as its first dedicated identity security analyst. Northbank's twelve-stage case study begins at the identity layer, because every later system — workflows, APIs, warehouses, and AI agents — inherits whatever the identity provider decides to believe. Your manager hands you the as-found architecture notes below and asks for a findings report before any tooling is installed. Your job is to read the description, name each weakness, map it to the project's control registry, and explain in plain language how small gaps combine into what the registry calls a *chained failure*: several individually survivable weaknesses merging into one enterprise-level breach.

## Learning objectives

- Explain why the identity provider is the *root of trust* and how identity failures amplify downstream.
- Identify weaknesses in a written architecture description without tooling.
- Map each weakness to a registry control and a control type (preventive, detective, responsive).
- Write a structured findings report with severity, evidence, and control-aligned recommendations.
- Describe *phishing-resistant MFA* and why privileged roles need it.

## Prerequisites

- Reading of Chapter 3 (STAGE-01: Identity trust failure) or equivalent.
- Vocabulary: *identity provider (IdP)* — the service that authenticates users and issues proof of login; *SAML* — Security Assertion Markup Language, an XML federation standard for authentication assertions between IdP and application.
- Pencil and paper or a text editor. No systems are used in this lab.

## Required synthetic files and fixtures

**Fixture 1 — `identity-architecture-notes.example.md`** (fully self-contained, clearly synthetic):

```markdown
# Northbank Identity Architecture — As-Found Notes (SYNTHETIC draft v0.3)
- 163 employees authenticate to the corporate SAML identity provider (idp.northbank.example).
- The administrative web interface (admin-portal) is published at https://admin.northbank.example
  and reachable from the public internet "so executives can log in from anywhere".
- Second factor for everyone, including platform administrators, is an SMS one-time code.
- admin-portal accepts any SAML assertion whose XML signature block verifies. The team says
  "we check the signature, so we're fine." No audience or recipient check; duplicate
  assertions are accepted; the verification certificate is taken from the message itself.
- IdP sign-in logs are exported monthly into a spreadsheet used for HR attendance.
- Break-glass account emergency-admin uses a password stored in a wiki page.
- Sessions last 24 hours; there is no way to force a logout on downstream systems.
```

## Instructions

1. Read the fixture twice; list every sentence describing an identity-relevant behavior or decision (at least six).
2. For each item, classify the gap by control type: **preventive** (should have stopped it), **detective** (should have noticed it), or **responsive** (should have contained it).
3. Map each item to a registry control: CTRL-IAM-001 (phishing-resistant MFA), CTRL-IAM-002 (SAML validation hardening), CTRL-IAM-003 (admin interface restriction), CTRL-IAM-006 (identity anomaly detection). Note where CTRL-IAM-004 (central session revocation) would have helped.
4. Assign each finding a severity (High / Medium / Low). Justify severity by impact on the root of trust and *blast radius* — the set of systems affected if the weakness is used.
5. Draft a findings report using the template: Finding ID | Evidence (quote the fixture) | Weakness in one sentence | Control mapping | Recommendation.
6. Close with a three-sentence executive summary that explains the chained-failure risk in non-technical language.

## Expected observations

Your inventory should surface six gaps: SMS codes for administrators, below CTRL-IAM-001's phishing-resistant (FIDO2/WebAuthn or PIV-class) bar; a signature-only check, short of CTRL-IAM-002's full-response validation, pinned certificates, audience/recipient/destination and timestamp checks, and duplicate-assertion rejection; a public administrative interface (CTRL-IAM-003); monthly spreadsheet review, far from CTRL-IAM-006's near-real-time anomaly detection; a wiki-stored break-glass password; and no ability to revoke sessions (CTRL-IAM-004 is the responsive control).

## Questions

1. Why does "we check the signature" not satisfy CTRL-IAM-002? Name three additional validation requirements the fixture ignores.
2. Which single finding most increases the blast radius of every other finding, and why?
3. Using the fixture's own words, what evidence would you cite for the CTRL-IAM-003 finding?
4. Which control is *detective* rather than preventive, and what synthetic anomaly should it be able to catch?

## Deliverables

- Weakness inventory (numbered list quoting the fixture).
- Findings report table with at least six findings, each with severity and control mapping.
- Three-sentence executive summary.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Complete weakness inventory | All six gaps identified with quoted evidence | 5 |
| Correct control mapping | Each finding mapped to the right CTRL-IAM ID | 5 |
| Control-type classification | Preventive/detective/responsive used correctly | 3 |
| Severity reasoning | Justified via root-of-trust and blast radius | 3 |
| Summary and report quality | Chained-failure logic; structured, fixture-grounded | 4 |
| **Total** | | **20** |

## Hints

1. One fixture line can hide two findings — "reachable from the public internet" and the SMS second factor are different weaknesses about the same door.
2. Read each control's *verification* sentence in the registry; it tells you how to phrase a testable recommendation.
3. Severity should track how far trust propagates from the finding, not how clever the weakness sounds.

## Solution

**Why each step matters.** This is deliberately paper-only: identity gaps are fixed by *naming* them first, and the mapping step forces precision — "improve security" is not a finding; "pin issuer entity IDs and verify signatures over the full response" is.

**Findings report (model answer):**

| ID | Evidence (fixture quote) | Weakness | Control | Sev. | Recommendation |
|---|---|---|---|---|---|
| F-01 | "reachable from the public internet" | Admin interface exposed to untrusted networks | CTRL-IAM-003 | High | Publish on management network or identity-gated path only; external scan confirms unreachability |
| F-02 | "SMS one-time code" for administrators | MFA is not phishing-resistant for privileged roles | CTRL-IAM-001 | High | Enforce FIDO2/WebAuthn hardware-bound authenticators for admin roles [REF-021] |
| F-03 | "any SAML assertion whose XML signature block verifies" | Signature check is not over the full response; certificates taken from the message | CTRL-IAM-002 | High | Validate against pinned IdP certificates only; reject unsigned assertions [REF-014], [REF-004] |
| F-04 | "No audience or recipient check… duplicate assertions are accepted" | Assertion replay and misdirected assertions possible | CTRL-IAM-002 | High | Enforce audience, recipient, destination, NotBefore/NotOnOrAfter; reject duplicate assertion IDs |
| F-05 | "exported monthly into a spreadsheet" | No near-real-time identity monitoring | CTRL-IAM-006 | Medium | Stream IdP events to the SOC pipeline; baseline per role and geography |
| F-06 | "no way to force a logout" | No central revocation; a stolen session lives 24h | CTRL-IAM-004 (responsive) | High | Server-side session state with revocation checks at every gateway |

**Question answers.** Q1: CTRL-IAM-002 requires full-response signature validation, pinned certificates, audience/recipient/destination checks, timestamp enforcement, and duplicate-assertion rejection — the fixture only does a partial signature check. Q2: F-01 plus F-02 — an outsider can mint an administrator session that every downstream system obeys, the definition of a chained failure. Q3: The sentence "published at https://admin.northbank.example and reachable from the public internet"; CTRL-IAM-003's verification is an external scan showing the interface unreachable. Q4: CTRL-IAM-006 is the detective control; it should catch anomalies such as repeated failed signature validations or off-hours administrative logins.

## Common pitfalls

- Accepting "we check the signature" as proof that CTRL-IAM-002 is met — the control's value is in the *scope* of validation, not the presence of a check.
- Treating the detective control (CTRL-IAM-006) as optional; prevention fails sometimes, and detection is the second line.
- Recommending products before naming the control gap; controls are outcomes, tools are means.
- Confusing authentication strength (F-02) with session lifecycle (F-06); neither substitutes for the other.

## Further challenges

1. Draft a DETECT-001-style detection hypothesis for a forged-assertion attempt against the as-found design.
2. Rewrite the break-glass account procedure to satisfy CTRL-IAM-005 (just-in-time privileged access).
3. Sketch the external-scan verification that proves F-01 is closed.
