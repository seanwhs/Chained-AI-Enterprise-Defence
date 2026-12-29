# Chapter 3: SAML, Authentication, Federation, and Session Security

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


> **In this chapter** — Federation is where your enterprise decides who to believe. If that decision is made carelessly — a loosely validated SAML response here, a phishable MFA prompt there, an admin console reachable from anywhere — an attacker can walk in as anyone. And once they hold a session, everything downstream believes them. This chapter covers the controls that keep identity the root of trust rather than the root of failure.

## Learning objectives

- List the validation checks every SAML response must pass: signature, issuer, audience, recipient, destination, and timestamps.
- Explain why phishing-resistant MFA (FIDO2/WebAuthn) is required for privileged access, and what it stops that OTPs (one-time passwords) do not.
- Apply administrative-interface restriction: management networks, identity-gated paths, external scan verification.
- Design a session lifecycle with server-side state, short TTLs, and central revocation (CTRL-IAM-004).
- Connect identity telemetry to detections DETECT-001 and DETECT-002.
- Recognize the signature-wrapping trap conceptually and defend against it with negative testing.

## Key concepts and terminology

| Term | Working definition |
| --- | --- |
| SAML (Security Assertion Markup Language) | An XML-based federation standard for exchanging authentication and authorization assertions between an IdP and a service provider. |
| Assertion | The signed statement "this principal authenticated at this time for this audience" — the unit of federation trust. |
| Audience restriction | A required check that the assertion was issued for *this* service provider, not another. |
| Recipient / Destination | The exact endpoint URL the assertion is addressed to; both must match where the response actually arrived. |
| NotBefore / NotOnOrAfter | The assertion's validity window in time; both bounds must be enforced. |
| Signature wrapping | A family of XML signature tricks in which a validator is made to verify one signed element while accepting different, unsigned content. |
| Phishing-resistant MFA | Multi-factor authentication that cryptographically binds the ceremony to the legitimate site — FIDO2/WebAuthn or PIV-class authenticators — so stolen credentials alone cannot be replayed. |
| Session TTL (time to live) | How long a session remains valid before re-authentication is required. |
| Central session revocation | A single service that invalidates any session everywhere within minutes (CTRL-IAM-004). |
| IdP / SP | Identity provider (issues assertions) / service provider (consumes them). |

## Why it matters

Fact: in the case study, the entire twelve-stage chain begins because one identity trust decision was made badly — a SAML validation weakness (STAGE-01) plus an administrative interface reachable from untrusted networks. The impact, per the registry: forged or replayed assertions are accepted, administrative functionality is reachable without restrictions, and the resulting session inherits excessive scope. Identity is the root of trust for everything else; when it fails, every downstream control is decorating a compromised foundation.

The consequences of weak *session* controls compound identity failures — STAGE-06 shows session material cached at scale, converting one identity incident into mass session compromise, emergency rotation, and regulatory notification considerations.

**Fact vs. recommendation:** it is a fact that SAML validators must check signatures over the full response with audience, recipient, and time bounds (the intent of the OASIS SAML 2.0 core specification, codified as CTRL-IAM-002). It is a recommendation — ours, and the registry's — to run negative tests for signature wrapping in CI (continuous integration), because validation code is easy to get subtly wrong and hard to review by eye.

## When these controls apply

- **Every federation deployment**: whenever an IdP signs users into business applications (TB-02, the edge-to-identity boundary).
- **Privileged and administrative access always**: admin roles get phishing-resistant MFA without exemptions (CTRL-IAM-001).
- **Whenever admin planes exist**: any administrative web interface must be published only on management networks or identity-gated paths (CTRL-IAM-003).
- **From the first session issued**: session lifecycle rules — server-side state, TTLs, revocation — are day-one design, not retrofits.
- **During incident response**: mass session revocation is the first containment lever for identity incidents (CTRL-IR-001).

## How to implement

### The federation crossing, end to end

```text
 USER                       IdP (idp.corp.example)            SERVICE PROVIDER (app.corp.example)
  |  1. authenticate               |                                  |
  |  + phishing-resistant MFA      |                                  |
  |------------------------------->|  2. sign SAML RESPONSE           |
  |                                |     (whole response, pinned key) |
  |  3. POST assertion ----------->|------------------------------->  |
  |                                |                        4. VALIDATE:
  |                                |                        [TB-02]  a. signature over full
  |                                |                                   response vs pinned cert
  |                                |                                   b. issuer/entity ID pinned
  |                                |                                   c. audience = app.corp.example
  |                                |                                   d. recipient/destination = this URL
  |                                |                                   e. NotBefore/NotOnOrAfter window
  |                                |                                   f. no duplicated assertions
  |                                |                        5. create server-side session
  |                                |                        6. register session with
  |                                |                           central revocation service
```

