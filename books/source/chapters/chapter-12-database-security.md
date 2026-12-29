# Chapter 12: Database Identity and Warehouse Security

## In plain language: Databases and warehouses

> **Picture it like this:** A records room holding everything, with links to other records rooms.

- **What:** Databases store live data. Warehouses gather large amounts for analysis.
- **Why it matters:** One broad account or cross-database link can expose far more than intended.
- **When to care:** Wherever services or agents query data.
- **How to defend:** Give each caller its own least-privilege account and review links between databases.

```flow
1. Caller authenticates
2. Role limits the tables
3. Query runs
4. Access is audited
```


> **In this chapter** — A data warehouse is only as secure as the identities that connect to it. In the case study's ninth stage, one weak shared password opened all four bank MSSQL warehouses at once — destroying attribution, expanding blast radius, and making rotation a coordinated-downtime event (STAGE-09). This chapter shows how per-workload identities, least-privilege planes, segmentation, rotation, and login monitoring (DETECT-009) fix that class of failure.

## Learning objectives

- Explain why shared database credentials collapse attribution, containment, and rotation all at once.
- Issue one database identity per workload through a secrets broker (CTRL-DATA-001, CTRL-SEC-001).
- Enforce least privilege with separated read, write, and admin planes (CTRL-DATA-002).
- Segment warehouse networks and govern trust crossings (CTRL-ZT-001, TB-05).
- Operate scheduled and incident-driven credential rotation.
- Detect cross-host credential reuse with DETECT-009 over authentication telemetry (TELEM-010).

## Key concepts and terminology

| Term | Definition |
| --- | --- |
| Workload identity | A cryptographic identity assigned to a service or task, enabling per-workload authentication and authorization. |
| Service account | A database login used by an application or job; the anti-pattern is one shared account reused across systems. |
| Least privilege | Granting only the permissions a task requires (NIST SP 800-53 AC-6, REF-003). |
| Read/write/admin planes | Separate authorization tiers: query-only access, data-modification access, and administrative access held apart from daily workloads. |
| Secrets broker / vault | A managed service that stores, issues, and rotates credentials with per-consumer grants and ownership metadata (CTRL-SEC-001). |
| Rotation | Changing a credential on a schedule and on incident, without human memorization. |
| Attribution | The ability to say which workload performed a database action — impossible when everyone shares a login. |
| Blast radius | The set of systems, data, and users affected when a control fails. |
| MSSQL | Microsoft SQL Server, the engine of the case study's four bank warehouses. |
| SOC (Security Operations Center) | The team and tooling that consume telemetry and act on detections. |

## Why it matters

A shared password across warehouses fails three ways at once, and STAGE-09 names each.

Attribution dies: when the same login works on wh-a.sql.example, wh-b.sql.example, wh-c.sql.example, and wh-d.sql.example, none of the four can tell *which workload* is connecting — every audit row says the same account, so after an incident you cannot answer "what did the attacker touch, through which service?" Blast radius maximizes: one secret now unlocks four critical systems, so a single harvest compromises the entire warehouse zone (THREAT-009). Rotation becomes a project instead of a keystroke: changing the shared password requires coordinated downtime across banking systems, so teams defer it and the weak password survives past its shelf life.

The registry's root causes are precise: shared service accounts for operational convenience, weak password generation with no vault-managed rotation, no per-workload identity or segmentation, and login monitoring that cannot flag the same credential from multiple sources. AI adds a fourth reason: agents and MCP tools (Chapter 9) need database access constantly. On shared credentials, every agent compromise inherits warehouse-wide reach; on per-workload identities, the same event is a contained, attributable, rotatable blip.

## When these controls apply

Apply this control set to every database holding regulated or operationally critical data — warehouses, operational stores, and the vector stores promoted in Chapter 11. It binds at provisioning (each new workload gets its own identity before its first connection), at grant time (least-privilege roles, separated planes), at rotation time (scheduled, plus immediately on suspected compromise), and continuously (login monitoring). It applies most urgently where credentials travel: AI platforms, MCP tools, ETL (extract-transform-load) jobs, and any integration crossing a zone boundary.

## How to implement

### One identity per workload (What and How)

CTRL-DATA-001 in one line: one database identity per workload, vault-issued and rotated; shared passwords across systems are prohibited.

```
 Workloads (application / AI zones)     Secrets broker (CTRL-SEC-001)
 ┌──────────────┐  ┌──────────────┐     ┌───────────────────────────┐
 │ ETL job      │  │ MCP SQL tool │     │ one identity per workload │      read plane   write plane
 │ reporting    │  │ analytics    │────►│ vault-issued, TTL-bounded ├───► (SELECT only) (DML only)
 │ service      │  │ agent job    │ req │ automatic rotation        │      admin plane (JIT, recorded)
 └──────┬───────┘  └──────┬───────┘     └────────────┬──────────────┘
        ▼                 ▼                          ▼ per-workload logins
 ┌──────────────────────────────────────────────────────────────────┐
 │ Warehouse zone (TB-05)                                           │
 │ wh-a.sql.example … wh-b … wh-c … wh-d.sql.example                │
 │ network segmentation, default-deny crossings (CTRL-ZT-001)       │
 └──────────────────────────────┬───────────────────────────────────┘
                                │ auth events (TELEM-010)
                                ▼
                  DETECT-009: same login_name from >1 client host
                  or >1 server within the bucket → SOC alert
```

