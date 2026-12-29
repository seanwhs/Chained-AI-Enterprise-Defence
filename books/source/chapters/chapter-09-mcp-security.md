# Chapter 9: MCP Architecture and Security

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


> **In this chapter** — The Model Context Protocol (MCP) is how AI agents reach tools and data, making it the defining trust boundary of AI-native architecture. In the case study, one configuration value — authentication set to `None` — removed that boundary entirely (STAGE-08), turning the AI platform into an unauthenticated gateway into the warehouse zone. Here we walk through MCP architecture and the six controls that make the boundary real.

## Learning objectives

- Define the Model Context Protocol (MCP) and name its core roles: agent (client), MCP server, tools, transports, and sessions.
- Explain the agent-to-tool trust boundary (TB-06) and why it differs from ordinary service-to-service boundaries.
- Apply controls CTRL-MCP-001 through CTRL-MCP-006, including admission checks that reject `authType=None` deployments.
- Design a dynamic credential broker issuing short-lived, audience-bound, tool-scoped credentials.
- Describe session binding, MCP audit logging, and tool registry provenance, and how they feed detection DETECT-008.
- Connect the STAGE-08 failure — the MCP SQL server with `authType=None` and an `/sse` credential flow — to its defensive architecture.

## Key concepts and terminology

| Term | Definition |
| --- | --- |
| MCP (Model Context Protocol) | An open protocol connecting AI applications to tools and data through servers (REF-015). |
| Agent | An AI application that plans and acts; as MCP client it invokes tools. |
| MCP server | A service exposing tools and resources — for example, a SQL query tool wrapped for agents. |
| Tool | A discrete capability (name, description, input schema) an agent can invoke. |
| Transport | The agent-to-server channel: local stdio pipes, or HTTP with Server-Sent Events (SSE) for remote servers. |
| Session | Stateful conversation between one agent and one server, identified by a session ID. |
| Trust boundary (TB) | A border where trust level changes; TB-06 is the agent-to-tool boundary. |
| Dynamic credentials | Short-lived, scoped credentials issued at runtime, bound to audience and task. |
| Tool scope | The explicit resources and actions one tool invocation is authorized to use. |
| TTL (Time To Live) | How long a credential or session stays valid — minutes, in this chapter. |
| Provenance | Verifiable history of an artifact: creator, signer, owner, version. |

## Why it matters

MCP is where agency becomes action. Everything an agent reads or plans only matters when a tool executes — and the MCP server executes. If it does not authenticate callers, *any* process that reaches the endpoint can invoke database tools and receive live credentials; trust silently shifts from "verified identity plus explicit authorization" to "whoever found the port."

In STAGE-08 the AI platform became exactly that: an unauthenticated gateway into the warehouse zone. Every downstream control — warehouse segmentation, data classification, audit — assumed whoever arrived at the database had been vetted upstream. That assumption failed at the MCP layer, and no later control caught it.

There is also an accountability cost. Agents are non-human principals; they cannot be interviewed after an incident. Without logging tool invocations with agent identity and correlation IDs (CTRL-MCP-005), agent-mediated actions are impossible to investigate (THREATAI-010) — you know data changed, but not which agent, tool, or task caused it.

## When these controls apply

Apply the MCP control set whenever an agent can invoke a tool touching real systems: databases, APIs, file stores, workflow engines. They matter most where tools carry authority — query execution, credential issuance, writes — and where the MCP server sits at a zone crossing (AI zone to tool zone, or tool zone to warehouse zone). They apply to staging too: an unauthenticated staging server is a lateral-movement path into production data. And they bind at registration time, not just runtime: tool descriptors, schemas, and server configurations are validated before any agent sees them.

## How to implement

### What MCP actually is (What)

In one sentence: a standard way for AI applications to discover and call tools exposed by servers. An agent connects over a transport — standard input/output (stdio) pipes for same-host tools, HTTP with SSE for remote ones — lists the server's tools, and invokes them by name with structured arguments; sessions keep state across calls. That simplicity is why MCP spreads fast: wrapping a database as an MCP server takes an afternoon. Simplicity cuts both ways — organizations accrue MCP servers quickly, and each is a new door into a backend. Treat every one as a Tier-1 service with API-grade review.