Every lettered check in step 4 is a separate control decision; missing any one reopens a known failure class. Signature verifies integrity, issuer pinning prevents unknown signers, audience and recipient checks stop assertion forwarding between systems, timestamps stop replay of old assertions, and duplicate rejection stops one legitimate assertion being presented as several.

### Validate the assertion like a skeptic

Implement CTRL-IAM-002 in code and configuration:

- Validate XML signatures **against trusted certificates only** — never against a key the response itself supplies.
- Pin the issuer/entity ID of your IdP; reject unknown issuers outright.
- Enforce `NotBefore`/`NotOnOrAfter` with a small, documented clock-skew allowance.
- Reject unsigned assertions and duplicated assertions.
- Check audience, recipient, and destination exactly.
- **Test the negatives**: a CI suite that presents malformed fixtures — wrapping variants, replays, audience mismatches — must fail closed. The registry's own verification criterion for CTRL-IAM-002 is that this negative suite passes against staging.

Configuration review belongs in the same discipline: the project's LAB-001 "Identity trust review" and LAB-002 "SAML configuration assessment" give you checklists to run against your own IdP and relying parties.

### Require phishing-resistant MFA where it counts

CTRL-IAM-001: FIDO2/WebAuthn or PIV-class authenticators for administrative and privileged roles. The mechanism matters: these authenticators sign a challenge that includes the origin of the ceremony, so a credential phished from a lookalike site simply does not work at the real one. Shared-secret factors (OTP codes, push approvals) have no such binding. Enforcement lives in the IdP's per-application authentication policy; nothing privileged is exempt; break-glass accounts use hardware tokens with monitoring. The registry's verification: a policy test shows privileged login fails without a hardware-bound authenticator. NIST SP 800-63B's AAL3 authenticator requirements are the framework anchor here.

### Hide the administrative interface

CTRL-IAM-003 is simple to state and often skipped: publish admin interfaces only on management networks or identity-gated paths — a separate admin hostname behind gateway authentication, network ACLs in front of admin routes — never directly to untrusted networks. Verification is refreshingly concrete: an external attack-surface scan must show the admin interface unreachable. If your admin console answers SYN (connection) packets from the internet, no amount of login hardening fully compensates.

### Design the session lifecycle for revocation

Sessions outlive logins; design them deliberately:

1. **Server-side session state** with a session ID, so the server — not a bearer token — is the source of truth.
2. **Short TTLs** with silent re-authentication where the platform allows it.
3. **Revocation checks at every gateway**, not just at the IdP: a revoked session must die everywhere within minutes.
4. **A revocation API wired into the incident runbook**, drilled with synthetic tokens. CTRL-IAM-004's verification bar is a mass-revocation drill that revokes 100 percent of synthetic sessions within the SLA (service-level agreement).
5. **Minimize what a session carries.** Broad, all-scopes sessions are what made STAGE-01's impact "sessions inherit excessive scope." Issue least-privilege sessions; re-evaluate scope at sensitive actions.

### Watch the identity telemetry

Two registry detections anchor this chapter: DETECT-001 (SAML validation anomaly — signature or audience anomalies in IdP telemetry indicate the federation trust is under attack) and DETECT-002 (off-hours administrative access). Both consume TELEM-001 (SAML authentication events) and TELEM-002 (administrative session events), and CTRL-IAM-006 (identity anomaly detection) operationalizes them. Detection-as-code (CTRL-MON-002) keeps the rules versioned and tested like software.

## Case-study connection

STAGE-01 is this chapter's failure case: incomplete SAML validation, an exposed administrative interface (COMP-003), and no central revocation when anomalies appeared — a chain across TB-01 and TB-02 into the identity zone. STAGE-06 extends it to sessions at rest: the cache (COMP-008) held long-lived JWTs (JSON Web Tokens) in plaintext with no revocation playbook, which is why CTRL-IAM-004 lists both stages among its targets, and why session minimization (CTRL-CACHE-002) gets its own treatment in Chapter 7. The MITRE ATT&CK mapping the registry uses for the federation bypass is T1606.001 (Forge Web Credentials: SAML Tokens), framed defensively: your validator's negative-test suite is the countermeasure.

## Pitfall Trap Lab 3.1: The Signature-Wrapping Trap

*Conceptual scenario.* A service provider team reviews its federation code before go-live. The validator finds a signed element in the incoming XML, verifies the signature successfully, and proceeds. Log review shows signatures verifying on every request, so everyone concludes federation is healthy. What the reviewers miss: a crafted response can carry *more than one* assertion-shaped element — one that the signature actually covers, and another that the parser actually uses. The check passes on the wrong element; the "verified" proof and the "accepted" content are different objects.

*What reviewers miss.* Signing is not the same as binding. A green signature line proves only that *something signed* is present; it does not prove that the element honored is the element signed. Reviews that read the happy path never exercise the ambiguous-parse path, and regression tests built from real responses never contain ambiguity at all.