Each workload requests credentials from the broker at connection time; the broker authenticates the workload (ideally via platform workload identity federation, CTRL-SEC-004), returns a short-TTL login scoped to the workload's roles, and logs the issuance. Warehouses never see shared secrets because none exist.

### Separate the planes (Why)

CTRL-DATA-002 requires read/write/admin planes per workload, with row- and column-level restrictions where sensitivity demands. The reasoning is blast-radius arithmetic: a read-only plane can only read, so a compromised reporting job leaks data but cannot alter balances; the admin plane exists only behind just-in-time elevation with approval, expiry, and session recording (the CTRL-IAM-005 pattern). Daily workloads live on the read plane; write grants go to the specific jobs that modify data; admin access is an event, not a state. Row- and column-level restrictions keep customer identifiers visible only to workloads with a need.

### Segment the warehouse zone and rotate on schedule (When)

CTRL-ZT-001 places warehouses in their own zone with default-deny crossing policies (boundary TB-05). Segmentation answers the question identity alone cannot: even with valid credentials, from *where* should this workload connect? The synthetic ETL job connects from the data zone, not a developer laptop; policy engines evaluate identity and context per request rather than trusting network position (REF-001). Rotation lives in the vault (CTRL-SEC-001): automatic, per-consumer, with ownership metadata. Two triggers matter — the calendar (a policy window per credential class) and the incident (immediate rotation of anything plausibly exposed). The registry's verification is concrete: credentials rotate within the policy window, proven by a vault rotation report.

### Monitor logins for reuse (DETECT-009)

The detection hypothesis, restated: one database login authenticating from multiple hosts or warehouses indicates credential theft and reuse. The audit stream (TELEM-010) carries login name, server, client host, result, and timestamp; DETECT-009 groups by login within a time bucket and alerts when the same login name appears from more than one client host or more than one server. This is the defensive counterpart of MITRE ATT&CK T1078 (Valid Accounts, REF-011): adversaries reuse valid credentials, so cross-host reuse is high-signal. It also catches the innocent version — an engineer pointing a new tool at a warehouse with the old shared login — exactly the drift you want to see during migration. *Trade-off:* per-workload identities multiply credentials to govern and migration touches every connecting system; the vault reduces steady-state burden to near zero, and staged migration (AI and ETL paths first) delivers most of the risk reduction early.

### Pitfall Trap Lab 12.1: The Shared Service Account Trap

**Scenario (synthetic):** A platform team provisions four warehouses (wh-a through wh-d.sql.example) and, to keep the first release simple, configures a single service login with one shared password for all four. The password is memorable — and therefore weak. Years later, an AI analytics tool is granted "the warehouse login" for reports. No one can say afterward which systems that login touched.

**The trap:** the shared account feels like an operational convenience but behaves like a single point of failure for four critical systems. Because it is shared, audits cannot attribute actions; because it is weak and static, it survives harvest; because it is everywhere, rotating it requires coordinated downtime across banking systems — so it is never rotated.

**Defensive exercise:** Using workbook lab LAB-012 (database access governance), replace the synthetic shared credential with per-workload identities: register each workload with the vault, issue scoped logins, assign read/write/admin planes, enable automatic rotation (CTRL-DATA-001, CTRL-DATA-002, CTRL-SEC-001). Verify with DETECT-009 over synthetic TELEM-010 events: replay the shared-login scenario and confirm the cross-host alert fires within one bucket; replay the migrated scenario and confirm silence. Close with the four questions: what did sharing buy (a faster first release), what did it cost (attribution, containment, rotation), when should the prohibition bind (at provisioning, per CTRL-DATA-001), and how does it stay bound (vault-only issuance plus the DETECT-009 tripwire)?

## Case-study connection

STAGE-09 is this chapter's stage: a weak shared password reused across the four bank MSSQL warehouses (COMP-012 through COMP-015, asset ASSET-008), harvested in the preceding stage, authenticates to all four (THREAT-009). Preventive controls: CTRL-DATA-001, CTRL-DATA-002, CTRL-SEC-001, CTRL-ZT-001. Detective controls: CTRL-DATA-005 (database access monitoring) and CTRL-MON-001, realized as DETECT-009 over TELEM-010. AI-domain threats THREATAI-009 (unbounded dynamic credentials) and THREATAI-028 (vector database authentication gaps) extend the lesson to AI infrastructure. Workbook lab LAB-012, tutorial TUTORIAL-008, telemetry scenario TSCEN-006, simulator scenario SIM-005, and investigation SOCINV-006 rehearse the stage; the credential theme begins in STAGE-07 (plaintext secrets in configuration).