### The agent-to-tool trust boundary (Why it is new)

Classic architecture already has service-to-service boundaries. TB-06 differs in three ways. First, the caller is non-human and non-deterministic: the same agent behaves differently depending on what it has read, including untrusted retrieved content. Second, authority flows *through* the agent: a tool often acts on behalf of an end user, so authorization must answer "for whom, for what task," not just "which service." Third, tool *descriptions* are inputs the model reads, making tool metadata a manipulation channel (THREATAI-008). The registry's defensive architecture for STAGE-08 states the principle: server authentication, per-tool scopes from the calling agent's identity, brokered dynamic credentials, full invocation logging.

```
              Trust boundary TB-06 (agent to tool)
 ┌────────────────────────────┐       ┌───────────────────────────────────┐
 │ AI zone                    │       │ AI tool zone                      │
 │  ┌──────────────┐  mTLS +  │  ┌────▼─────────────┐  short-lived,    │
 │  │ AI agent     │  agent   │  │ MCP SQL server   │  scoped creds    │
 │  │ (identity A) │  token   │─►│ mcp.sql.example  │────────┐         │
 │  └──────┬───────┘          │  └────▲─────────────┘        │         │
 │         │ correlation ID   │       │ per-tool scope check │         │
 │         │                  │       │ CTRL-MCP-001/002     ▼         │
 │         └──────────────────┼─►┌────┴──────────────┐  ┌───────────┐  │
 │                            │  │ MCP audit log     │  │ Credential│  │
 │                            │  │ TELEM-008 / 009   │  │ broker:   │  │
 │                            │  └───────────────────┘  │ audience, │  │
 └────────────────────────────┘                         │ TTL 5 min │  │
                                                        └─────┬─────┘
                                              ┌───────────────▼─────────┐
                                              │ Warehouse zone          │
                                              │ wh-a.sql.example        │
                                              │ (sees only the broker's │
                                              │  scoped login, never    │
                                              │  the agent)             │
                                              └─────────────────────────┘
```

### Require server authentication (CTRL-MCP-001)

