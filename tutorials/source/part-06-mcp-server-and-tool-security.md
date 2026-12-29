# Part 6: MCP Server and Tool Security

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


> **What you'll learn** — What the Model Context Protocol (MCP) is, why the agent-to-tool boundary is *the* defining trust boundary of AI-native architecture, and how a single configuration field — `authType: None` — deletes it. You will lint a synthetic MCP server configuration with the repo's `mcp-config-linter` rules, remediate it step by step to a hardened design, and wire up DETECT-008 so the boundary stays observed.

## Prerequisites

- Part 5, which followed the `MCP_ADW_daily` plaintext credential out of the configuration store — this part is where it lands.
- Part 4's workload-identity habit; it becomes "agent identity" here.
- Basic understanding of what an AI agent does: a model-driven program that decides to call *tools* (functions, queries, APIs) to accomplish tasks.

## Learning objectives

- Explain what MCP is and why the agent-to-tool boundary (TB-06) needs server authentication, tool scopes, and session binding.
- Describe the STAGE-08 failure: `authType=None` plus an open dynamic-credential endpoint (THREAT-008) and why it maps to OWASP LLM06:2025 Excessive Agency.
- Remediate a synthetic MCP configuration step by step using the linter's rule families (MCP-AUTH, MCP-DYN, MCP-SEC, MCP-SESS, MCP-AUD, MCP-TLS).
- Apply the control set CTRL-MCP-001..006: authentication, tool scopes, dynamic credential broker, session binding, audit logging, registry provenance.
- State DETECT-008's two alert patterns and the telemetry (TELEM-008/009) behind them.

## Concept

**What** is MCP? The Model Context Protocol is an open protocol connecting AI applications to tools and data via servers (REF-015). An MCP *server* exposes capabilities — here, SQL query tools — to an AI agent platform. The registry's glossary calls it "a defining trust boundary in agentic architecture," and the registry models that boundary as TB-06: *AI agents invoke MCP tools; server authentication, tool scopes, and dynamic credentials define this boundary.* In the case study, the AI agent platform (COMP-010) calls the MCP SQL server (COMP-011), which reaches bank warehouse A (COMP-012).

**Why** is this boundary dangerous to leave open? Because an MCP server is a *confused-deputy amplifier*: an agent with legitimate authority can be tricked into misapplying it, and an unauthenticated server extends that authority to *any reachable process*. STAGE-08's summary: the MCP SQL server was configured with `authType=None` and exposed a dynamic credential flow through an `/sse` endpoint — the agent-to-tool trust boundary *simply did not exist on this path*. THREAT-008 names it *unauthenticated MCP tool access*. OWASP's Top 10 for LLM Applications maps the pattern to LLM06:2025 Excessive Agency (REF-009): agency without authentication. Combined with STAGE-07's harvested `MCP_ADW_daily` credential and a 24-hour token TTL, one open config turns a chatbot into a database client with a day-long lease.

**When** does this become an enterprise problem? The moment tool access outlives the task. Standing secrets (`ttlSeconds: 86400` — 24 hours), wildcard scopes (`"*"`), an `allow-all` tool policy, unbound and shared sessions, and a plaintext password in the same file: each is tolerable in a laptop demo, none is tolerable in a production AI zone. CTRL-MCP-001 makes the rule absolute: *every* MCP server must authenticate callers; `authType=None` fails admission checks and audits before deployment.

**How** does the hardened design work? Six controls in a chain. **CTRL-MCP-001** — authenticate every caller with mTLS (mutual TLS) or OAuth2 client credentials; admission policy scans configs and rejects `authType=None`. **CTRL-MCP-002** — authorize each tool invocation against explicit scopes derived from the calling agent's task and identity; deny-by-default, reviewed per release. **CTRL-MCP-003** — a *dynamic credential broker*: instead of handing out standing secrets, it issues short-lived credentials bound to audience, scope, and expiry in minutes — JWT-shaped tokens carrying `aud`, `scope`, and `exp`, with issuance fully logged. The glossary calls these *dynamic credentials*: short-lived, scoped, issued at runtime, bound to audience and task. **CTRL-MCP-004** — bind MCP sessions to the authenticated agent and transport, rejecting session reuse across identities. **CTRL-MCP-005** — log every tool invocation, credential issuance, and schema change with agent identity and correlation IDs (TELEM-008/009). **CTRL-MCP-006** — register tools with signed descriptors, owner, and version, so agents and auditors can see provenance.

## Worked example

The repo bundles `apps/mcp-config-linter`, which grades MCP configurations with severity-rated rules (MCP-AUTH-001 *no caller authentication*, MCP-DYN-001 *excessive credential lifetime*, MCP-DYN-002 *not audience-bound*, MCP-SEC-001 *inline credential material*, MCP-SESS-001 *sessions not identity-bound*, MCP-TLS-001, MCP-AUD-001, and scope/authorization rules). Here is the bundled **insecure fixture**, published as a synthetic teaching example (the `password` value is a deliberate placeholder in the repo, not a real secret):

