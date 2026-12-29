# Chapter 15: Sensitive Data Protection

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


> **In this chapter** — The case study's chain ends where every chain should end: at real customer data and product-code records. The final trust boundary fails not with a bang, but with a header — authorization accepted a spoofable `ApplicationName: MMAB2B` value in place of actual identity (STAGE-12). This chapter covers protecting sensitive data end to end: cryptographic application identity, context-based authorization, DLP and volume analytics, append-only audit integrity, field-level tokenization, and containment readiness.

## Learning objectives

- Explain why client-supplied labels such as an `ApplicationName` header can never substitute for cryptographic identity (CTRL-SP-001).
- Enforce context-based, object-level authorization on every customer-data access (CTRL-SP-002).
- Deploy DLP and volume analytics on data paths, with detections such as DETECT-012 (CTRL-SP-003, CTRL-DATA-005).
- Guarantee audit integrity with append-only storage and chain verification (CTRL-SP-004).
- Tokenize or encrypt sensitive fields so an exposed row is not an exposed identity (CTRL-SP-005).
- Prepare containment and notification for customer-data incidents (CTRL-IR-002, CTRL-IR-003, CTRL-IR-004).

## Key concepts and terminology

| Term | Definition |
| --- | --- |
| PII (Personally Identifiable Information) | Data that identifies a specific person: names, identifiers, contact details, account numbers. |
| pcode records | The case study's product-code record class (synthetic), co-located with customer data in the final stage (ASSET-010). |
| Application identity | The verified identity of a calling application, established by cryptography — an mTLS client certificate or signed assertion. |
| Spoofable header | A client-supplied HTTP header the server trusts for authorization decisions; untrusted by definition (CTRL-SP-001). |
| Object-level authorization | Per-record access decisions: may *this* principal read *this* object, in *this* context (API1:2023, REF-008). |
| Context-based authorization | Decisions combining identity, tenant, declared purpose, and record sensitivity (CTRL-SP-002). |
| DLP (Data Loss Prevention) | Controls that detect and block sensitive content moving where it should not, with tenant-aware policies (CTRL-SP-003). |
| Volume analytics | Alerting on the *quantity* of data accessed — bulk reads are a signal regardless of authorization (DETECT-012). |
| Tokenization | Replacing a sensitive value with a surrogate token; the mapping lives in a hardened vault. |
| Append-only audit | Audit storage permitting writes and reads but never updates or deletes, with hash-chain verification (CTRL-SP-004). |

## Why it matters

Sensitive data is where every earlier weakness is monetized. The registry's impact statement for stage twelve lists the full ledger: regulatory breach exposure, customer harm, mandatory notification, forensic costs, and lasting trust damage — "the full business impact of every earlier weakness, monetized in incidents." The case study's data is regulated: customer records and pcode-related records in a banking context.

The technical story is a study in misplaced trust. Authorization on customer-data access depended on a spoofable `ApplicationName: MMAB2B` header, so presenting the right string substituted for actual identity (THREAT-012). The registry's root causes name four compounding gaps: identity derived from spoofable headers instead of credentials; no context-based authorization by purpose, tenant, or record level; governance lacking DLP and access analytics, so nobody noticed the bulk reads; and audit trails writable by the application under test, so evidence could not be trusted.

For AI-native enterprises there is an added risk: prompts and agent context are data channels too. Sensitive context leaking into prompts and traces (THREATAI-021, mapped to LLM02 Sensitive Information Disclosure) means AI telemetry inherits data-classification obligations, and the confused-deputy pattern (THREATAI-002) means agents applying legitimate authority on the wrong behalf reach exactly these records.

## When these controls apply

Apply sensitive-data controls wherever regulated or high-harm data is stored or processed: customer master data, product-code records, financial records, and any AI pipeline touching them — including prompts, retrieval indexes (Chapter 11), and agent context. The controls bind at design time (identity and authorization model), request time (context checks on every access), continuously (DLP and volume analytics), audit time (append-only integrity), and incident time (containment, notification, recovery validation). If your organization must notify within a fixed deadline, the ability to answer "which records, whose, accessed how" must exist *before* the incident.

## How to implement

### Cryptographic application identity (CTRL-SP-001, the What and Why)

