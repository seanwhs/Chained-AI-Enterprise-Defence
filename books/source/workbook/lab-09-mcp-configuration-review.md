# Lab 9: MCP Configuration Review

## In plain language: MCP servers and tools

> **Picture it like this:** A power strip that lets an AI assistant plug into tools.

- **What:** The Model Context Protocol (MCP) connects AI applications to tools and data.
- **Why it matters:** An unprotected or over-powered tool lets a mistake or attacker act through the AI.
- **When to care:** Before connecting any agent to real systems.
- **How to defend:** Require authentication, grant narrow scopes, issue short-lived credentials and log every call.

```flow
1. Agent picks a tool
2. Server checks identity
3. Policy checks scope
4. Tool runs and is logged
```


**Maps to:** STAGE-08 · **Registry IDs:** LAB-009, CTRL-MCP-001, CTRL-MCP-002, CTRL-MCP-003, CTRL-MCP-004, CTRL-MCP-005, CTRL-MCP-006 · **Difficulty:** Beginner

> The MCP configuration below is a synthetic teaching fixture. Hostnames, server names, and values are fictional. This is a configuration *review* — you will lint JSON on paper, never connect to any endpoint.

## Scenario

Northbank's AI agent platform (COMP-010) reaches the data warehouse through an MCP server — *MCP* is the Model Context Protocol, an open protocol connecting AI applications to tools and data; the agent-to-tool boundary it defines (TB-06) is the project's defining trust boundary. The synthetic `warehouse-sql` server was deployed "temporarily" with authentication disabled, an `/sse` (server-sent events) endpoint on plain HTTP, and a static warehouse credential with a 24-hour lifetime. In the case study, this is the hole in the boundary: anything that can reach the endpoint can invoke database tools and receive live credentials. Your job: run the project's MCP configuration linter *concepts* (from `apps/mcp-config-linter`) over the as-found config, map findings to controls, remediate each, and verify against DETECT-008.

## Learning objectives

- List the six MCP controls and what each demands of a server configuration.
- Apply linter-style checks (auth, TLS, scopes, TTL, session binding, audit, signing) to a concrete config.
- Remediate every finding in a corrected configuration block.
- Predict what DETECT-008 flags on the as-found config and confirm silence after remediation.

## Prerequisites

- Vocabulary: *SSE endpoint* — a stream-based HTTP transport an MCP server can expose; *tool scope* — a named permission (e.g., `db:read:sales`) a caller must hold for a specific tool; *TTL* — seconds a credential stays valid; *session binding* — tying an MCP session cryptographically to the authenticated caller so a stolen session ID is unusable elsewhere.

## Required synthetic files and fixtures

**Fixture 1 — `warehouse-sql.mcp.example.json`** (synthetic, as-found):

```json
{
  "_synthetic": "Northbank MCP SQL server, as-found (fictional)",
  "serverName": "warehouse-sql",
  "version": "0.9.2-internal",
  "transport": { "type": "sse", "endpoint": "/sse", "bind": "0.0.0.0:8080", "tls": false },
  "authType": "None",
  "tools": [
    { "name": "run_warehouse_query", "descriptor": "inline, unsigned", "scopes": ["db:*"] },
    { "name": "issue_db_credential", "descriptor": "inline, unsigned", "scopes": ["*"] }
  ],
  "credentialMode": { "type": "static", "reference": "MCP_ADW_daily", "ttlSeconds": 86400 },
  "session": { "binding": "none", "maxTtlSeconds": 604800 },
  "audit": { "enabled": false, "correlationIds": false },
  "registry": { "enrolled": false, "owner": null }
}
```