```
 INSECURE FIXTURE (apps/mcp-config-linter — synthetic)

 {
   "server": "mcp-sql-01",
   "authType": "None",                                    // (1)
   "url": "http://mcp.internal.example/sse",              // (2)
   "dynamicCredentials": {
     "credentialName": "MCP_ADW_daily",
     "ttlSeconds": 86400,                                 // (3)  24 hours
     "audience": "*"                                      // (4)  anywhere
   },
   "tools": [
     { "name": "warehouse.query", "scopes": ["*"], "admin": false },
     { "name": "warehouse.exec",  "scopes": ["db.*"], "admin": true }
   ],
   "toolPolicy": "allow-all",                             // (5)
   "password": "<literal synthetic placeholder in fixture>",  // (6)
   "session": { "binding": "none", "shared": true },      // (7)
   "audit": { "enabled": false },                         // (8)
   "debug": true, "env": "development"
 }
```

**Remediation, step by step** — each step maps a finding to a control:

1. **Authentication** (`authType: None`): the critical finding. Require mTLS with `requireAgentIdentity: true` — every caller proves who it is (CTRL-MCP-001). This is the load-bearing fix; everything else assumes it.
2. **Transport** (`http://`): plaintext transport for credential-bearing calls. Move to `https://mcp.sql.example/sse` with TLS minimum 1.2 (CTRL-MCP-004's transport half).
3. **Credential lifetime** (`ttlSeconds: 86400`): a day-long lease on a database credential. Route issuance through the broker with `ttlSeconds: 900` — fifteen minutes (CTRL-MCP-003). DETECT-008's threshold is explicit: anything over 3600 seconds is a finding.
4. **Audience binding** (`audience: "*"`): a credential valid anywhere is a master key. Bind it to `audience: "wh-a.sql.example"` — this exact warehouse, and nowhere else (CTRL-MCP-003).
5. **Tool policy** (`allow-all`, wildcard scopes, an admin tool): deny-by-default with named scopes per tool, derived from the agent's task — `warehouse.read` scoped `wh:wh-a:reader`, `warehouse.exec` scoped `wh:wh-a:etl-writer`, no standing admin (CTRL-MCP-002).
6. **Inline credential** (`password` field): configuration as credential store again. The credential lives in the vault; the broker issues per-task leases (CTRL-MCP-003; from Part 5, CTRL-SEC-001).
7. **Session binding** (`binding: none`, `shared: true`): sessions must be cryptographically bound to the client's certificate/token, non-shared, with a timeout (CTRL-MCP-004).
8. **Audit** (`enabled: false`): every invocation and issuance logged with agent identity and correlation IDs to the SOC pipeline (CTRL-MCP-005); `debug: false` in production.

The remediated shape mirrors the repo's hardened fixture:

```
 HARDENED EQUIVALENT (synthetic)

 {
   "server": "mcp-sql-prod",
   "authType": "mtls", "requireAgentIdentity": true,
   "transport": { "tls": true, "minVersion": "1.2" },
   "url": "https://mcp.sql.example/sse",
   "tools": [
     { "name": "warehouse.read", "scopes": ["wh:wh-a:reader"], "admin": false },
     { "name": "warehouse.exec", "scopes": ["wh:wh-a:etl-writer"], "admin": false }
   ],
   "toolPolicy": "deny-by-default",
   "dynamicCredentials": { "broker": "vault://pki/mcp-cred-broker",
                           "ttlSeconds": 900, "audience": "wh-a.sql.example" },
   "session": { "binding": "mTLS-bound", "timeoutMinutes": 30,
                "shared": false, "requireAgentIdentity": true },
   "audit": { "enabled": true, "destination": "soc-pipeline",
              "correlationIds": true },
   "debug": false, "env": "production"
 }
```

And the boundary, end to end:

```
   AI AGENT PLATFORM (COMP-010)          MCP SQL SERVER (COMP-011)      VAULT BROKER
   agent identity: agent://etl-bot       TB-06: agent-to-tool           (CTRL-MCP-003)
        |                                      |                             |
        | 1. mTLS handshake + agent identity   |                             |
        |------------------------------------->|                             |
        | 2. tool call: warehouse.read         | 3. authorize scope          |
        |    (session mTLS-bound, 30 min)      |    wh:wh-a:reader vs task   |
        |                                      |    deny-by-default          |
        |                                      | 4. request credential ----->|
        |                                      |    <- JWT: aud=wh-a.sql.example
        |                                      |       scope=wh:wh-a:reader  |
        |                                      |       exp=+900s   (logged)  |
        |                                      | 5. query warehouse A with   |
        |                                      |    leased credential only   |
        |<-------------------------------------|                             |
        | 6. TELEM-008: invocation record      |  TELEM-009: issuance record |
        |    (agent_identity, tool, authorized,|  (credential_name, audience,|
        |     session_id, correlation_id)      |   scope, ttl, issuer_auth)  |
        |                                      | 7. DETECT-008 watches both  |
```

DETECT-008's hypothesis: tool invocations *without agent identity*, or credentials issued with `authType=None` or a long TTL, indicate a broken MCP boundary. Its logic alerts on `authorized=false` or a null `agent_identity` in TELEM-008, and on issuance records in TELEM-009 where `issuer_auth` is `None` or `ttl_seconds` exceeds 3600. CTRL-MCP-005's verification — sampling shows complete, correlated records — is what makes that detection possible at all.

## Practice exercises

1. **Lint and explain.** Take the insecure fixture above and list every finding you expect from the linter, each with rule family (MCP-AUTH, MCP-DYN, MCP-SEC, MCP-SESS, MCP-AUD, MCP-TLS), severity, and the CTRL-MCP control that resolves it. Then verify your list conceptually against the hardened fixture.
2. **Scope design.** A new agent, `agent://report-bot`, needs read-only access to warehouse A and *no* write access. Write its tool entries and scopes, its broker audience, and the deny decision you expect if it calls `warehouse.exec` — citing CTRL-MCP-002 and the DETECT-008 record that would result.
3. **Broker math.** A task takes up to 40 minutes. Argue for a TTL between 300 and 900 seconds with re-issuance on renewal rather than a single 3600-second token: what attack window closes, and which linter rule and detection thresholds stay satisfied?

## Expected outcomes

You can explain MCP and its trust boundary in one paragraph, and state why `authType=None` is an admission-blocking, critical-severity condition rather than a hardening suggestion. You can remediate a synthetic MCP configuration field by field — authentication, transport, broker-issued 900-second audience-bound credentials, deny-by-default scopes, mTLS-bound sessions, SOC-pipeline audit — and name the control behind each change. You can also describe the two alert patterns of DETECT-008 and the telemetry records that feed them.

## Knowledge check

1. Why does CTRL-MCP-001's mapping to LLM06:2025 Excessive Agency fit this failure?

   **Answer:** Because an MCP server with `authType=None` grants agency — tool execution and credential issuance — to any reachable process with no identity. Excessive agency is power without accountability; authentication is what makes agency attributable and bounded.

2. What three bindings does CTRL-MCP-003's broker put on an issued credential, and what happens outside them?

   **Answer:** Audience, scope, and expiry (minutes). Verification: an issued credential fails outside its audience and expiry — a leaked lease dies in minutes and only works against one warehouse.

3. A pentest-style negative test replays an MCP session ID from a different client certificate. Which control rejects it, and which telemetry record shows the rejection?

   **Answer:** CTRL-MCP-004 (session binding and transport security) — sessions are cryptographically bound to the authenticated agent and transport. TELEM-008 records the invocation with `authorized=false` and the agent identity fields, feeding DETECT-008.

4. What two issuance-related conditions does DETECT-008 flag in TELEM-009?

   **Answer:** Issuance where `issuer_auth` is `None`, or where `ttl_seconds` exceeds 3600 — both indicate a broken dynamic-credential boundary.

## Summary

- MCP connects AI agents to tools and data; the agent-to-tool boundary (TB-06) is defined by server authentication, tool scopes, and dynamic credentials — and STAGE-08 shows it erased by `authType=None` on an `/sse` endpoint.
- Authentication is admission, not hardening: `authType=None` fails deployment checks (CTRL-MCP-001), with mTLS and required agent identity as the fix.
- Standing secrets become leases: a broker issues 900-second, audience-bound, scope-bound credentials and logs every issuance (CTRL-MCP-003); deny-by-default tool scopes tie each invocation to the agent's task (CTRL-MCP-002).
- Sessions bind to the authenticated agent and transport, never shared (CTRL-MCP-004); every invocation and issuance lands in the SOC pipeline with correlation IDs (CTRL-MCP-005), on top of signed, owned tool registry descriptors (CTRL-MCP-006).
- DETECT-008 watches TELEM-008/009 for identity-less invocations, `None` issuer auth, and TTLs over an hour — the tripwire under the boundary.

## What's next

Part 7 turns from the tool boundary to the agent's mind: agentic AI threat modeling and retrieval-augmented generation security.

## References

- [REF-015] Model Context Protocol Specification and Security Guidance — Anthropic / open specification
- [REF-009] OWASP Top 10 for LLM Applications (2025) — OWASP GenAI Security Project
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
