# Lab 10: Agent Permission Assessment

## In plain language: Agentic AI and RAG

> **Picture it like this:** An open-book exam where someone may have slipped notes into the book.

- **What:** RAG looks up documents to help a model answer. An agent can also take actions.
- **Why it matters:** Text hidden in a document can try to give the model instructions (prompt injection).
- **When to care:** Whenever a model reads content you do not fully control.
- **How to defend:** Vet documents, treat retrieved text as data, limit tools and require approval for risky actions.

```flow
1. Document is scanned
2. It enters the knowledge base
3. Model retrieves it
4. Risky actions need approval
```


**Maps to:** STAGE-08 · **Registry IDs:** LAB-010, THREATAI-001, THREATAI-002, CTRL-MCP-002 · **Difficulty:** Intermediate

> The agent registration record and scope grants below are synthetic. Agent names, owners, and scopes are fictional. You will compare columns on paper — no tools are invoked anywhere.

## Scenario

Northbank's claims department runs an AI agent, `claims-triage-01`, on the AI agent platform (COMP-010). Its job sounds narrow: each morning, read a daily claims summary view in Bank warehouse A, classify pending claims, write triage notes to the claims-ops store, and notify the claims queue. But when it was registered, someone granted tool scopes "so it wouldn't break" — far beyond the task. The registry names this THREATAI-001, *excessive agent permissions*: standing authority beyond the task means any compromise or prompt flaw inherits it. It also sets up THREATAI-002, the *confused deputy*: an agent with legitimate authority tricked into applying it on someone else's behalf. Your job: compare each granted scope against the task's needs, produce the least-privilege scope table, and write the policy CTRL-MCP-002 (tool-scope authorization) will enforce.

## Learning objectives

- Assess agent tool grants against a task statement, distinguishing used, excess, and dangerous authority.
- Apply THREATAI-001's defense: scope per task, time-bound elevation, review grants like human access.
- Apply THREATAI-002's defense: origin-aware authorization — the agent's authority exists to serve the requester, not the agent itself.
- Produce a least-privilege scope table and deny-by-default policy statements for CTRL-MCP-002.

## Prerequisites

- Lab 9 recommended.
- Vocabulary: *least privilege* — granting only what a task needs, for as long as it needs it; *scope* — a named permission string a caller must hold for a tool; *standing grant* — permission persisting whether or not any task needs it. Context: OWASP LLM06:2025 Excessive Agency [REF-009]; least privilege as an access-control principle [REF-003].

## Required synthetic files and fixtures

**Fixture 1 — `claims-triage-01.registration.example.json`** (synthetic):

```json
{
  "_synthetic": "Northbank AI agent platform registration record (fictional)",
  "agentId": "claims-triage-01",
  "ownerTeam": "claims-ops",
  "taskStatement": "Each morning: read the daily claims summary view (read-only) in warehouse A, classify pending claims by category, write triage notes to the claims-ops notes store, and send a summary to the internal claims queue mailbox. No customer-record edits. No access to other warehouses.",
  "grantedScopes": [
    { "tool": "run_warehouse_query",   "scope": "db:*",                   "detail": "all warehouses A-D, read and write" },
    { "tool": "write_warehouse_rows",  "scope": "db:write:*",             "detail": "all warehouses" },
    { "tool": "request_db_credential", "scope": "credentials:issue:*",    "detail": "any audience" },
    { "tool": "read_admin_config",     "scope": "config:read:*",          "detail": "all configuration stores" },
    { "tool": "send_email",            "scope": "smtp:send:*",            "detail": "any recipient" },
    { "tool": "write_notes_store",     "scope": "notes:claims-ops:write", "detail": "correctly scoped" }
  ]
}
```

## Instructions

1. Underline the verbs and objects of need in the task statement: read one view, warehouse A only, classify, write notes to one store, email one queue. Convert each into the minimal scope string it implies.
2. Build the assessment table, one row per grant: Tool | Granted scope | Task-justified scope | Verdict (keep / shrink / revoke) | Risk if abused (one sentence).
3. For each revoke, quote the fixture phrase proving the authority unneeded ("No customer-record edits", "No access to other warehouses").
4. For each shrink, write the replacement scope string, narrowing three axes: *where* (warehouse/view), *how* (read vs write plane), *to whom* (email recipient).
5. Write CTRL-MCP-002's policy statements and the THREATAI-002 origin-aware rule: what must accompany an agent's request so the server knows *on whose behalf* it acts.

## Expected observations

Four grants are revocable outright: `db:write:*` contradicts "No customer-record edits", while `credentials:issue:*` and `config:read:*` serve no task phrase — and that config grant recreates the STAGE-07 harvesting chain, agent-side. Two shrink: `db:*` becomes a read-only, single-view, single-warehouse scope such as `db:read:wh-a:vw_daily_claims_summary`; `smtp:send:*` becomes `smtp:send:internal:claims-queue`. Only `write_notes_store` survives. Scope strings alone are insufficient: the agent must carry the requester's identity with each request.

## Questions

1. Why is a standing `config:read:*` grant worse than it looks, given what Labs 7 and 8 taught about configuration stores?
2. Which two grants would a prompt-injection attempt most profitably abuse, and why does revoking — rather than monitoring — them follow from THREATAI-001's defense?
3. State the confused-deputy failure in one sentence using the email scope as the example.
4. Why does CTRL-MCP-002 require scope review *per release* rather than annually?

