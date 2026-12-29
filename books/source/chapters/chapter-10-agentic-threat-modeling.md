# Chapter 10: Agentic AI Threat Modeling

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


> **In this chapter** — Agentic systems fail differently from ordinary applications: authority flows through a non-deterministic principal that reads untrusted content and calls powerful tools. This chapter gives you a repeatable threat-modeling method built on the registry's six AI threat domains and thirty cataloged threats (THREATAI-001 through THREATAI-030), mapped to the OWASP Top 10 for LLM Applications (2025), the NIST AI Risk Management Framework, and MITRE ATLAS at family level.

## Learning objectives

- Explain how agentic threat modeling differs from traditional application threat modeling.
- Name the registry's six AI threat domains — agent, mcp, rag, model-prompt, data-privacy, infrastructure — with an example threat each.
- Apply the THREATAI-001..030 catalog to a real system instead of brainstorming from scratch.
- Map agentic threats to OWASP LLM Top 10 (2025) items (LLM01, LLM02, LLM03, LLM04, LLM06, LLM07), NIST AI RMF functions, and MITRE ATLAS families.
- Walk through a seven-step method: assets, trust boundaries, attack trees, control matrix, testing checklist, incident playbook, risk register.
- Use registry controls and detections — CTRL-MCP-002, CTRL-RAG-002, DETECT-008 — as prebuilt rows of your control matrix.

## Key concepts and terminology

| Term | Definition |
| --- | --- |
| Agentic AI | An AI system that plans and acts by invoking tools, not just producing text. |
| Excessive agency | An agent holds standing authority beyond its current task, so any flaw inherits that authority (THREATAI-001). |
| Confused deputy | An agent with legitimate authority is tricked into applying it on an attacker's behalf (THREATAI-002). |
| Indirect prompt injection | Instructions hidden in retrieved content or tool outputs that hijack an agent at inference time (THREATAI-017). |
| Attack tree | A diagram decomposing a goal (root) into the alternative paths an adversary could take (branches). |
| Control matrix | A table mapping each threat to preventive, detective, and responsive controls. |
| Risk register | A prioritized list of risks with likelihood, impact, treatment, owner, and residual exposure. |
| OWASP LLM Top 10 | The Open Worldwide Application Security Project's critical-risk list for LLM applications, 2025 edition (REF-009). |
| NIST AI RMF | The NIST Artificial Intelligence Risk Management Framework: GOVERN, MAP, MEASURE, MANAGE functions (REF-006). |
| MITRE ATLAS | Adversarial Threat Landscape for AI Systems — adversary tactics against AI systems (REF-012). |

## Why it matters

Traditional threat modeling assumes a human-operated client making requests a developer anticipated. Agentic systems break both assumptions: the principal is a model whose behavior changes with context — including untrusted content retrieved moments ago — and its actions are tool calls with real authority. A persuasive paragraph inside a support ticket can redirect an agent holding database credentials. The chain is what makes this dangerous: weak ingestion plus over-scoped tools plus missing human approval equals an attacker who never touches a keyboard in your environment.

The case study shows the chain. THREATAI-006 (unauthenticated MCP server) combines with THREATAI-009 (unbounded dynamic credentials) in STAGE-08; THREATAI-002 (confused deputy) returns in STAGE-12, where an integration path applies legitimate authority on the wrong behalf. None of these weaknesses is exotic — each is an ordinary misconfiguration that becomes extraordinary when an agent stands behind it.

Frameworks exist so you do not start from a blank page: OWASP LLM Top 10 (2025) names the recurring risk classes, the AI RMF organizes the program into GOVERN, MAP, MEASURE, and MANAGE, and ATLAS catalogs how adversaries approach AI systems. The registry binds all three to concrete controls and detections; your job is to run the method honestly against your architecture.

## When these controls apply