*What:* bind partner applications to cryptographic identities — mutual TLS (mTLS) client certificates or signed assertions — and treat header-supplied application names as untrusted labels only. *Why:* a header is typed by the caller; a certificate is issued by you. The stage's verification criterion is a negative test: customer-data endpoints must reject requests without a verified application credential. Implement it at the gateway — the policy enforcement point of the zero-trust pattern (REF-001): no verified credential, no customer-data route, regardless of what any header says.

```
       Request path for customer data (defensive architecture)
 ┌──────────────────┐  ┌───────────────────────┐  ┌─────────────────────────┐
 │ Partner app      │  │ Gateway (policy PEP)  │  │ Data access layer       │
 │ mmab2b.partner.  │─►│ 1. verify mTLS cert / │─►│ 2. context-based authz: │
 │ example          │  │    signed assertion   │  │    identity × tenant ×  │
 │ "ApplicationName"│  │    → verified         │  │    purpose × record     │
 │  = untrusted     │  │    principal          │  │    sensitivity          │
 │  label only      │  │ 3. volume policy      │  │    (CTRL-SP-002, API1)  │
 └──────────────────┘  └──────────┬────────────┘  └───────────┬─────────────┘
                                  │ 4. emit access event      │ 5. field-level
                                  │    (TELEM-013: principal, │    tokenization of
                                  ▼    record_class, volume)  │ PII/pcode columns
                     ┌───────────────────────────┐            ▼ (CTRL-SP-005)
                     │ Append-only audit store   │   ┌──────────────────┐
                     │ hash-chained; apps cannot │   │ Customer master  │
                     │ rewrite their own audit   │   │ data store       │
                     │ (CTRL-SP-004)             │   └──────────────────┘
                     └────────────┬──────────────┘
                                  ▼
                     SOC pipeline: DETECT-012 volume anomaly
                     (principal IS NULL + record_class customer/pcode
                      + bulk counts → alert; CTRL-MON-001)
```

### Context-based, object-level authorization (CTRL-SP-002)

Authorize every customer-data access using four factors: verified identity, tenant, declared purpose, and record sensitivity. Object-level means the decision is per record class and per record — not per route. The registry maps this to API1:2023 Broken Object Level Authorization (REF-008): a valid route and application are still a breach if records returned exceed what the context justifies. Practical shape: the access layer evaluates purpose against record class (a fulfillment integration may read shipping data, not national identifiers), tenant against record ownership, and sensitivity against the principal's grants. This is also the confused-deputy fix (THREATAI-002): authority applies to the requester's context, not to the calling system in general.

### DLP and volume analytics (CTRL-SP-003, DETECT-012)

Classification comes first (CIS Controls v8 Control 3, REF-013): know which fields are customer, pcode, or warehouse classes. Then two sensors: DLP on data paths with tenant-aware policies, catching sensitive content leaving authorized channels; and volume analytics on access events, catching authorized channels abused at scale. DETECT-012 alerts on customer or pcode record reads where *no verified principal exists* and returned-record volumes exceed threshold — precisely the spoofed-header pattern, visible as "declared application name, high volume, no identity." Test it with synthetic bulk access.

### Append-only audit integrity (CTRL-SP-004)

Audit records for customer access go to append-only storage with hashing or chain verification; the application cannot rewrite its own audit. The stage's root cause — "audit trails writable by the application under test" — is what turns a breach into an unsolvable one, so a recurring job walks the chain and reports gaps. Include the correlation ID in every record so identity, middleware (TELEM-012), and data-access (TELEM-013) events reconstruct a single timeline (CTRL-MON-001).

### Field-level tokenization (CTRL-SP-005)

Tokenize or encrypt sensitive fields — identifiers and pcode-class data — so an exposed row does not equal an exposed identity. Integration systems keep functioning on stable surrogates while the mapping vault holds real values under separate, stricter access. Combine with Chapter 12's row- and column-level restrictions (CTRL-DATA-002) so bulk reads return tokens rather than identities.

### Containment and notification readiness (CTRL-IR-002/003/004)

