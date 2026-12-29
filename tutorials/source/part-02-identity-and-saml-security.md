# Part 2: Identity and SAML Security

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


> **What you'll learn** — How federation turns a SAML assertion into a session, which validation checks make that conversion trustworthy, and why phishing-resistant MFA changes the economics of credential theft. You will review a synthetic SAML configuration, learn how admin interface exposure and weak session revocation amplify identity failures, and meet the two detections (DETECT-001/002) that watch this boundary.

## Prerequisites

- Part 1's chain model: a trust boundary is a place where verification decides whether a request crosses legitimately.
- Basic familiarity with web authentication concepts (login, session, token). No prior SAML experience needed — everything is defined below.

## Learning objectives

- Explain what SAML is and how assertions become application sessions across the federation trust boundary (TB-02).
- List the validation checks required by hardened SAML processing (CTRL-IAM-002) and why each exists.
- Describe phishing-resistant MFA (CTRL-IAM-001) and the assurance level it targets.
- Explain why administrative interfaces must never be reachable from untrusted networks (CTRL-IAM-003) and how sessions should be revocable everywhere in minutes (CTRL-IAM-004).
- Interpret the identity-layer detections DETECT-001 and DETECT-002 and their telemetry sources.

## Concept

**What** is SAML? SAML — Security Assertion Markup Language — is an XML-based federation standard for exchanging authentication and authorization assertions (REF-014). In plain terms: when you log in to an application, your organization's *identity provider* (IdP — the service that verifies who you are) hands the application a signed digital statement — an *assertion* — saying "this is user X, authenticated at time T." The application (the *service provider*) verifies the signature and, if satisfied, creates a local session. The registry models this crossing as trust boundary TB-02, "Edge to identity zone," and its description says it directly: *validation quality defines identity trust*.

**Why** is this the series' first stage? Because STAGE-01 shows the whole chain starting here. Its title is *identity trust failure*, and the registry's threat description (THREAT-001, *federation trust bypass*) is blunt: weak SAML validation plus exposed administration enables sessions without valid proof of identity. An application that accepts a poorly verified assertion creates sessions out of thin air — and every downstream system then trusts that session. Identity is upstream of everything, which is why identity controls are the highest-leverage defenses in the entire chain.