Run this method whenever you design, buy, or materially change an agentic system: a new agent, tool, or data source; a model upgrade; a new tenant. Re-run it on a schedule (quarterly is a common baseline) and always after an incident. The output is not a document for its own sake — the control matrix feeds your backlog, the testing checklist feeds your pipeline, the playbook feeds incident response, and the risk register feeds management reporting under the AI RMF's MANAGE function.

## How to implement

### The six-domain threat catalog (What)

The registry organizes its thirty AI threats into six domains. Work domain by domain so nothing is skipped:

| Domain | Registry threats | Headline examples |
| --- | --- | --- |
| agent | THREATAI-001..005 | Excessive permissions; confused deputy; trusting tool outputs; session/context leakage; missing human approval boundaries |
| mcp | THREATAI-006..010 | Unauthenticated MCP server; over-scoped tool authority; tool description poisoning; unbounded dynamic credentials; missing audit trail |
| rag | THREATAI-011..015 | Poisoned ingestion; ingestion without classification; cross-tenant retrieval leakage; embedding-store access gaps; broken citation provenance |
| model-prompt | THREATAI-016..020 | Direct and indirect prompt injection; system prompt disclosure; insecure output handling; model drift |
| data-privacy | THREATAI-021..025 | Sensitive context in prompts; excessive log retention; cross-tenant exposure in shared AI services; unredacted telemetry; residency violations |
| infrastructure | THREATAI-026..030 | Model gateway abuse; GPU/tenant isolation failure; vector database authentication gaps; model artifact supply chain; sandbox egress abuse |

### Mapping to external frameworks (Why)

Mapping is translation, not ceremony: engineers think in controls, auditors in frameworks. The registry maps threats to six OWASP LLM Top 10 (2025) items: LLM01 Prompt Injection (THREATAI-016, 017), LLM02 Sensitive Information Disclosure (THREATAI-013, 021), LLM03 Supply Chain (THREATAI-008, 029), LLM04 Data and Model Poisoning (THREATAI-011), LLM06 Excessive Agency (THREATAI-001, 002, 006), and LLM07 System Prompt Leakage (THREATAI-018). Program activities follow the AI RMF functions: GOVERN sets approval classes and accountability, MAP produces your asset-and-boundary inventory, MEASURE tests the controls, MANAGE treats residual risk. ATLAS is used at family level to sanity-check that attack trees cover how real adversaries approach AI systems.

### Step 1: Assets (What can be harmed)

List what the agent system touches, in business terms: customer records, warehouse data, credentials and sessions, workflow definitions, model artifacts, the agent's own context. The registry's asset list is a proven starter set — for example ASSET-007 (MCP configuration and database credentials) and ASSET-010 (customer and product-code records).

### Step 2: Trust boundaries (Where trust changes)

Draw every crossing where trust changes: internet to edge (TB-01), identity to application (TB-03), application to data (TB-04), cross-warehouse (TB-05), agent to tool (TB-06), sandbox egress (TB-07), partner to middleware (TB-08). Place each agent, tool, and index on one side or the other. A threat that never crosses a boundary you control is someone else's problem; one that crosses three is your top priority.

### Step 3: Attack trees (How it chains)

Pick a root goal and decompose it into OR-branches. Keep it architectural — paths, not payloads.

```
Root goal: agent applies its authority on an attacker's behalf
│  (confused deputy, THREATAI-002)
│
├─ OR: Influence what the agent reads
│   ├─ Indirect prompt injection in retrieved content (THREATAI-017, LLM01)
│   ├─ Poisoned ingestion source in the knowledge base (THREATAI-011, LLM04)
│   └─ Misleading tool description at selection time (THREATAI-008, LLM03)
│
├─ OR: Abuse what the agent may do
│   ├─ Over-scoped tool authority (THREATAI-007, LLM06)
│   ├─ Unbounded dynamic credentials (THREATAI-009)
│   └─ Unauthenticated MCP server accepts any caller (THREATAI-006)
│
└─ OR: Slip past the last brake
    ├─ No human checkpoint on irreversible actions (THREATAI-005)
    ├─ Tool outputs treated as ground truth (THREATAI-003)
    └─ Session or context leakage across users (THREATAI-004)
```