## Common mistakes

- Sharing one login across systems "temporarily" — temporary becomes permanent the first time rotation would be inconvenient, which is the STAGE-09 story.
- Giving every workload read/write/admin in one role; plane separation exists so a compromised reporting job cannot rewrite balances (CTRL-DATA-002).
- Keeping credentials in configuration files instead of the vault — the case study's harvested secret came from a configuration store (STAGE-07); vault-only issuance plus secret scanning (CTRL-SEC-002) closes that path.
- Rotating only after incidents; scheduled rotation makes incident-time rotation a small step, not a fire drill.
- Collecting login audit events but never correlating them across warehouses — single-warehouse views cannot see reuse.
- Forgetting AI paths: agents and MCP tools are workloads too, and need their own identities, not a borrowed login.

## Defensive checklist

- [ ] No credential authenticates successfully to more than one warehouse — verified by a cross-host login correlation query (STAGE-09 verification criterion).
- [ ] Each workload holds exactly one vault-issued database identity with owner and expiry metadata (CTRL-DATA-001, CTRL-SEC-001).
- [ ] Read, write, and admin planes are separate roles; daily workloads are read-only by default (CTRL-DATA-002).
- [ ] Admin-plane access is just-in-time, approved, expired, and recorded.
- [ ] Row- and column-level restrictions protect the most sensitive columns (CTRL-DATA-002).
- [ ] The warehouse zone is network-segmented with default-deny crossings (CTRL-ZT-001, TB-05).
- [ ] Credentials rotate automatically within the policy window, proven by a vault rotation report.
- [ ] Incident runbooks include immediate rotation of plausibly exposed credentials (CTRL-IR-002, CTRL-IR-004).
- [ ] DETECT-009 is deployed over TELEM-010 and tested with synthetic cross-host reuse.
- [ ] Database audit telemetry joins the correlated SOC pipeline with shared correlation IDs (CTRL-MON-001).
- [ ] AI workloads (agents, MCP tools) hold their own scoped identities rather than borrowed logins.

## Knowledge checks

1. Name the three simultaneous failures a shared warehouse password causes, per STAGE-09.
   **Answer:** Attribution fails (no way to tell which workload connected), blast radius maximizes (one secret unlocks all four warehouses, THREAT-009), and rotation becomes coordinated downtime across banking systems, so the weak credential survives.

2. What are the read, write, and admin planes, and which workloads belong on each?
   **Answer:** Separate authorization tiers under CTRL-DATA-002: read plane (query only) for daily workloads like reporting and analytics; write plane (data modification) only for jobs that change data; admin plane only behind just-in-time, approved, recorded elevation.

3. What exactly does DETECT-009 look for, and in which telemetry event?
   **Answer:** In TELEM-010 database authentication events, it groups by login name within a time bucket and alerts when one login authenticates from more than one client host or more than one server — the credential-theft signature (the defensive counterpart of T1078 Valid Accounts).

4. Why does a secrets broker make per-workload identities operationally affordable?
   **Answer:** The broker stores and rotates credentials automatically with per-consumer grants and ownership metadata (CTRL-SEC-001); workloads request short-TTL logins at connection time, so humans never copy credentials and rotation is continuous rather than a downtime project.

5. An engineer connects a new reporting tool to wh-c.sql.example using the legacy shared login. What should happen?
   **Answer:** The connection succeeds technically, but DETECT-009 flags the login's cross-host or multi-warehouse use; the SOC triages it as policy drift and the migration process issues the tool its own scoped identity — the innocent-reuse case the detection catches early.

## Chapter summary

- Shared warehouse credentials fail three ways at once: no attribution, maximal blast radius, and rotation-as-downtime — the exact chain of STAGE-09.
- The fix is structural: one vault-issued identity per workload (CTRL-DATA-001), least privilege with separated read/write/admin planes (CTRL-DATA-002), and segmented warehouse zone crossings (CTRL-ZT-001, TB-05).
- Rotation belongs to the vault — scheduled and incident-triggered — never to human memory or config files (CTRL-SEC-001).
- Cross-host credential reuse is detectable and high-signal: DETECT-009 over TELEM-010 turns "same login, many systems" into a SOC alert.
- AI workloads inherit these rules: agents and MCP tools get their own scoped identities, connecting warehouse controls back to Chapter 9's broker-issued credentials.

### References and further reading

- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls — NIST
- [REF-011] MITRE ATT&CK Knowledge Base — MITRE
- [REF-017] OWASP Secrets Management Cheat Sheet — OWASP Foundation
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