**Fixture 2 — linter rule catalog (from the project's MCP config linter concepts):**

| Rule | Check | Control |
|---|---|---|
| MCPLINT-AUTH | `authType` must be mTLS or OAuth2; `None` fails admission | CTRL-MCP-001 |
| MCPLINT-SCOPE | No wildcards; explicit scopes per tool | CTRL-MCP-002 |
| MCPLINT-CRED | Broker-issued; audience/scope-bound; TTL ≤ 3600 s | CTRL-MCP-003 |
| MCPLINT-SESS | Session bound to authenticated caller; TLS | CTRL-MCP-004 |
| MCPLINT-AUDIT | Invocation/issuance logs: agent identity, correlation IDs | CTRL-MCP-005 |
| MCPLINT-REG | Signed descriptors, owner, version; enrollment required | CTRL-MCP-006 |

## Instructions

1. Walk the fixture rule by rule: pass/fail per linter rule, offending keys, one sentence on the concrete risk (who could do what).
2. Evaluate DETECT-008's logic: `mcp_invocations WHERE authorized = false OR agent_identity IS NULL`; `credential_issuance WHERE issuer_auth = 'None' OR ttl_seconds > 3600`. State which branches fire and with what values.
3. Write the corrected configuration: mTLS via platform-issued certificates, TLS, explicit per-tool scopes, broker-issued credentials (900-second TTL, audience-bound), certificate-bound sessions, audit with correlation IDs, signed descriptors enrolled with an owner.
4. For each change write one *why* sentence — which control it satisfies, what attack it forecloses.
5. Write the two negative tests proving the remediation holds (unauthenticated tool call; out-of-scope tool call), mirroring the registry's verification sentences.

## Expected observations

All six linter rules fail: no caller authentication; wildcard scopes (`db:*`, `*`); a static, shared, 24-hour credential; no session binding on plain-HTTP SSE; no audit trail; no enrollment or owner. DETECT-008 fires on both branches — invocations without agent identity, and issuance with `issuer_auth = 'None'` at `ttl_seconds = 86400`. The corrected config zeroes every finding, and the detection becomes the guard that catches regressions.

## Questions

1. Why does `authType: "None"` turn the whole warehouse zone into the MCP server's blast radius?
2. The `issue_db_credential` tool has scope `*`. What does that scope allow, and why is it worse than `credentials:issue`?
3. A 900-second TTL with audience binding changes what a stolen credential is *worth*. Explain the change in value, not just seconds.
4. After remediation, which linter rule protects against a *new* tool added silently with unsigned descriptors?

## Deliverables

- Linter findings table: rule, pass/fail, offending keys, risk sentence.
- DETECT-008 as-found evaluation (branches and values).
- Corrected configuration (complete JSON).
- Why-sentence per change, mapped to CTRL-MCP IDs.
- Two negative tests with expected outcomes.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Findings table | All six rules assessed with keys and risks | 6 |
| DETECT-008 evaluation | Both branches with concrete values | 2 |
| Corrected config | Every finding remediated; plausible values | 6 |
| Change rationale | Each change mapped to its control | 3 |
| Negative tests | Auth and scope tests with expected rejections | 3 |
| **Total** | | **20** |

## Hints

1. Work top to bottom; every top-level key maps to exactly one linter rule.
2. The TTL check is ≤ 3600 seconds — ask what audience binding adds that even a short TTL does not. MCPLINT-REG is about *provenance*: an unenrolled server has no owner to call when something goes wrong.

## Solution

**Reasoning.** STAGE-08's root causes are a convenience default (auth disabled), unscoped dynamic credentials, no per-tool authorization, and no audit — the registry maps each to a control, and the linter encodes them at configuration time [REF-015], [REF-009] (LLM06:2025 Excessive Agency).

**Findings (model answer).** MCPLINT-AUTH fails (`authType: "None"`): any process reaching port 8080 invokes database tools — an unauthenticated gateway into the warehouse zone (CTRL-MCP-001). MCPLINT-SCOPE fails (`db:*`, `*`): every caller may invoke every tool; the wildcard on a credential issuer is self-service escalation (CTRL-MCP-002). MCPLINT-CRED fails (`static`, `86400`): a shared standing password, valid a day wherever it leaks (CTRL-MCP-003). MCPLINT-SESS fails (`binding: "none"`, `tls: false`): session IDs reusable across callers on cleartext transport (CTRL-MCP-004). MCPLINT-AUDIT fails (`enabled: false`): invocations leave no trace (CTRL-MCP-005). MCPLINT-REG fails (`enrolled: false`, unsigned, ownerless): nothing verifies what tools exist or who owns them (CTRL-MCP-006).

**DETECT-008 as-found.** Both branches fire: `authorized = false OR agent_identity IS NULL`, and `issuer_auth = 'None'` with `ttl_seconds = 86400 > 3600` — though with `audit.enabled = false` the events feeding the rule do not exist. Controls ship telemetry.

**Corrected configuration:**

```json
{
  "serverName": "warehouse-sql",
  "version": "1.0.0",
  "transport": { "type": "sse", "endpoint": "/sse", "bind": "10.60.7.20:8443", "tls": true, "mtls": true },
  "authType": "mTLS (platform-issued workload certificates)",
  "tools": [
    { "name": "run_warehouse_query", "descriptor": "signed@registry-v3", "scopes": ["db:read:wh-a:vw_daily_summary"] },
    { "name": "request_db_credential", "descriptor": "signed@registry-v3", "scopes": ["credentials:issue:wh-a:read-only"] }
  ],
  "credentialMode": {
    "type": "broker-issued", "audience": "wh-a.northbank.example",
    "scopes": ["db:read-only"], "ttlSeconds": 900, "issuanceLogged": true
  },
  "session": { "binding": "client-certificate", "maxTtlSeconds": 1800 },
  "audit": { "enabled": true, "correlationIds": true, "agentIdentity": "required", "sink": "soc-pipeline" },
  "registry": { "enrolled": true, "owner": "ai-platform-team", "descriptorSignatureCheck": true }
}
```

**Why each change.** mTLS refuses callers without platform-issued certificates (CTRL-MCP-001). Explicit deny-by-default scopes: a caller authorized for summaries cannot mint or mutate (CTRL-MCP-002). Broker credentials bound to audience `wh-a`, scope `db:read-only`, 900-second TTL turn a leak from "service account for a day, anywhere" into "read-only on one audience for 15 minutes" (CTRL-MCP-003). Certificate-bound TLS sessions kill session theft (CTRL-MCP-004). Audit with agent identity feeds DETECT-008 via the SOC pipeline (CTRL-MCP-005). Signed, owned descriptors make tool changes reviewable provenance (CTRL-MCP-006).

**Negative tests.** N1 — call any tool without a client certificate: rejected before tool dispatch. N2 — a valid agent certificate holding only `db:read:…` invokes `request_db_credential`: denied and logged with the agent identity (CTRL-MCP-002's verification). DETECT-008 re-check: no branch fires; N1/N2 appear as denied events with identities — the detection sees attempts, not silence.

**Answers.** Q1: with no caller authentication, boundary TB-06 collapses — the server's warehouse authority extends to any process that can open a socket. Q2: `*` allows invoking every tool including credential issuance itself — a caller can authorize itself; `credentials:issue` needs one deliberate grant. Q3: shortness caps time, audience caps place, scope caps power — value collapses from warehouse-wide for 24 hours to read-only on one audience for 15 minutes. Q4: MCPLINT-REG — enrollment with signature verification rejects a new unsigned descriptor.

## Common pitfalls

- Fixing authType but leaving wildcards — authentication without authorization still grants everything to anyone authenticated.
- Shortening the TTL while leaving the credential static and shared; the broker is the control, not the timer.
- Sending audit logs to a local file the server owns; the sink must be the SOC pipeline.
- Treating enrollment as paperwork; unsigned descriptors are how tool descriptions get silently changed.

## Further challenges

1. Draft the admission-policy rule (pseudocode) rejecting any config where `authType == "None"`, per CTRL-MCP-001's verification.
2. Add a second tool to the corrected config and write the two scopes it legitimately needs.
3. Explain to agent developers why their agent presents its own certificate, not the platform's.