Each leaf should map to at least one registry threat. If a leaf maps to none, you found a gap in your model — or a genuinely novel threat to feed back into your catalog.

### Step 4: Control matrix (What stops it)

For every leaf, record preventive, detective, and responsive controls with real IDs. Example rows from the registry:

| Threat | Preventive | Detective | Responsive |
| --- | --- | --- | --- |
| THREATAI-006 unauthenticated MCP server | CTRL-MCP-001 | DETECT-008 | CTRL-IR-002 |
| THREATAI-007 over-scoped tools | CTRL-MCP-002, CTRL-MCP-003 | CTRL-MCP-005 audit review | CTRL-IR-002 |
| THREATAI-013 cross-tenant retrieval | CTRL-RAG-002, CTRL-SP-002 | CTRL-MON-001 correlation | CTRL-IR-002 |
| THREATAI-017 indirect injection | CTRL-RAG-001, CTRL-MCP-002 | CTRL-RAG-003 provenance review | CTRL-IR-002 |
| THREATAI-029 artifact supply chain | CTRL-MCP-006, CTRL-SEC-002 | Integrity verification | CTRL-IR-004 |

An empty detective column is an honest statement that you are flying blind on that threat — escalate it.

### Step 5: Testing checklist (Does it stop it)

Turn each control into a falsifiable test, in the registry's verification style: an unauthenticated MCP deployment fails admission; broker credentials expire within policy TTL and refuse the wrong audience; a synthetic injected document is quarantined at ingestion; a query against another tenant's records is denied and logged; a bulk customer-data read fires DETECT-012. Negative tests matter most — prove the control rejects, not just that it exists.

### Step 6: Incident playbook (When a control fails)

Pre-write the agent-incident response: revoke the agent's tool grants and broker credentials, disable affected tools, preserve the MCP audit trail (CTRL-MCP-005) before rotation destroys evidence, and review provenance to find which retrieved content or tool version steered the agent. Workbook lab LAB-010 (agent permission assessment) doubles as post-incident hygiene: re-derive least-privilege grants from the task, not from what the agent had.

### Step 7: Risk register (What remains)

Record likelihood, impact, treatment, owner, and residual exposure per threat. Score residuals against business impact, not model quality: an injection that only makes the agent write friendlier poetry is low risk; the same injection when the agent holds warehouse credentials is program-level risk. Review at every model upgrade — THREATAI-020 (model and version drift) changes the risk surface silently. *Trade-off:* the method costs engineer-days per system; the registry catalog amortizes that cost, so your team spends effort on judgments only your architecture can answer.

## Case-study connection

This chapter spans the case study; its anchors are STAGE-08 (THREATAI-006, -007, -009, -010 in the mcp domain), STAGE-10 and STAGE-12 (THREATAI-002 confused deputy), and STAGE-12 for the rag and data-privacy domains (THREATAI-011, -012, -013, -021). Control-matrix examples reuse CTRL-MCP-001..006, CTRL-RAG-001..004, CTRL-SP-002..005, and CTRL-MON-001, plus detections DETECT-008 and DETECT-012. Workbook labs LAB-009 and LAB-010 and objective OBJ-007 (MCP and agentic authorization) are the hands-on companions.

## Common mistakes

- Modeling the model and forgetting the tools — the dangerous decisions happen at tool invocation; scope your analysis to what agents can *do*.
- Treating prompt injection as the only threat; THREATAI-001..005 cause incidents with no injection at all.
- Writing attack trees with exploit details instead of architecture — trees should be safe to share org-wide.
- Copying framework mappings into a slide and stopping there; a mapping without a named control and a passing test is decoration.
- Skipping the risk register, so the team works on the most interesting threat instead of the most expensive one.
- Never revisiting the model; model upgrades (THREATAI-020) and new tools change the surface silently.

## Defensive checklist