*The defensive fix* (no exploit steps needed — this is a validation-hygiene problem):

- Verify the signature over the **full response** against a pinned certificate, then assert that the element your code extracts is exactly the element covered by that signature.
- Reject responses containing duplicate or unexpected assertion elements, rather than picking one.
- Enforce audience, recipient, destination, and the NotBefore/NotOnOrAfter window on every request — these checks independently break most wrapping outcomes.
- Add **negative fixtures** to CI (CTRL-IAM-002's verification): ambiguous documents, replays, and audience mismatches must be rejected, and the suite must run on every validator change.

## Common mistakes

- **Verifying a signature *somewhere* in the document** instead of over the full response with a pinned key.
- **Skipping audience/recipient checks** because "the IdP is ours."
- **Granting MFA exemptions** to admin and break-glass accounts for convenience.
- **Publishing the admin interface** on the same hostname and network as production traffic.
- **Long-lived, all-scope sessions** with no server-side state — making revocation impossible after an incident.
- **Treating IdP logs as noise**; DETECT-001 and DETECT-002 exist precisely because anomalies there are the earliest signal.

## Defensive checklist

- [ ] Signatures validated over the full SAML response against pinned, trusted certificates only.
- [ ] Issuer/entity IDs pinned; unknown issuers rejected.
- [ ] Audience, recipient, and destination checks enforced on every assertion.
- [ ] NotBefore/NotOnOrAfter enforced with documented clock-skew allowance.
- [ ] Unsigned and duplicated assertions rejected by policy.
- [ ] Negative SAML test suite (wrapping, replay, audience mismatch) runs in CI against staging.
- [ ] FIDO2/WebAuthn or PIV-class MFA required for all privileged roles, no exemptions.
- [ ] Break-glass accounts use hardware tokens and are individually monitored.
- [ ] Admin interfaces reachable only from management networks or identity-gated paths; external scan confirms unreachability.
- [ ] Sessions have server-side state, short TTLs, and least-privilege scope.
- [ ] Revocation checks enforced at every gateway; mass-revocation drill completed within SLA.
- [ ] TELEM-001/TELEM-002 events stream to the SOC with DETECT-001/DETECT-002 rules enabled.

## Knowledge checks

1. Name the six validation checks a SAML service provider must apply before creating a session.
   **Answer:** Signature verification over the full response against a pinned trusted certificate; issuer/entity pinning; audience restriction; recipient/destination matching; NotBefore/NotOnOrAfter time-window enforcement; rejection of unsigned or duplicated assertions.

2. Why is a hardware-bound authenticator "phishing-resistant" while an OTP code is not?
   **Answer:** FIDO2/WebAuthn and PIV authenticators sign a challenge that cryptographically includes the legitimate origin, so credentials captured at a lookalike site cannot be replayed at the real one. An OTP is a shared secret that works wherever it is presented, so a phished code is fully usable by the thief.

3. What does CTRL-IAM-003 require for administrative interfaces, and how is it verified?
   **Answer:** Admin interfaces are published only on management networks or identity-gated paths, never directly to untrusted networks. Verification: an external attack-surface scan shows the admin interface unreachable.

4. What does the verification criterion for CTRL-IAM-004 (central session revocation) demand?
   **Answer:** A mass-revocation drill that revokes 100 percent of synthetic sessions within the SLA — revocation checks at every gateway, with the revocation API integrated into the incident-response runbook.

5. In one sentence each: what do DETECT-001 and DETECT-002 watch for?
   **Answer:** DETECT-001: signature or audience anomalies in IdP telemetry, indicating the federation trust is under attack. DETECT-002: administrative logins outside the baseline window or from untrusted ranges, indicating compromised identity.

## Chapter summary

- Federation is the root of trust: a SAML validation weakness (STAGE-01) undermines every control downstream, so validation must be strict, pinned, and negatively tested.
- Signature, issuer, audience, recipient, and timestamp checks are independent defenses; each one you skip reopens a known failure class.
- Phishing-resistant MFA for privileged access (CTRL-IAM-001) and hidden admin planes (CTRL-IAM-003) close the two doors STAGE-01 used.
- Sessions must be designed for the day they are stolen: server-side state, short TTLs, least privilege, and central revocation drilled to an SLA (CTRL-IAM-004).
- Identity telemetry is your earliest tripwire — DETECT-001 and DETECT-002 should be live, tested rules, not aspirations.

### References and further reading

- [REF-014] OASIS SAML v2.0 Core Specification — OASIS
- [REF-004] NIST SP 800-63B: Digital Identity Guidelines — Authentication and Lifecycle Management — NIST
- [REF-021] FIDO2 / WebAuthn Specification — FIDO Alliance / W3C
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
- [REF-011] MITRE ATT&CK Knowledge Base — MITRE