Rehearse the customer-data incident before it happens. Containment (CTRL-IR-002): isolate the affected segment, disable implicated application identities and service accounts, close the data path. Evidence preservation (CTRL-IR-003): capture audit chains and snapshots with chain-of-custody *before* remediation destroys them. Recovery validation (CTRL-IR-004): rotations complete, monitoring green, audit chain intact before close-out. Notification readiness means the audit store can answer, per customer, which records were accessed, when, and under what (fake) identity — within regulatory deadlines. *Trade-off:* context-based authorization and tokenization add latency and schema discipline; for regulated data the trade is one-sided — a few milliseconds of policy evaluation against regulatory exposure and mandatory notification. Start where harm is highest: identifiers and financial fields.

### Pitfall Trap Lab 15.1: The Spoofable Header Trap

**Scenario (synthetic):** A B2B partner integration (mmab2b.partner.example) calls the customer-data service with an `ApplicationName` header identifying it. The service checks the string against a partner list and grants access accordingly. It works for years — until a request arrives with the right string and no credentials behind it, pulling customer and pcode records in bulk.

**The trap:** the header is a label the *caller* wrote. Checking a self-declared name against a list is authentication theater: the list says "MMAB2B is a real partner," not "this request is from MMAB2B." The final boundary of the case-study chain failed exactly this way (STAGE-12, THREAT-012) — with a header.

**Defensive exercise:** Using workbook lab LAB-015 (sensitive data protection), redesign the synthetic service: require a verified application credential at the gateway (CTRL-SP-001), implement the four-factor context check (CTRL-SP-002), route access events to append-only audit with chain verification (CTRL-SP-004), tokenize identifier columns (CTRL-SP-005). Then run the registry's verification: a header-spoofing negative test must be rejected; a bulk read without a principal must fire DETECT-012; the audit integrity job must validate the chain. Close with the four questions: what did the header check buy (simplicity), what did it cost (object-level authorization on customer data), when should identity be established (at the gateway, before any data decision), and how does it stay established (pipeline negative tests, plus volume analytics as the backstop)?

## Case-study connection

STAGE-12 is this chapter's stage and the chain's terminus: customer data and pcode records (asset ASSET-010) reached through the spoofable `ApplicationName: MMAB2B` header on the B2B partner application (COMP-018, synthetic), crossing boundaries TB-05 and TB-08 (THREAT-012). Preventive controls: CTRL-SP-001 through CTRL-SP-003, CTRL-SP-005, CTRL-API-004 (verified service identity), CTRL-ZT-001 (segmentation). Detective controls: CTRL-SP-004, CTRL-DATA-005, CTRL-MON-001, realized as DETECT-012 over TELEM-013 and TELEM-012. AI threats THREATAI-002, THREATAI-013, and THREATAI-021 mark the AI-specific exposure. Framework mappings: API1:2023 (REF-008), A01:2021 (REF-007), CIS Controls v8 Control 3 (REF-013), MITRE ATT&CK T1078 in defensive framing (REF-011). Workbook lab LAB-015, tutorial TUTORIAL-009, telemetry scenario TSCEN-008, simulator scenarios SIM-007 and SIM-008, exercise EXERCISE-005, and investigation SOCINV-008 rehearse the stage.

## Common mistakes

- Reading an identity header and authorizing on it — a client-supplied string is a label, not an identity; verification must come from cryptography (CTRL-SP-001).
- Authorization at the route level only: "allowed to call the endpoint" is not "allowed to read these records" (CTRL-SP-002, API1:2023).
- Logging data access to a store the application can rewrite — self-writable audit fails exactly when you need it (CTRL-SP-004).
- Monitoring access without monitoring volume — an "authorized" integration pulling a warehouse of records is the classic exfiltration shape; DETECT-012 exists for it.
- Storing sensitive fields in the clear because "the database is internal" — internal is where stages nine and ten happened; tokenize identifiers and pcode-class data (CTRL-SP-005).
- Treating notification as a legal document rather than an engineering capability: if the audit store cannot answer "which records, whose, when," every deadline is at risk.

## Defensive checklist