- [ ] A current threat model exists for every agentic system, with assets and trust boundaries drawn (steps 1–2).
- [ ] Attack trees reference registry threat IDs; unmapped leaves are triaged into the catalog (step 3).
- [ ] Every threat row has at least one preventive and one detective control with real IDs (step 4).
- [ ] Each control has a passing negative test in the pipeline; unverified controls are flagged in the register (step 5).
- [ ] The agent incident playbook names who revokes grants, disables tools, and preserves MCP audit logs (step 6).
- [ ] The risk register records residual exposure per threat and is reviewed quarterly and after incidents (step 7).
- [ ] Agent permissions derive from tasks and are reviewed like human access (THREATAI-001, CTRL-MCP-002).
- [ ] Approval classes are defined: reversible actions auto-execute; irreversible ones require recorded human approval (THREATAI-005).
- [ ] Retrieved content is treated as data, never instructions, at ingestion and invocation (THREATAI-017).
- [ ] Model gateway callers are authenticated and quota-ed per identity (THREATAI-026, CTRL-API-002, CTRL-API-004).

## Knowledge checks

1. Name the registry's six AI threat domains and one threat from each.
   **Answer:** agent (THREATAI-002 confused deputy), mcp (THREATAI-006 unauthenticated MCP server), rag (THREATAI-013 cross-tenant retrieval leakage), model-prompt (THREATAI-017 indirect prompt injection), data-privacy (THREATAI-021 sensitive context leakage into prompts), infrastructure (THREATAI-029 model artifact supply-chain risk).

2. Why is "confused deputy" a better mental model than "hacked account" for many agent incidents?
   **Answer:** The agent retains legitimate authority throughout — nothing is stolen. Legitimate authority is misapplied on the attacker's behalf, so the fix is origin-aware authorization: authority applies to the requester, not the agent (THREATAI-002).

3. Which OWASP LLM Top 10 (2025) items appear in the registry's mappings, and what does LLM06 cover?
   **Answer:** LLM01 (prompt injection), LLM02 (sensitive information disclosure), LLM03 (supply chain), LLM04 (data and model poisoning), LLM06 (excessive agency), LLM07 (system prompt leakage). LLM06 covers agents delegated more authority than their task needs — THREATAI-001, THREATAI-002, THREATAI-006.

4. What does an empty detective cell in the control matrix mean, and why escalate it?
   **Answer:** No telemetry or check would reveal the threat occurring (the contrast is DETECT-008 for unauthenticated MCP invocations). You would learn about the threat only from its damage, so the row must be escalated until detection exists.

5. Your team upgrades the underlying model. Which registry threat describes the risk, and which two steps must you repeat?
   **Answer:** THREATAI-020, model and version drift. Repeat control verification (step 5 — regression tests against synthetic scenarios) and the risk register review (step 7), because behavior and safety posture changed silently.

## Chapter summary

- Agentic threat modeling centers on authority: what the agent may do, on whose behalf, and what content steers it.
- The six domains and THREATAI-001..030 catalog give a complete starting inventory; mappings to OWASP LLM01/02/03/04/06/07, the NIST AI RMF functions, and MITRE ATLAS families translate it for auditors and leadership.
- The seven-step method — assets, trust boundaries, attack trees, control matrix, testing checklist, incident playbook, risk register — turns the catalog into decisions.
- Control matrices must have all three columns filled; an empty detective cell is a blind spot, not a formality.
- The model is a living artifact: revisit it at every tool, source, and model change, and after every incident.

### References and further reading

- [REF-009] OWASP Top 10 for LLM Applications (2025) — OWASP GenAI Security Project
- [REF-006] Artificial Intelligence Risk Management Framework (AI RMF 1.0) — NIST
- [REF-012] MITRE ATLAS: Adversarial Threat Landscape for AI Systems — MITRE
- [REF-010] OWASP Agentic AI — Threats and Defenses (emerging guidance) — OWASP GenAI Security Project
- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls — NIST