*What:* every MCP server authenticates its callers; `authType=None` fails admission checks and is audited as a finding. *Why:* authentication precedes agency — an agent that cannot prove who it is cannot be authorized for anything (THREATAI-006; LLM06 Excessive Agency in the registry's mapping). Implement it as a deployment admission policy: the pipeline that ships MCP servers inspects configuration and rejects anything without mutual TLS (mTLS) or OAuth 2.0 client-credential requirements. This is zero-trust reasoning (REF-001): no request is trusted for its network position. *Trade-off:* mutual authentication adds certificate lifecycle work; broker-issued workload identities (CTRL-SEC-004) keep it manageable.

### Authorize every tool with scopes (CTRL-MCP-002)

Authentication establishes *who*; scopes establish *what*. Each invocation is checked against explicit scopes derived from the agent's identity and current task — never a blanket "may use this server" grant. THREATAI-001 (excessive agent permissions) and THREATAI-007 (over-scoped tool authority) are failures of this control. A reporting agent's query tool might hold `read:sales_facts` for one hour; it should never hold "any database, any table." Review agent grants like human access, with owners and expiry.

### Broker dynamic credentials (CTRL-MCP-003)

Never let an MCP server hand out standing database secrets. A credential broker issues credentials bound to three things: audience (which warehouse), expiry (minutes), and tool scope. The case study's synthetic `MCP_ADW_daily` — a daily, standing credential — is the anti-pattern; THREATAI-009 calls the failure "long-lived, unscoped secrets to whoever reaches the endpoint." The broker logs every issuance (TELEM-009) with audience, scope, and TTL. If a credential leaks, blast radius is one warehouse, narrow scope, five minutes. *Trade-off:* short TTLs mean more broker traffic and a new dependency — the right trade, because the broker is small, central, and auditable while standing secrets are large, distributed, and silent.

### Bind sessions and secure transport (CTRL-MCP-004)

A session ID is bound to the authenticated agent and its TLS channel. If session B presents session A's ID over a different connection, reject it — otherwise a harvested session ID becomes a replayable credential, the same failure class as the case study's cached session tokens in earlier stages.

### Log every invocation (CTRL-MCP-005)

Emit a structured event per invocation (TELEM-008): agent identity, tool, redacted argument summary, session ID, authorization decision, correlation ID, timestamp — streamed to the Security Operations Center (SOC) pipeline (CTRL-MON-001). Detection DETECT-008 flags two failure shapes: invocations with no agent identity, and credential issuances with `issuer_auth='None'` or TTL beyond policy.

### Validate tool registry provenance (CTRL-MCP-006)

Tools enter service through a registry: signed descriptors, named owner, version, schema validation at enrollment. Tool descriptions and schemas are part of the AI supply chain (mapped to LLM03 Supply Chain in the registry), and a misleading description can steer an agent at selection time (THREATAI-008). Provenance also gives the rollback path: when a tool misbehaves, you know which version to revoke.

### Pitfall Trap Lab 9.1: The authType=None Trap

**Scenario (synthetic):** A team wraps an analytics database as an MCP server on `mcp.sql.example` for a two-week proof of concept. To "keep the demo simple" they set `authType=None` and leave the `/sse` dynamic credential endpoint enabled, planning to add authentication "before production." The demo works; the deadline passes; the configuration ships as-is.

**The trap:** `authType=None` is never just a demo setting — it is an unsigned promise that nobody else will find the port. When an admission policy later scans the estate, the finding is not "missing feature" but "unauthenticated gateway to the warehouse zone," exactly the STAGE-08 failure.

**Defensive exercise:** Using the configuration linter from workbook lab LAB-009, review a synthetic MCP server configuration and remediate: require caller authentication (CTRL-MCP-001), replace the standing `MCP_ADW_daily`-style credential with broker-issued short-TTL grants (CTRL-MCP-003), and confirm the fix passes the admission fixture. Verify with DETECT-008 over synthetic telemetry: the unauthenticated invocation and long-TTL issuance events must both fire. Close with the four questions: what did `None` buy (speed), what did it cost (the entire agent-to-tool boundary), when should the gate fire (at deployment, not after), and how does it stay fired (admission policy, checked in, tested)?

## Case-study connection

STAGE-08 anchors this chapter. The MCP SQL server (COMP-011) ran with `authType=None` and an `/sse` dynamic credential flow (THREAT-008); its configuration and credentials are asset ASSET-007. Preventive controls: CTRL-MCP-001 through CTRL-MCP-004, CTRL-MCP-006, and CTRL-API-004 (service-to-service authentication). Detective controls: CTRL-MCP-005 and CTRL-MON-001, realized as DETECT-008 over TELEM-008 and TELEM-009. Downstream consequences continue in STAGE-09 (shared warehouse credentials). Workbook labs LAB-009 and LAB-010, tutorial TUTORIAL-006, telemetry scenario TSCEN-004, tabletop wave TTXW-4, simulator scenario SIM-004, exercise EXERCISE-004, and investigation SOCINV-004 all rehearse this stage.

## Common mistakes

- Treating MCP authentication as a feature flag for later — `authType=None` in staging becomes `authType=None` in production; the CTRL-MCP-001 gate must fire at deployment.
- Scoping at server level instead of tool level: "may talk to the SQL server" is not authorization.
- Issuing credentials dynamic in name only — long TTLs, no audience binding (THREATAI-009); DETECT-008 exists because teams do this.
- Logging tool names but not agent identities, producing an audit trail that cannot answer "which agent did this."
- Enrolling tools without provenance checks, so model-readable descriptions can be edited by the last contributor.
- Assuming the network perimeter protects MCP endpoints — TB-06 exists because reachability is not trust.

## Defensive checklist

- [ ] Every MCP server requires caller authentication; `authType=None` fails the deployment admission policy (CTRL-MCP-001).
- [ ] Each tool invocation is authorized against explicit scopes from agent identity and task (CTRL-MCP-002).
- [ ] Credentials are issued only by the broker, with audience, tool scope, and minute-scale TTL (CTRL-MCP-003).
- [ ] No standing credentials like the synthetic `MCP_ADW_daily` pattern remain; secret scanning confirms it (CTRL-SEC-002).
- [ ] Sessions are bound to the authenticated agent and TLS transport; cross-identity reuse is rejected (CTRL-MCP-004).
- [ ] Every invocation, issuance, and schema change is logged with agent identity and correlation IDs (CTRL-MCP-005, TELEM-008/009).
- [ ] The tool registry stores signed descriptors with owner and version and validates schemas at enrollment (CTRL-MCP-006).
- [ ] DETECT-008 is deployed and tested against synthetic unauthenticated-invocation and long-TTL events.
- [ ] Agent tool grants are reviewed on a schedule with owners and expiries, like human access.
- [ ] A rehearsed response exists for MCP incidents: revoke broker grants, disable the tool, capture the audit trail (CTRL-IR-002).

## Knowledge checks

1. What does trust boundary TB-06 represent, and why is it not just another service-to-service boundary?
   **Answer:** TB-06 is the agent-to-tool boundary between the AI zone and the AI tool zone. It is new because the caller is a non-human, non-deterministic principal exercising authority through tools on behalf of users, and because tool descriptions are model-readable inputs that can be manipulated.

2. A colleague proposes authenticating the agent once and letting every tool use the server's own database login. Which control does this violate, and what is the risk?
   **Answer:** It violates tool-scope authorization (CTRL-MCP-002), mirroring THREATAI-007. One shared login gives every tool blanket database rights, so any single tool flaw or manipulated invocation grants far more than the task requires.

3. List the three bindings a dynamic credential broker applies to every credential it issues.
   **Answer:** Audience (which system it may address), expiry (minute-scale TTL), and tool scope (permitted operations) — plus logging of every issuance per CTRL-MCP-003 and telemetry event TELEM-009.

4. Detection DETECT-008 watches two event shapes. Name both.
   **Answer:** MCP tool invocations with no agent identity (or an unauthorized decision) in TELEM-008, and credential issuances with issuer auth type `None` or TTL beyond policy in TELEM-009.

5. Why must tool descriptions and schemas be validated and signed at registration (CTRL-MCP-006)?
   **Answer:** Descriptions and schemas are inputs the model reads when selecting tools; poisoned metadata manipulates behavior (THREATAI-008), and the registry maps tool metadata to the AI supply chain (LLM03:2025). Signed provenance also enables precise revocation of a bad version.

## Chapter summary

- MCP connects agents to tools via servers over stdio or HTTP/SSE transports with stateful sessions; every MCP server is a Tier-1 doorway into a backend system.
- TB-06 is enforced by six controls: server authentication, per-tool scopes, a credential broker, session binding, audit logging, and registry provenance (CTRL-MCP-001 to 006).
- STAGE-08 shows the full failure: `authType=None`, an open `/sse` credential flow, and standing credentials turned the AI platform into an unauthenticated warehouse gateway.
- Short-lived, audience-bound, tool-scoped credentials cap the blast radius of any single tool or agent compromise.
- Agent actions are investigable only if every invocation carries agent identity and correlation IDs into the SOC pipeline, where DETECT-008 tests the boundary continuously.

### References and further reading

- [REF-015] Model Context Protocol Specification and Security Guidance — Anthropic / open specification
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
- [REF-009] OWASP Top 10 for LLM Applications (2025) — OWASP GenAI Security Project
- [REF-004] NIST SP 800-63B: Digital Identity Guidelines — NIST
- [REF-017] OWASP Secrets Management Cheat Sheet — OWASP Foundation