## Deliverables

- Task-need inventory (scope strings from the task statement).
- Assessment table (six rows, verdicts, risks).
- Replacement scope strings for shrink cases.
- Policy statements (four to six) and the THREATAI-002 origin-aware rule.

## Assessment criteria

| Criterion | Evidence | Points |
|---|---|---|
| Task-need derivation | Minimal scopes from task phrases | 4 |
| Verdicts | Correct keep/shrink/revoke, all six grants | 4 |
| Risk reasoning | Each verdict justified by abuse consequence | 3 |
| Scope strings | Narrow by warehouse, plane, recipient | 3 |
| Policy statements | Deny-by-default, logging, per-release review | 3 |
| Confused-deputy rule | Origin-aware requirement correctly stated | 3 |
| **Total** | | **20** |

## Hints

1. The task statement is its own least-privilege spec — every grant should trace to a phrase in it; a grant with no phrase is a revoke, evidence already written.
2. When shrinking, narrow all three axes at once: *where*, *how*, *to whom*. For the deputy question, ask who the *requester* is and whether the requester holds the right the agent would exercise.

## Solution

**Reasoning.** THREATAI-001's defense: scope permissions per task, time-bound elevations when a task temporarily needs more, review agent grants like human access — agents are principals, not pets. CTRL-MCP-002 enforces it: explicit scopes, deny-by-default, out-of-scope calls denied and logged with agent identity, review per release. THREATAI-002 adds what scope strings miss: *whose* authority is exercised.

**Task-need inventory (model answer):** `db:read:wh-a:vw_daily_claims_summary` ("read the daily claims summary view … in warehouse A"); `notes:claims-ops:write` ("write triage notes to the claims-ops notes store"); `smtp:send:internal:claims-queue` ("send a summary to the internal claims queue mailbox"). Three scopes — the complete set.

**Assessment table:**

| Tool | Granted | Task-justified | Verdict | Risk if abused |
|---|---|---|---|---|
| run_warehouse_query | `db:*` (A–D, read+write) | `db:read:wh-a:vw_daily_claims_summary` | **Shrink** | A prompt flaw exfiltrates any warehouse; the write plane mutates ledgers |
| write_warehouse_rows | `db:write:*` | none — "No customer-record edits" | **Revoke** | Tampering across all four warehouses |
| request_db_credential | `credentials:issue:*` | none | **Revoke** | Mints credentials to any audience — self-escalation |
| read_admin_config | `config:read:*` | none | **Revoke** | Bulk-reads configuration, harvesting secrets as in STAGE-07 |
| send_email | `smtp:send:*` | `smtp:send:internal:claims-queue` | **Shrink** | Exfiltration to any external recipient via a "summary" |
| write_notes_store | `notes:claims-ops:write` | same | **Keep** | Correctly scoped at registration |

**Policy statements (CTRL-MCP-002):** (1) default for every agent tool call is deny; (2) each invocation is authorized against explicit scopes derived from the agent's task statement and platform identity; (3) denied calls are logged with agent identity, requested scope, correlation ID; (4) grants are reviewed at every agent release, not on a calendar; (5) temporary authority is just-in-time with approval and expiry; (6) no tool holds wildcard scopes — the linter (Lab 9) rejects them at enrollment.

**Origin-aware authorization (THREATAI-002).** Every agent action must carry requester context — which user or process prompted it — and the server must authorize against the *requester's* entitlements intersected with the agent's scopes. The agent may email the claims queue because its task says so; it may not email `external-partner.example` on any requester's say-so, because no claims-ops requester holds that right. Authority serves requesters who could have acted themselves; a request the requester could not make directly fails even though the agent "could."

**Answers.** Q1: configuration stores hold secrets (STAGE-07); a standing bulk-read grant makes the agent a harvesting channel no firewall sees — every read looks "authorized." Q2: `db:*` (direct data access) and `smtp:send:*` (exfiltration channel); THREATAI-001 scopes authority to the task so an injected prompt inherits almost nothing — monitoring assumes you detect abuse, revocation assumes you might not. Q3: "Email this query result to my address" succeeds only because the grant permits any recipient — the deputy is legitimate, the requester is not. Q4: grants drift with every code change, so annual review certifies a version nobody runs; release review certifies what ships.

## Common pitfalls

- Shrinking `db:*` to `db:read:*` — one axis narrowed while all warehouses stay readable is barely least-privilege.
- Revoking only after framing grants as "suspicious"; the fixture's task phrases are already the evidence.
- Authorizing the *agent* instead of the agent-plus-requester pair; that re-opens the deputy.
- Keeping `credentials:issue:*` "for occasional fresh credentials" — genuine need means just-in-time elevation, not a standing scope.

## Further challenges

1. Design the just-in-time elevation for the agent's quarterly ad-hoc backfill: requested, approved, expired, logged.
2. Write the deny-log event schema satisfying CTRL-MCP-002's verification sentence, and sketch one Sigma-style rule over it.
3. Extend the assessment to `claims-copilot`, which drafts customer replies — which of the six grants may it hold at all?
