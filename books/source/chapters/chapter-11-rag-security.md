# Chapter 11: RAG and Knowledge-Base Security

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


> **In this chapter** — Retrieval-Augmented Generation (RAG) grounds AI answers in your documents, so your knowledge base inherits every security property of your document pipeline — and your answers are only as trustworthy as your retrieval controls. This chapter covers the four registry controls for RAG security (CTRL-RAG-001 through CTRL-RAG-004) and the discipline vector databases must share with primary data stores.

## Learning objectives

- Explain the RAG pattern and why each pipeline stage is a security control point, not just an engineering step.
- Implement ingestion validation and classification-before-ingestion (CTRL-RAG-001) to keep poisoned and over-sensitive content out of indexes.
- Enforce tenant isolation and per-query retrieval authorization (CTRL-RAG-002).
- Preserve provenance and citation integrity (CTRL-RAG-003) so every answer is auditable.
- Manage index lifecycle and deletion (CTRL-RAG-004), including propagation to caches and backups.
- Apply database-grade access control to vector stores, closing THREATAI-014 and THREATAI-028.

## Key concepts and terminology

| Term | Definition |
| --- | --- |
| RAG (Retrieval-Augmented Generation) | An AI pattern where models ground answers in documents retrieved from an index at query time. |
| Ingestion | The pipeline that validates and classifies documents, chunks them, and stores embeddings in an index. |
| Embedding | A numeric vector representing a chunk's meaning, used for semantic similarity search. |
| Vector database | A store of embedding vectors used for semantic retrieval; a data store requiring full access-control discipline. |
| Tenant isolation | Keeping one customer's or unit's content unreachable by another's queries, physically or logically. |
| Retrieval authorization | Deciding, per query, whether the requesting identity may see the retrieved content. |
| Provenance | The verifiable record of which document, version, and retrieval produced each part of an answer. |
| Poisoning | Introducing attacker-influenced content into a knowledge base so it steers future answers (LLM04, THREATAI-011). |
| ACL (Access Control List) | An explicit list of who may read or write a resource. |
| DLP (Data Loss Prevention) | Controls that detect and block sensitive content moving where it should not. |

## Why it matters

RAG turns your document estate into a machine-readable question-answering surface. That is its power and its risk: whatever enters the index becomes retrievable by anyone the retrieval layer allows. Three failure families dominate.

Poisoning: an untrusted or attacker-influenced source enters the knowledge base and steers retrieval-augmented answers (THREATAI-011) — the registry maps this to LLM04 Data and Model Poisoning, because ingestion is the poisoning entry point. Disclosure: documents enter the index before sensitivity classification, so restricted content leaks through ordinary questions (THREATAI-012), and shared indexes return documents across tenant lines when retrieval is not authorized per query (THREATAI-013, mapped to LLM02 Sensitive Information Disclosure). Untraceability: answers that cannot be traced to verifiable sources hide both errors and manipulation (THREATAI-015), making every other RAG control untestable.

There is also a structural trap: vector databases are often deployed as developer conveniences — no authentication, no ACLs, no monitoring (THREATAI-014, THREATAI-028). An open embedding store is an open data store: embeddings can leak content, and the write path lets an attacker plant embeddings directly, bypassing every ingestion gate you built.

## When these controls apply

Apply RAG controls wherever retrieved content influences model output: knowledge assistants, customer-facing answer bots, agent memory, search summarization. The controls bind at four moments: ingestion (validate and classify before anything is embedded), enrollment (when a source or index is registered), query time (authorize every retrieval), and end of life (delete across the index and every downstream copy). They apply equally to proof-of-concept indexes — a pilot index holding real customer documents is a real disclosure risk, not a rehearsal of one.

## How to implement

### The pipeline and its gates (What)

Think of RAG security as gates on a pipeline: content moves left to right; security decisions happen before the index, at the index, and after it.