**When** do SAML validations fail in practice? Whenever implementations treat the XML response as "mostly fine." Hardened validation (CTRL-IAM-002) requires: signature verification over the **full response** against trusted certificates only; pinned issuer/entity IDs; audience, recipient, destination, and timestamp checks (the assertion's `NotBefore`/`NotOnOrAfter` validity window); rejection of duplicated assertions to stop replay; and rejection of unsigned assertions outright. Critically, the control's verification test is a *negative suite*: wrapping, replay, and audience-mismatch test cases must fail cleanly in CI (continuous integration). A validator you have never tried to fool is a validator you cannot trust.

**How** do you defend the humans in the loop? Phishing-resistant MFA (multi-factor authentication). CTRL-IAM-001 requires FIDO2/WebAuthn or PIV-class authenticators — hardware-bound credentials where the browser or device proves possession cryptographically (REF-021) — for administrative and privileged roles. The target assurance level is AAL3 from NIST SP 800-63B (REF-004): authentication resistant to phishing, replay, and impersonation. The economics matter: a stolen password plus a push-approval can be operated remotely by a phisher; a hardware-bound key cannot be used by someone who does not physically hold it. The control explicitly *exempts nothing privileged* and documents break-glass accounts with hardware tokens and monitoring.

Two more controls complete the identity story. **Admin interface exposure** (CTRL-IAM-003): publish administrative interfaces only on management networks or identity-gated paths — never directly to untrusted networks — with external scans confirming unreachability. **Central session revocation** (CTRL-IAM-004): a single service that can revoke any session everywhere within minutes, checked at every gateway, drilled with synthetic tokens. Revocation is what turns an identity incident back into an identity *event* — contained at the layer where it started.

## Worked example

Below is a **synthetic** SAML service-provider configuration of the kind you will review in workbook lab LAB-002. Read it like an auditor: find the missing checks.

```
 synthetic-saml-config.json  (deliberately incomplete — for review)

 {
   "sp": {
     "entityId": "https://app.internal.example/sso",
     "acsUrl": "https://app.internal.example/sso/acs",
     "idpCertificate": "trust-store/idp-signing-01.pem",
     "signatureValidation": "assertion-if-present",     <-- (1)
     "requireSignedAssertions": false,                  <-- (2)
     "validateAudience": false,                         <-- (3)
     "validateRecipient": false,                        <-- (4)
     "validateDestination": false,                      <-- (5)
     "clockSkewSeconds": 3600,                          <-- (6)
     "allowDuplicateAssertionIds": true,                <-- (7)
     "pinIssuer": false,                                <-- (8)
     "session": { "lifetimeMinutes": 720, "idleTimeoutMinutes": 0,
                  "revocationCheck": "none" }           <-- (9)
   }
 }
```

The findings, mapped to controls:

1. Signature validation must cover the **full response**, not "assertion if present" — partial validation invites signature-substitution tricks. (CTRL-IAM-002)
2. Unsigned assertions must be rejected outright. (CTRL-IAM-002)
3–5. Audience, recipient, and destination must match the intended service — an assertion minted for one application must be worthless at another. (CTRL-IAM-002)
6. A 60-minute clock skew effectively disables the `NotBefore`/`NotOnOrAfter` timestamp window; use seconds, not hours. (CTRL-IAM-002)
7. Duplicate assertion IDs must be rejected — that is replay protection. (CTRL-IAM-002)
8. The issuer/entity ID must be pinned to the configured IdP. (CTRL-IAM-002)
9. A 12-hour session with no idle timeout and **no revocation check** is the stage-06 enabler: sessions must be short, and gateways must check a central revocation service on every request. (CTRL-IAM-004)

The identity boundary, end to end, looks like this:

```
  WORKFORCE USER                 IdP (identity zone)            APPLICATION
  (COMP-001)                     (COMP-002)                     + gateways
      |                               |                              ^
      | 1. authenticate               |                              |
      |    (FIDO2/WebAuthn key)       | 2. sign assertion            |
      |------------------------------>|    (full response, pinned    |
      |                               |     issuer, audience,        |
      | 3. assertion delivered        |     timestamps)              |
      |------------------------------------------------------------->|
      |                               |                    4. VERIFY: |
      |                               |                       signature (trusted cert)
      |        TB-02: "validation quality defines identity trust"     |
      |                               |                       audience/recipient/destination
      |                               |                       NotBefore/NotOnOrAfter
      |                               |                       no duplicates, no unsigned
      |                               |                    5. session created (short TTL)
      |                               |                    6. EVERY request: revocation check
      |                               |                       central service per CTRL-IAM-004
```

Two detections watch this flow. **DETECT-001 (SAML validation anomaly)** looks in IdP telemetry (TELEM-001, the SAML authentication event — with fields like `signature_valid`, `audience`, `result`) for signature or audience anomalies, alerting when failures cluster for a user or source within 15 minutes. **DETECT-002 (off-hours administrative access)** correlates administrative session events (TELEM-002) and flags admin logins outside the baseline hours window or from untrusted address ranges — the human-side counterpart to CTRL-IAM-003. Both feed the identity anomaly control CTRL-IAM-006, which also watches impossible travel, dormant accounts, and privilege spikes.

## Practice exercises

1. **Fix the config.** Rewrite the synthetic SAML configuration above so every numbered finding is resolved. For each change, name the control it satisfies and the negative test (wrapping, replay, audience mismatch) that would prove it in CI.
2. **Design the revocation drill.** CTRL-IAM-004's verification states a mass-revocation drill revokes 100 percent of synthetic sessions within the SLA. Write the drill plan: what synthetic sessions you create, how you trigger revocation, what you measure, and what "failure" looks like.
3. **Detection hypothesis.** Write one sentence each for DETECT-001 and DETECT-002 in the form "If X appears in telemetry, then Y." Compare with the registry's hypothesis field: are yours testable against TELEM-001 and TELEM-002 fields?

## Expected outcomes

You can explain how a SAML assertion becomes a session, enumerate the validation checks that make that conversion safe, and argue for hardware-bound authenticators on privileged roles. You can spot an exposed admin interface as an identity problem rather than a networking footnote, and you can state what "revocable in minutes" requires architecturally. Finally, you can read DETECT-001/002 as hypotheses about TELEM-001/002 — the first concrete example of instrumenting a chain link.

## Knowledge check

1. Which validation failures does CTRL-IAM-002's negative test suite explicitly cover, and why test *negatives* in CI?

   **Answer:** Signature-wrapping, replay, and audience-mismatch cases must all be rejected. Negatives are tested because a validator's job is to refuse malicious input; only adversarial test cases prove the refusal logic actually works and keeps working through upgrades.

2. Why is phishing-resistant MFA required specifically for privileged access, and which authenticator classes qualify?

   **Answer:** Privileged sessions unlock the chain's most valuable links, so they are phished first. FIDO2/WebAuthn or PIV-class hardware-bound authenticators qualify (AAL3-class assurance per NIST SP 800-63B); a remote phisher cannot operate a key they do not physically hold.

3. An application creates valid sessions but its gateways never check a revocation service. Which control fails, and what is the operational consequence?

   **Answer:** CTRL-IAM-004 (central session revocation). Consequence: when identity credentials are compromised, "the incident" cannot be ended at the identity layer — stolen sessions stay valid for their full lifetime across all systems.

4. What fields make TELEM-001 suitable for DETECT-001, and what pattern raises the alert?

   **Answer:** TELEM-001 carries `signature_valid`, `audience`, `assertion_id`, `result`, `user`, and `source_ip`. The detection fires when signature-invalid or anomalous results cluster (two or more) for a user or source within 15 minutes.

## Summary

- SAML federation converts signed assertions into sessions; TB-02's rule is that validation quality *defines* identity trust — the first and highest-leverage chain link (STAGE-01, THREAT-001).
- Hardened validation (CTRL-IAM-002): full-response signatures from trusted certificates, pinned issuer, audience/recipient/destination checks, tight timestamps, no duplicates, no unsigned assertions — proven by negative tests in CI.
- Phishing-resistant MFA (CTRL-IAM-001) with FIDO2/WebAuthn hardware-bound keys for all privileged roles removes the phisher's remote leverage.
- Admin interfaces stay off untrusted networks (CTRL-IAM-003), and sessions must be centrally revocable everywhere within minutes (CTRL-IAM-004).
- DETECT-001/002 turn TELEM-001/002 into alerts — identity anomaly detection (CTRL-IAM-006) is the tripwire under the boundary.

## What's next

Part 3 moves one step downstream: keeping workflow identity immutable and your API surface from publishing its own map.

## References

- [REF-014] OASIS SAML v2.0 Core Specification — OASIS
- [REF-004] NIST SP 800-63B: Digital Identity Guidelines — Authentication and Lifecycle Management — NIST
- [REF-021] FIDO2 / WebAuthn Specification — FIDO Alliance / W3C
