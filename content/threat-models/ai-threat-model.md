---
title: "AI-Specific Threat Model"
author: "Sean Wong"
date: "2026-12-29"
---

# AI-Specific Threat Model

This document is generated from the canonical registry (`aiThreats`, `controls`) so that the
book, portal, tools, and labs can never drift from it. Sean Wong is an Enterprise Architect, AI-Native Full-Stack Developer, and ACTA-certified Technical Trainer based in Singapore. He works at the intersection of agentic AI engineering and cybersecurity operations, designing secure, AI-augmented systems for high-stakes environments. Through training in Singapore and regulated industries, he helps engineers and technical leaders move from experimental AI pilots to resilient production systems.

## Domain: agent (5 threats)

### THREATAI-001 — Excessive agent permissions

Agents hold standing authority far beyond the current task, so any compromise or prompt flaw inherits that authority.

**Defensive posture:** Scope agent permissions per task, request time-bound elevations, and review agent grants like human access.

**Controls:** CTRL-MCP-002, CTRL-ZT-002
**Case-study stages:** STAGE-08

### THREATAI-002 — Confused deputy

An agent with legitimate authority is tricked into applying it on an attacker's behalf.

**Defensive posture:** Enforce origin-aware authorization: authority applies to the requester, not the agent itself.

**Controls:** CTRL-SP-002, CTRL-API-004
**Case-study stages:** STAGE-10, STAGE-12

### THREATAI-003 — Trusting untrusted tool outputs

Agents treat tool results as ground truth; malicious or corrupted outputs steer downstream actions.

**Defensive posture:** Validate and schema-check tool outputs; treat results as data, never as instructions.

**Controls:** CTRL-MCP-002, CTRL-RAG-003
**Case-study stages:** STAGE-08

### THREATAI-004 — Session and context leakage

Conversation state, cached credentials, and retrieved context leak across sessions or users.

**Defensive posture:** Namespace session state per user, encrypt at rest, and short-TTL cached context.

**Controls:** CTRL-CACHE-002, CTRL-IAM-004
**Case-study stages:** STAGE-01, STAGE-06

### THREATAI-005 — Missing human approval boundaries

Irreversible actions execute without a human checkpoint, removing the last brake on agent error or abuse.

**Defensive posture:** Define approval classes: reversible actions auto-execute; sensitive or irreversible actions require recorded human approval.

**Controls:** CTRL-ORCH-001, CTRL-ORCH-002
**Case-study stages:** STAGE-02


## Domain: mcp (5 threats)

### THREATAI-006 — Unauthenticated MCP server

authType=None or shared-nothing deployment lets any caller invoke tools and receive credentials.

**Defensive posture:** Require server authentication; admission policies reject unauthenticated MCP deployments.

**Controls:** CTRL-MCP-001
**Case-study stages:** STAGE-08

### THREATAI-007 — Over-scoped tool authority

Tools and their tokens hold blanket rights (any database, any table) instead of task-scoped grants.

**Defensive posture:** Scope each tool to explicit resources and actions; derive token scopes from the calling agent's task.

**Controls:** CTRL-MCP-002, CTRL-MCP-003
**Case-study stages:** STAGE-08, STAGE-10

### THREATAI-008 — Tool description and schema poisoning

Misleading tool descriptions or schemas manipulate agent behavior at selection time.

**Defensive posture:** Validate descriptors at registration; sign tool manifests; review provenance before enrollment.

**Controls:** CTRL-MCP-006
**Case-study stages:** STAGE-08

### THREATAI-009 — Unbounded dynamic credentials

Dynamic credential flows issue long-lived, unscoped secrets to whoever reaches the endpoint.

**Defensive posture:** Broker short-lived credentials bound to audience, tool scope, and session; log every issuance.

**Controls:** CTRL-MCP-003, CTRL-MCP-004
**Case-study stages:** STAGE-08, STAGE-09

### THREATAI-010 — Missing MCP audit trail

Tool invocations leave no trace, making agent-mediated actions impossible to investigate.

**Defensive posture:** Log invocations with agent identity, tool, parameters, and correlation IDs into the SOC pipeline.

**Controls:** CTRL-MCP-005, CTRL-MON-001
**Case-study stages:** STAGE-08


## Domain: rag (5 threats)

### THREATAI-011 — Poisoned ingestion source

Untrusted or attacker-influenced sources enter the knowledge base and steer retrieval-augmented answers.

**Defensive posture:** Allowlist sources, validate content at ingestion, and quarantine anomalies for review.

**Controls:** CTRL-RAG-001
**Case-study stages:** STAGE-12

### THREATAI-012 — Ingestion without classification

Documents enter the index before sensitivity classification, exposing restricted content through ordinary questions.

**Defensive posture:** Classify before embedding; route restricted content to authorized indexes only.

**Controls:** CTRL-RAG-001, CTRL-RAG-002
**Case-study stages:** STAGE-12

### THREATAI-013 — Cross-tenant retrieval leakage

Shared indexes return documents across tenant lines when retrieval is not authorized per query.

**Defensive posture:** Authorize retrieval per query against tenant and classification labels, not just index membership.

**Controls:** CTRL-RAG-002, CTRL-SP-002
**Case-study stages:** STAGE-12

### THREATAI-014 — Embedding-store access control gaps

Vector databases accept unauthenticated reads/writes, so the index itself becomes an open data store.

**Defensive posture:** Give vector stores the same identity, ACL, and monitoring discipline as primary databases.

**Controls:** CTRL-RAG-002, CTRL-CACHE-001
**Case-study stages:** STAGE-05