- [ ] Customer-data endpoints reject any request without a verified application credential; header-spoofing negative tests pass in the pipeline (CTRL-SP-001, CTRL-API-004).
- [ ] Every customer-data access is authorized on identity, tenant, purpose, and record sensitivity — per record class and record (CTRL-SP-002).
- [ ] Customer data is classified, and DLP with tenant-aware policies runs on the data paths (CTRL-SP-003).
- [ ] Volume analytics alert on bulk customer or pcode reads, especially with no verified principal (DETECT-012, TELEM-013).
- [ ] Audit records are append-only and hash-chained; applications cannot rewrite their own audit; an integrity job verifies the chain (CTRL-SP-004).
- [ ] Identifier and pcode-class fields are tokenized or encrypted, with mappings in a hardened vault (CTRL-SP-005).
- [ ] AI paths — prompts, retrieval indexes, traces — inherit data classification and redaction (THREATAI-021, CTRL-SP-003).
- [ ] Correlation IDs link identity, middleware, and data-access events into one investigable timeline (CTRL-MON-001).
- [ ] The containment playbook includes disabling implicated application identities and service accounts (CTRL-IR-002).
- [ ] Evidence preservation with chain-of-custody is rehearsed before remediation (CTRL-IR-003).
- [ ] Recovery validation checks rotations, monitoring, and audit-chain integrity before close-out (CTRL-IR-004).
- [ ] Notification workflows can produce per-customer access answers within regulatory deadlines.

## Knowledge checks

1. Why is an `ApplicationName` header value never sufficient for authorization, even when checked against a partner list?
   **Answer:** The caller supplies the string; the list verifies that the *name* belongs to a real partner, not that the *request* came from them. Identity must come from cryptography — mTLS client certificates or signed assertions — with headers treated as untrusted labels (CTRL-SP-001, THREAT-012).

2. Name the four factors of context-based authorization for customer data under CTRL-SP-002.
   **Answer:** Verified identity, tenant, declared purpose, and record sensitivity — evaluated per record (object-level), the registry's fix for API1:2023 Broken Object Level Authorization and for the confused-deputy pattern (THREATAI-002).

3. What makes DETECT-012's logic well matched to the spoofed-header pattern?
   **Answer:** It correlates the two independent signals of that abuse: customer or pcode record-class reads with no verified principal (`principal IS NULL`) under a declared application name, and returned-record volumes above threshold — "high volume, no identity" (TELEM-013, DETECT-012).

4. What properties must the customer-access audit store have, and why does the application's write access matter?
   **Answer:** Append-only storage with hashing or chain verification, where the application cannot rewrite its own audit (CTRL-SP-004). A store the application under test can modify cannot prove what happened after an incident — integrity must be independent of the system being audited.

5. An incident is confirmed: bulk customer records were accessed via a spoofed identity. Order the response actions and name their controls.
   **Answer:** Preserve evidence first — capture audit chains and snapshots with chain-of-custody (CTRL-IR-003); contain — disable implicated application identities and service accounts, isolate the segment (CTRL-IR-002); recover and validate — complete rotations, confirm monitoring and audit-chain integrity (CTRL-IR-004); throughout, use the audit store to answer per-customer exposure for notification deadlines.

## Chapter summary

- Sensitive data is where the whole chain is monetized; STAGE-12's failure was a spoofable `ApplicationName` header substituting for identity on customer and pcode records.
- Application identity must be cryptographic (CTRL-SP-001), and authorization must be context-based and object-level: identity, tenant, purpose, record sensitivity (CTRL-SP-002).
- Two independent sensors catch abuse: DLP on data paths and volume analytics on access events — "high volume, no principal" is the spoofed-identity signature (CTRL-SP-003, DETECT-012).
- Audit must be append-only and hash-chained, written by infrastructure the application cannot rewrite, with correlation IDs joining every event (CTRL-SP-004, CTRL-MON-001).
- Field-level tokenization caps the harm of any row exposure (CTRL-SP-005), and rehearsed containment, evidence preservation, recovery validation, and notification readiness turn a breach from a catastrophe into an incident (CTRL-IR-002/003/004).

### References and further reading

- [REF-008] OWASP API Security Top 10 (2023) — OWASP Foundation
- [REF-007] OWASP Top 10:2021 — OWASP Foundation
- [REF-013] CIS Critical Security Controls, Version 8 — Center for Internet Security
- [REF-011] MITRE ATT&CK Knowledge Base — MITRE
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