```
 [Sources]        [Gate 1: validation]    [Gate 2: classification]   [Index]           [Retrieval]          [Answer]
 allowlisted ───► CTRL-RAG-001 ─────────► CTRL-RAG-001/002 ───────► tenant- ─────────► CTRL-RAG-002 ─────► grounded answer
 documents       scan injection          sensitivity label,         partitioned       per-query authz:     + citations
 (owner,         indicators, quarantine  route restricted content   embeddings        identity + tenant    (CTRL-RAG-003:
 license,        anomalies, schema and   to authorized indexes      behind ACLs       + purpose + label;   document ID,
 ACL known)      size checks                                        + TLS + auth      not just index       version, retrieval
                                                                                       membership)          metadata)
                     │ untrusted sources                                             ▲                     │
                     └─ quarantined for review                        vector store treated          ▼
                                                                       as a primary data      SOC: bulk-read and
                                                                       store (THREATAI-028)   cross-tenant anomalies
                                                                                              (CTRL-MON-001, DETECT-012)
```

### Gate 1: validate ingestion (CTRL-RAG-001)

Maintain an allowlist of sources with a named owner, a known license, and known access rules — nothing enters by informal share. At ingestion, scan content for injection indicators (instructions addressed to the model buried in documents), validate structure and size, and quarantine anomalies for human review rather than silently accepting or dropping them.

### Gate 2: classify before embedding (CTRL-RAG-001, CTRL-RAG-002)

Classification must happen *before* the embedding is written, because retrieval authorization is enforced against labels that never exist if you never assigned them. Route restricted content to indexes only authorized identities can reach; route public content to general indexes. This is the cheapest control in the RAG stack: it converts a future disclosure incident into a routing decision made once, at a reviewable moment.

### Isolate tenants and authorize every retrieval (CTRL-RAG-002)

Two layers, both required. Physical or logical isolation keeps tenant content in separate indexes or strictly partitioned namespaces (THREATAI-023 covers the shared-infrastructure variant). Per-query authorization checks the requesting identity against tenant and classification labels *at retrieval time* — index membership alone is not authorization, because agents and services often share indexes across features; the query context, not the index, carries the tenant.

### Persist provenance with every answer (CTRL-RAG-003)

Store document ID, version, retrieval metadata, and chunk references with every generated answer. Provenance serves three defenses: users verify claims, auditors trace why an answer said what it said, and security teams detect manipulated content — an answer citing a document version that never existed means something in the pipeline is lying. Provenance also makes indirect injection (THREATAI-017) investigable: walk back from the suspicious answer to the exact chunk that carried the instructions.

### Manage index lifecycle and deletion (CTRL-RAG-004)

Indexes are living data stores: apply retention schedules, and when deletion happens, propagate it to caches, backups, and downstream copies. Excessive retention of conversation and retrieval logs preserves sensitive content beyond its purpose (THREATAI-022), so retention policy must cover retrieval *logs* too, not only documents.

### Treat the vector store as a primary database (THREATAI-014, THREATAI-028)

The embedding store gets the same discipline as your transactional systems: authentication on every connection, TLS, network ACLs, role-based access, and monitoring. The registry pairs CTRL-RAG-002 with the cache controls (CTRL-CACHE-001, CTRL-CACHE-003) to make the point structural: vector stores belong in the data zone, behind the same identity and zoning rules, with unauthenticated access treated as boundary failure — the condition DETECT-013 watches for on internal services. *Trade-off:* strict per-query authorization adds latency, and classification backlogs are real. The alternative — trusting index boundaries — is how THREATAI-012 and THREATAI-013 incidents happen. Start with coarse classification (public / internal / restricted) and refine; do not wait for a perfect taxonomy.

## Case-study connection

The registry ties the rag threat domain (THREATAI-011 through THREATAI-015) primarily to STAGE-12, where the chain reaches customer data and product-code records (ASSET-010): poisoned or unclassified ingestion and cross-tenant leakage turn an AI convenience into a disclosure channel. The controls are CTRL-RAG-001 through CTRL-RAG-004, supported by CTRL-SP-002 (context-based authorization) and CTRL-MON-001 (correlated telemetry). On the detection side, DETECT-012 flags bulk reads of customer and pcode record classes, and DETECT-013 flags unauthenticated access to data-zone services — the shape a naked vector store presents. Objective OBJ-008 (RAG and knowledge-base security) is the competency this chapter delivers.

## Common mistakes