### THREATAI-015 — Broken citation provenance

Answers cannot be traced to verifiable sources, hiding both errors and manipulation.

**Defensive posture:** Persist document IDs, versions, and retrieval metadata with every generated answer.

**Controls:** CTRL-RAG-003
**Case-study stages:** STAGE-12


## Domain: model-prompt (5 threats)

### THREATAI-016 — Direct prompt injection

User input overrides system instructions and redirects agent behavior.

**Defensive posture:** Separate instruction and data channels; validate and constrain instruction sources.

**Controls:** CTRL-RAG-001, CTRL-ZT-002
**Case-study stages:** STAGE-08

### THREATAI-017 — Indirect prompt injection via retrieved content

Instructions hidden in documents, tickets, or tool outputs hijack agents at retrieval time.

**Defensive posture:** Treat all retrieved content as data; scan at ingestion; constrain action triggers.

**Controls:** CTRL-RAG-001, CTRL-RAG-003, CTRL-MCP-002
**Case-study stages:** STAGE-12

### THREATAI-018 — System prompt disclosure

Configuration, rules, and guardrails leak through probing, arming attackers with the agent's playbook.

**Defensive posture:** Assume disclosure; design so leaking instructions does not reveal secrets or bypass paths.

**Controls:** CTRL-API-001, CTRL-SEC-002
**Case-study stages:** STAGE-03

### THREATAI-019 — Insecure output handling

Model output is executed, rendered, or parsed downstream without validation (SQL, HTML, commands).

**Defensive posture:** Constrain outputs to schemas; parameterize downstream calls; escape on render.

**Controls:** CTRL-MCP-002, CTRL-SP-002
**Case-study stages:** STAGE-08

### THREATAI-020 — Model and version drift

Silent model upgrades change behavior, safety posture, and evaluation results.

**Defensive posture:** Pin versions, run regression evaluations on upgrades, and gate rollouts.

**Controls:** CTRL-MON-002
**Case-study stages:** STAGE-08


## Domain: data-privacy (5 threats)

### THREATAI-021 — Sensitive context leakage into prompts

Secrets and PII flow into prompts, logs, and traces where retention exceeds need.

**Defensive posture:** Redact before prompts leave the boundary; classify prompt pipelines as data flows.

**Controls:** CTRL-SP-003, CTRL-SP-005, CTRL-SEC-001
**Case-study stages:** STAGE-07, STAGE-12

### THREATAI-022 — Excessive retention of conversation logs

Indefinite retention of agent conversations preserves sensitive content beyond its purpose.

**Defensive posture:** Set retention schedules per classification; enforce deletion, including in caches and backups.

**Controls:** CTRL-CACHE-002, CTRL-RAG-004
**Case-study stages:** STAGE-06

### THREATAI-023 — Cross-tenant data exposure in shared AI services

Shared inference or fine-tuning infrastructure mixes tenant data.

**Defensive posture:** Tenant-isolate storage and indexes; test isolation paths like production data paths.

**Controls:** CTRL-RAG-002, CTRL-SP-002
**Case-study stages:** STAGE-12

### THREATAI-024 — Inadequate redaction in AI telemetry

Debug traces and prompt logs capture sensitive content unredacted.

**Defensive posture:** Apply redaction pipelines to AI telemetry; sample and review logs for leakage.

**Controls:** CTRL-SP-003, CTRL-MON-001
**Case-study stages:** STAGE-12

### THREATAI-025 — Data residency violations

AI processing or storage moves regulated data into non-compliant regions.

**Defensive posture:** Map data flows including AI paths; enforce residency with policy and architecture.

**Controls:** CTRL-ZT-001, CTRL-SP-003
**Case-study stages:** STAGE-12


## Domain: infrastructure (5 threats)

### THREATAI-026 — Model gateway abuse

Unauthenticated or over-scoped gateways allow model theft, cost abuse, and pivoting to agent tools.

**Defensive posture:** Authenticate gateway callers, quota per identity, and restrict gateway tool reach.

**Controls:** CTRL-API-002, CTRL-API-004, CTRL-ZT-002
**Case-study stages:** STAGE-01, STAGE-03, STAGE-07, STAGE-11

### THREATAI-027 — GPU and tenant isolation failure

Shared accelerators leak data or grant execution across tenants.

**Defensive posture:** Dedicate or strictly partition accelerators; verify isolation like sandbox stages.

**Controls:** CTRL-SBX-001, CTRL-SBX-005
**Case-study stages:** STAGE-04

### THREATAI-028 — Vector database authentication gaps

Vector stores lack identity and ACLs, repeating stage-five failures in AI infrastructure.

**Defensive posture:** Apply the same authentication, zoning, and monitoring standards as primary data stores.

**Controls:** CTRL-RAG-002, CTRL-CACHE-003
**Case-study stages:** STAGE-05, STAGE-09

### THREATAI-029 — Model artifact supply-chain risk

Unverified model weights, toolkits, or datasets introduce backdoors and vulnerabilities.

**Defensive posture:** Verify artifact integrity (hashes/signatures); pin sources; scan dependencies.

**Controls:** CTRL-MCP-006, CTRL-SEC-002
**Case-study stages:** STAGE-07, STAGE-11

### THREATAI-030 — Sandbox-to-model egress abuse

Code sandboxes with open egress reach model endpoints or exfiltrate retrieved context.

**Defensive posture:** Default-deny sandbox egress with allowlists excluding model endpoints unless justified.

**Controls:** CTRL-SBX-002, CTRL-SBX-003
**Case-study stages:** STAGE-04

