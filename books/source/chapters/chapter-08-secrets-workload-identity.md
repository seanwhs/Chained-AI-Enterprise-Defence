# Chapter 8: Secrets, Configuration, and Workload Identity

## In plain language: Secrets, caches and sessions

> **Picture it like this:** House keys, and the wristband that shows you already paid.

- **What:** Secrets are passwords and keys. A session remembers that you logged in, often in a cache.
- **Why it matters:** Whoever copies either one can act without logging in.
- **When to care:** Whenever software connects to software, or users stay signed in.
- **How to defend:** Use a secrets manager, short lifetimes, a protected cache and a way to revoke everywhere.

```flow
1. Credential is issued
2. It is stored securely
3. It expires quickly
4. It can be revoked at once
```


> **In this chapter** — Configuration files are where credentials go to leak. In the case study, one plaintext password sitting in an administrative configuration block unlocked four core data warehouses — because it was weak, shared, and reused. This chapter covers the full secret lifecycle: managed storage and rotation, pipeline scanning, just-in-time privileged access, and replacing static keys with federated workload identities.

## Learning objectives

- Explain why configuration stores must never serve as credential stores (STAGE-07, THREAT-007).
- Operate a secrets manager with automatic rotation and per-consumer grants (CTRL-SEC-001).
- Run plaintext secret scanning in commits, builds, and documentation, verified by canaries (CTRL-SEC-002).
- Constrain administrative sessions with PAM (privileged access management) and JIT (just-in-time) elevation (CTRL-IAM-005, CTRL-SEC-003), with DETECT-007 watching bulk reads.
- Replace static workload keys with short-lived federated identities (CTRL-SEC-004) and broker-issued dynamic credentials (CTRL-MCP-003).
- Connect shared credentials to blast radius: STAGE-09's one password across four MSSQL warehouses, and CTRL-DATA-001's per-workload identities.

## Key concepts and terminology