- Indexing first, classifying later — once restricted content is embedded, you are retrofitting authorization onto a disclosure that already happened (THREATAI-012).
- Treating index membership as authorization; a shared index with a soft tenant filter leaks across tenants (THREATAI-013).
- Deploying the vector database with defaults: no authentication, no TLS, open network position (THREATAI-014, THREATAI-028).
- Trusting whatever a source publishes — un-allowlisted ingestion is the LLM04 poisoning entry point (THREATAI-011).
- Showing answers without citations, or with citations that do not resolve to a stored document ID and version (THREATAI-015).
- Deleting a document and calling it deleted — embeddings, caches, and backups hold the content until deletion propagates (CTRL-RAG-004).

## Defensive checklist

- [ ] Every ingestion source is allowlisted with a named owner, license, and access rules (CTRL-RAG-001).
- [ ] Ingestion scans for injection indicators and quarantines anomalies for human review (CTRL-RAG-001).
- [ ] Documents are classified before embedding; restricted content routes only to authorized indexes (CTRL-RAG-001, CTRL-RAG-002).
- [ ] Tenant isolation is enforced physically or logically and tested like a production data path (THREATAI-023).
- [ ] Retrieval authorization evaluates identity, tenant, purpose, and classification label on every query (CTRL-RAG-002).
- [ ] The vector store requires authentication and TLS, sits in the data zone, and has ACLs and monitoring (THREATAI-028, CTRL-CACHE-001, CTRL-CACHE-003).
- [ ] Every answer persists document ID, version, and retrieval metadata (CTRL-RAG-003).
- [ ] Retention schedules cover indexes, embeddings, conversation logs, and caches; deletion propagates to backups (CTRL-RAG-004, THREATAI-022).
- [ ] Bulk-read and cross-tenant anomalies on customer record classes alert in the SOC pipeline (DETECT-012, CTRL-MON-001).
- [ ] Unauthenticated access to any internal data-zone service, including vector stores, alerts as boundary drift (DETECT-013).

## Knowledge checks

1. Why must classification happen before embedding rather than after?
   **Answer:** Retrieval authorization is enforced against classification labels at query time; if content is embedded before it is labeled, restricted material is already retrievable and the control becomes cleanup, not a gate (THREATAI-012).

2. What is the difference between tenant isolation and retrieval authorization, and why are both required?
   **Answer:** Isolation physically or logically separates tenant content (separate indexes or strict partitions); authorization decides per query whether the requesting identity may see specific content given tenant and classification labels. Isolation limits the reachable set; authorization enforces the rules within it — one without the other fails THREATAI-013.

3. An assistant's answer contains instructions the source author never wrote. Which control pair makes this investigable?
   **Answer:** Provenance (CTRL-RAG-003) ties the answer to the exact document ID, version, and chunk retrieved; ingestion scanning (CTRL-RAG-001) is the control that should have caught hidden instructions. Together they trace and quarantine the manipulated content (THREATAI-017).

4. What does it mean operationally to give a vector database "the same discipline as a primary database"?
   **Answer:** Authentication on every connection, TLS in transit, network ACLs placing it in the data zone, role-based access to collections, and monitoring of reads and writes — per THREATAI-014 and THREATAI-028, enforced by CTRL-RAG-002 with CTRL-CACHE-001/003.

5. A document is deleted from the source system. What must the RAG lifecycle control guarantee?
   **Answer:** That deletion propagates to the index, embeddings, caches, backups, and downstream copies, and that retention schedules cover retrieval logs too (CTRL-RAG-004) — otherwise the content remains retrievable from secondary stores.

## Chapter summary

- RAG security is pipeline security: four gates — validation, classification, retrieval authorization, lifecycle — mapped to CTRL-RAG-001 through CTRL-RAG-004.
- Poisoning enters at ingestion (LLM04, THREATAI-011); disclosure happens when classification or per-query authorization is missing (LLM02, THREATAI-012, THREATAI-013).
- Provenance makes every other control testable: answers must carry document IDs, versions, and retrieval metadata (CTRL-RAG-003).
- Vector databases are data stores, not developer toys; they need authentication, zoning, ACLs, and monitoring like any primary system (THREATAI-014, THREATAI-028).
- Deletion is a propagation problem across indexes, caches, and backups — retention must cover retrieval logs too (CTRL-RAG-004, THREATAI-022).

### References and further reading

- [REF-009] OWASP Top 10 for LLM Applications (2025) — OWASP GenAI Security Project
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
- [REF-016] Redis Security Guide — Redis
- [REF-003] NIST SP 800-53 Rev. 5: Security and Privacy Controls — NIST