| Term | Working definition |
| --- | --- |
| Secret | Any credential that authenticates a human or workload: passwords, keys, tokens, connection strings. |
| Secrets manager (vault) | A service that stores, grants, rotates, and audits secrets with per-consumer access control. |
| Rotation | Scheduled or event-driven replacement of a secret so that any exposed value becomes worthless quickly. |
| Ownership metadata | Vault records naming which service consumes a secret — the difference between rotating in minutes and hunting for weeks. |
| Secret scanning | Automated pattern-based detection of credential material in commits, builds, configurations, and documents. |
| PAM (privileged access management) | Brokering of administrative access with approval, expiry, and session recording — no standing privilege. |
| JIT (just-in-time) elevation | Admin rights granted for a task window and automatically removed afterward (CTRL-IAM-005). |
| Workload identity federation | Platform-issued, short-lived identities replacing static keys for CI/CD and services (CTRL-SEC-004). |
| Dynamic credential | A short-lived, scoped credential issued at runtime, bound to audience and task (the registry's glossary definition). |
| Service account | An identity used by a workload rather than a person; the subject of per-workload identity rules (CTRL-DATA-001). |

## Why it matters

Fact: in STAGE-07, an attacker holding a live administrative session read a configuration block (`MCP_ADW_daily`) that contained plaintext credentials — including a weak password reused elsewhere. Fact: in STAGE-09, that reused password turned out to authenticate to **four** bank MSSQL data warehouses (wh-a through wh-d in our synthetic naming). One secret, four critical systems, and none of them could tell which workload was actually connecting.

The registry's impact statement for STAGE-07 is the best one-paragraph business case in the case study: credential sprawl multiplies the blast radius of one read; rotation is slow because owners are unknown; audit trails cannot say what the credential accessed. Each clause is a control requirement in disguise — sprawl demands a single vault with grants; slow rotation demands ownership metadata and automation; unattributable access demands per-workload identities and monitoring.

**Fact vs. recommendation:** it is a fact that plaintext service credentials in reachable configuration directly enabled stages seven and nine. It is a recommendation — ours and the registry's — to treat every plaintext credential found anywhere (config, code, runbook, ticket) as an incident requiring rotation, not a finding to file.

## When these controls apply

- **Every service that authenticates to anything**: databases, APIs, caches, partner endpoints — all credentials belong in the vault.
- **Whenever configuration is edited or reviewed**: configuration is a credential store unless policy and tooling say otherwise.
- **In every build and documentation pipeline**: scanning runs pre-commit and in CI, on code and on docs.
- **For every administrative capability**: configuration stores, admin consoles, and bulk-export functions are privileged access and need PAM/JIT.
- **Whenever a workload is created**: decide its identity at design time — federated and short-lived, not a static key with a long life.
- **At AI-tool enrollment**: MCP servers that hold database credentials (ASSET-007) inherit everything in this chapter, as Chapter 10 develops.

## How to implement

### From config-file secrets to brokered credentials

```text
 BEFORE (STAGE-07 pattern)            AFTER (controlled secret lifecycle)

 cfg.app.example.internal             vault.secrets.example.internal
  [mcp_adw_daily]                      +-----------------------------------+
  user = svc_report                    | secret: db/warehouse-a/svc_report |
  password = Plaintext!123  < leaks    |   owner: reporting-service        |
  reused on wh-a..wh-d                 |   rotation: 30d + on-demand       |
                                       |   grants: reporting-service ONLY  |
                                       +-----------------------------------+
   admin reads whole config  --->  PAM/JIT session (CTRL-IAM-005, CTRL-SEC-003)
                                   recorded, bulk reads alerted (DETECT-007)
   workload needs credential  --->  broker issues dynamic credential
                                   (CTRL-MCP-003): aud=wh-a.sql.example,
                                   scope=read, exp=+15 minutes (TELEM-009)
   four warehouses share pwd  --->  one identity per workload
                                   (CTRL-DATA-001); cross-host reuse
                                   alerts (DETECT-009)
```

### Put every credential in the vault (CTRL-SEC-001)

The target state per the registry: all service credentials in a managed vault with **automatic rotation**, **per-consumer grants**, and **ownership metadata**; no human-readable service passwords anywhere. Implementation notes:

- Migrate in stages, starting with the highest-value targets (warehouse, middleware, and AI-tool credentials — the ASSET-007 class).
- Record an **owner** for every secret. The registry's STAGE-07 root cause "rotation is slow because owners are unknown" is solved by metadata, not by heroics.
- Grant by consumer identity, least privilege, and audit every read of a secret.
- Verification, per the registry: the credential inventory shows zero static service credentials outside the vault. CIS Controls v8 Control 3 (Data Protection) is the framework anchor for credential lifecycle management.

### Scan everywhere credentials might hide (CTRL-SEC-002)

Scanning is the detective layer that keeps the vault the only home for secrets:

- **Pre-commit hooks and CI scans** over commits, builds, configurations, and documentation for credential patterns.
- **Verify the scanner with a canary**: a planted synthetic secret in a test run must be blocked — the registry's verification test for this control.
- **Attach a secrets incident runbook**: every real finding triggers rotation and a search for reuse (Did this password appear on other systems? That question is exactly how STAGE-09 gets discovered early instead of late).

### Govern administrative sessions (CTRL-IAM-005, CTRL-SEC-003)

STAGE-07 began with a *live administrative session* reading configuration at leisure. Two controls close that door:

- **PAM with JIT elevation**: administrative rights are granted through a broker with approval, expiry, and session recording; no standing privilege. Verification per the registry: no account holds standing admin rights outside approved windows (CIS Controls v8 Control 6 anchors this).
- **Administrative session governance**: constrain and record admin sessions, restrict bulk configuration reads, and alert on unusual admin activity. Verification: a synthetic bulk config read raises an admin anomaly alert. That alert is DETECT-007 in the SOC pipeline, fed by administrative session events (TELEM-002).

### Replace static keys with identity (CTRL-SEC-004, CTRL-MCP-003, CTRL-DATA-001)

The endgame of secrets management is needing fewer long-lived secrets at all:

- **Workload identity federation** (CTRL-SEC-004): platforms issue short-lived identities to CI/CD pipelines and services; the static-key inventory is driven to zero (anchored by NIST SP 800-207's dynamic access with workload identity). MITRE ATT&CK's T1552.001 (unsecured credentials in files) is the failure being prevented; T1078 (valid accounts) is the abuse that follows when prevention fails — both mapped in the registry.
- **Dynamic credential broker** (CTRL-MCP-003): when a workload genuinely needs a database or API credential, a broker issues it bound to an audience, an expiry in minutes, and a tool scope — never standing secrets. Verification: an issued credential fails outside its audience and expiry.
- **One database identity per workload** (CTRL-DATA-001): shared passwords across systems are prohibited; a cross-warehouse credential-reuse test shows denial and an alert (DETECT-009: one database login authenticating from multiple hosts or warehouses). This is the direct antidote to STAGE-09's four-warehouse shared password, and what makes attribution — "which workload connected?" — finally possible (TELEM-010).

## Case-study connection

STAGE-07 sits at the intersection of TB-03 and TB-04: an authorized session crossed from the application zone into the administrative configuration store (COMP-009) and out with plaintext credentials (ASSET-007, classified *restricted*). Its threat is THREAT-007 (plaintext secrets in configuration), its detection DETECT-007 (administrative configuration bulk read), and its control set is this chapter in miniature: CTRL-SEC-001 (vault with rotation), CTRL-SEC-002 (pipeline scanning), CTRL-SEC-003 (session governance), CTRL-IAM-005 (JIT privilege), with CTRL-MID-003 extending vaulting to integration credentials so partner secrets never live in specs or configs either. STAGE-09 is the consequence: THREAT-009 (shared warehouse credential reuse) at trust boundary TB-05, answered by CTRL-DATA-001 (unique per-workload identities), CTRL-DATA-002 (least-privilege authorization planes), CTRL-MCP-003 (brokered, scoped credentials), and DETECT-009 (cross-host reuse alerts). The registry's ATT&CK framing — T1552.001 for the config-file exposure, T1078 for the valid-account abuse — keeps the whole mapping defensive.

## Pitfall Trap Lab 8.1: The Helpful Config Comment Trap

*Conceptual scenario.* An application team ships a configuration file with a commented-out block: a connection string left in "in case we need to roll back," complete with what looks like a test password. The file is internal, the comment says `TODO: remove`, and nobody considers it a secret. A year later, an administrator with broad configuration-read access copies the whole config to a ticket for debugging. The commented credential is now in a ticketing system, a clipboard history, and a support vendor's export — three new homes for a secret nobody remembers existing.

*What reviewers miss.* Reviews look for *active* credentials: keys in environment variables, passwords in connection lines. Comments, examples, and commented-out blocks are invisible to pattern-matched reviews unless scanning covers them explicitly, and they are invisible to humans because they "aren't real." Meanwhile credentials in comments are usually *stale but still valid* — rollback strings tend to point at systems nobody bothered to rotate.

*The defensive fix:*

- Scan comments and documentation, not just active code: pre-commit and CI scanning (CTRL-SEC-002) must cover commented blocks, sample configs, and rendered docs, verified by a canary planted inside a comment.
- Make storage-at-rest impossible-by-default: configuration references secret *paths* in the vault (CTRL-SEC-001); the platform rejects any value that matches credential patterns, including in comments.
- Constrain who can read configurations wholesale in the first place (CTRL-SEC-003) — a bulk config read by an admin should raise DETECT-007 exactly as a bulk data read would.
- Treat every discovered stale credential as live until rotation proves otherwise, then rotate it and record why it existed — the "rollback string" belongs in the vault under an owner, not in a comment under a TODO.

## Common mistakes

- **Configuration as a secret store**, because it is convenient and "only admins can read it."
- **Rotation without ownership metadata**, so rotation stalls and exposed credentials stay valid for months.
- **Scanning code but not configs, docs, tickets, or comments** — the secret finds the one unscanned home.
- **Standing admin rights** on configuration stores, so any session is a harvesting opportunity (the STAGE-07 precondition).
- **Shared service accounts across systems** for operational convenience — one password, many warehouses, zero attribution (STAGE-09).
- **Static API keys with no expiry** in integrations and CI/CD, when federated short-lived identities are available.

## Defensive checklist

- [ ] All service credentials live in the secrets manager; inventory shows zero static credentials outside it (CTRL-SEC-001).
- [ ] Every secret has an owner, a rotation schedule, and per-consumer grants with audited reads.
- [ ] Rotation is automatic and tested; an emergency rotation of any warehouse credential completes within the defined window.
- [ ] Pre-commit and CI secret scanning covers code, configs, documentation, and comments; a canary secret is blocked in every test run (CTRL-SEC-002).
- [ ] A secrets incident runbook exists: rotate, search for reuse, notify owners.
- [ ] Administrative access to configuration stores is brokered through PAM with JIT elevation and session recording (CTRL-IAM-005).
- [ ] Bulk configuration reads are restricted and alerted (CTRL-SEC-003, DETECT-007 on TELEM-002).
- [ ] CI/CD and services use federated, short-lived workload identities; the static-key inventory trends to zero (CTRL-SEC-004).
- [ ] Database and API credentials at runtime come from a broker, bound to audience, minutes-scale expiry, and scope (CTRL-MCP-003).
- [ ] One database identity per workload; cross-host credential reuse is denied and alerted (CTRL-DATA-001, DETECT-009 on TELEM-010).
- [ ] Integration and partner credentials are vaulted, never embedded in specifications or configs (CTRL-MID-003).

## Knowledge checks

1. What three consequences did the registry list for plaintext credentials in the STAGE-07 configuration store?
   **Answer:** Credential sprawl multiplies the blast radius of one read; rotation is slow because owners are unknown; audit trails cannot say what the credential accessed.

2. Why does one shared password across four warehouses (STAGE-09) destroy attribution, and which control fixes it?
   **Answer:** Because any connection using that password is indistinguishable from any other — the warehouses cannot tell which workload is connecting. CTRL-DATA-001 fixes it: one vault-issued, rotated database identity per workload, with cross-host reuse alerting (DETECT-009).

3. What must a dynamic credential from the broker (CTRL-MCP-003) carry, and what is the verification test?
   **Answer:** Audience, expiry in minutes, and tool scope bound into the credential. Verification: an issued credential fails outside its audience and expiry.

4. How do you prove your secret scanner works, per the registry?
   **Answer:** A canary secret planted for CI is blocked in a test run — the scanner must catch a known synthetic credential, or it cannot be trusted to catch real ones (CTRL-SEC-002's verification).

5. What does DETECT-007 watch for, and which control constraint reduces its likelihood first?
   **Answer:** Reading many configuration objects in one administrative session, suggesting credential harvesting from config stores. The preventive constraint is CTRL-SEC-003/CTRL-IAM-005: recorded PAM sessions, restricted bulk configuration reads, and JIT elevation instead of standing admin rights.

## Chapter summary

- Configuration must never be a credential store: STAGE-07 shows one plaintext password becoming four-warehouse access in STAGE-09.
- A secrets manager with rotation, ownership metadata, and per-consumer grants (CTRL-SEC-001) makes exposure short-lived and rotation fast.
- Scanning with canary verification (CTRL-SEC-002) keeps secrets out of code, configs, docs — and comments.
- Privilege to read configurations is privilege to steal credentials: PAM/JIT and session governance (CTRL-IAM-005, CTRL-SEC-003) plus DETECT-007 close that path.
- The destination is fewer secrets, not better-kept ones: federated workload identities (CTRL-SEC-004), brokered dynamic credentials (CTRL-MCP-003), and per-workload database identities (CTRL-DATA-001) with DETECT-009 watching for reuse.

### References and further reading

- [REF-017] OWASP Secrets Management Cheat Sheet — OWASP Foundation
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
- [REF-013] CIS Critical Security Controls, Version 8 — Center for Internet Security
- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls for Information Systems and Organizations — NIST
- [REF-011] MITRE ATT&CK Knowledge Base — MITRE
