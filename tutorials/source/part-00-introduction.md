# Part 0: Introduction — How to Use This Series

## In plain language: Chained failures

> **Picture it like this:** A burglar uses an open gate, then a key under the mat, then an unlocked safe.

- **What:** Several small weaknesses that connect into one serious breach.
- **Why it matters:** Each team may see only its own "minor" issue.
- **When to care:** Any time one system trusts another.
- **How to defend:** Draw who trusts whom, then break at least one link, ideally several.

```flow
1. Small weakness
2. It gives access to a second system
3. Access grows
4. Data is exposed
```


> **What you'll learn** — What the *Chained AI & Enterprise Defense* series teaches, who it is for, and how the tutorials, book chapters, workbook labs, and local tools fit together. You will also preview the twelve-stage case study and learn the safety rules that keep every exercise defensive and fully synthetic.

## Prerequisites

- General software engineering, IT, or security curiosity. You do **not** need offensive-security skills; this series never asks you to attack anything.
- Comfort with a terminal and with reading JSON. All hands-on work uses simple commands such as `npm` and `jq`.
- Node.js 22 or newer if you want to run the repository's web portal and linter tools locally.
- No prior knowledge of SAML, MCP, or SOC tooling is assumed — each part defines its terms on first use.

## Learning objectives

By the end of this part, you will be able to:

- Describe the structure of the series: 13 tutorial parts (this one plus Parts 1–12), a 22-chapter book, and 20 workbook labs.
- Preview the twelve-stage case study (STAGE-01 through STAGE-12) and explain why it is presented as one chained story rather than twelve separate incidents.
- Map every tutorial to its companion book chapters and workbook labs so you can plan your own study path.
- Run the repository's web portal, configuration linters, and telemetry tools on your own machine.
- State the safety and synthetic-data ground rules that govern every example in the series.

## Concept

**What** is this series? *Chained AI & Enterprise Defense* is an open-source, defensive security education project (code licensed MIT, documentation CC BY-SA 4.0). It teaches how individually survivable weaknesses — a loose federation check here, an unauthenticated cache there — combine into a single enterprise-level breach, and how layered controls interrupt that combination. The project's registry, `content/registry/enterprise-defense.json`, is the single source of truth: twelve attack-chain stages (STAGE-01..12), threats (THREAT-001..012), controls (CTRL-*), detections (DETECT-001..013), synthetic telemetry events (TELEM-001..014), labs (LAB-001..020), and references (REF-001..022). Every identifier you meet in these tutorials resolves back to that registry.

**Why** teach defense through a chain? Because real breaches are rarely one bug. They are sequences in which each step makes the next cheaper and quieter. Studying the chain teaches you to ask the question that matters in design reviews: *"If this control fails, what does the attacker reach next?"* That is blast-radius thinking, and it is the through-line of the whole series.

**When** should you work through it? Any order is survivable, but the intended path is Parts 1–6 (foundations: identity, workflows and APIs, sandbox isolation, secrets and sessions, MCP tool security), then Parts 7–12 (AI-specific risks, databases and warehouses, middleware, SOC detection, incident response, and the resilience capstone). Each part is self-contained, defines its own vocabulary, and ends with a pointer to what comes next.

**How** do the materials interlock? Each tutorial part maps to book chapters in `books/source/chapters/` and labs in `books/source/workbook/`. The companion book's chapter list runs from Chapter 1 (*Introduction to Chained Enterprise Security Failures*) to Chapter 22 (*Conclusion and Practical Reference Material*), and the workbook carries LAB-001 through LAB-020. If you prefer guided pacing, the registry also defines a six-week self-paced cohort (Week 1 covers Chapters 1–3, Tutorials 0–2, LAB-001/002; and so on through Week 6) and a two-day instructor-led workshop that condenses the same journey into eleven sessions.

### Who this series is for

- **Application and platform engineers** building AI-native systems — agents, Model Context Protocol (MCP) servers, retrieval-augmented pipelines — who need production-grade boundaries.
- **Security engineers and SOC analysts** who want detection hypotheses and telemetry design grounded in a concrete enterprise scenario.
- **Enterprise architects and technical leaders** who must reason about blast radius, defense in depth, and residual risk when a control fails.
- **Students and career changers** who want a rigorous, safe, end-to-end case study rather than isolated tips.

### Running the portal and tools locally

Everything runs client-side; nothing is transmitted anywhere. From a clone of the repository:

1. `npm install` — installs workspace dependencies (Node.js 22+ required).
2. `npm run dev` — starts the web portal (a Vite app under `apps/web-portal`) for browsing the case study, controls, and detections.
3. `npm test` — runs the Vitest suites, including tests for the bundled apps: `apps/mcp-config-linter`, `apps/sandbox-egress-validator`, and `apps/rag-ingestion-scanner`.
4. Registry tooling under `tools/` (for example `registry-validator` and `traceability-validator`) checks that content, controls, and citations stay consistent.

The linters accept a JSON configuration and return severity-rated findings with control references — you will use them directly in Parts 4 and 6.

### Safety and synthetic-data statement

This is defensive education only. The series contains **no exploit code, no payloads, no token-extraction procedures, and no unauthorized-access instructions**. Every hostname, credential, and data record is synthetic and uses `*.example` domains reserved for documentation. The case study's organization, users, and systems are invented; the scenario facts (such as session counts) exist to make defense design concrete, not to enable attack replication. If you believe you have found a real weakness in a system you work on, follow your organization's responsible-disclosure process — never this course material.

## Worked example

To see the shape of the journey before you start, here is the twelve-stage case study at a glance, with the tutorial part that covers each stage:

```
 THE CHAINED CASE STUDY (all synthetic)

 STAGE-01 Identity trust failure .............. Part 2  (also Part 1)
 STAGE-02 Workflow manipulation ............... Part 3
 STAGE-03 API documentation exposure .......... Part 3
 STAGE-04 Sandbox isolation failure ........... Part 4
 STAGE-05 Search and infrastructure info ...... Part 5
 STAGE-06 Cache and session exposure .......... Parts 2 and 5
 STAGE-07 Administrative config exposure ...... Part 5
 STAGE-08 MCP authentication weakness ......... Part 6  (also Parts 7)
 STAGE-09 Shared warehouse credentials ........ Part 8
 STAGE-10 Cross-database trust expansion ...... Part 8
 STAGE-11 Middleware/API spec exposure ........ Part 9
 STAGE-12 Sensitive customer data exposure .... Parts 7, 9, 10, 11
```

And here is how your study loop works — tutorial, chapter, lab — with the registry at the center:

```
        +-----------------------------+
        |  content/registry/          |
        |  enterprise-defense.json    |   (single source of truth)
        +--------------+--------------+
                       |
        +--------------+---------------+
        |                              |
        v                              v
 +-------------+   read deeply   +------------------+
 | Tutorial    | --------------> | Book chapter     |
 | (this       |                 | books/source/    |
 |  series)    | <-------------- | chapters/        |
 +------+------+   context       +--------+---------+
        |                                  |
        | practice                         | apply
        v                                  v
 +-------------+                  +------------------+
 | Workbook    |                  | Local tools      |
 | lab         | <--------------> | apps/* linters,  |
 | (LAB-xxx)   |   fixtures       | services/*, npm  |
 +-------------+                  +------------------+
```

For example, Part 2 (Identity and SAML Security) pairs with Chapters 2–3 of the book and workbook labs LAB-001 (Identity trust review) and LAB-002 (SAML configuration assessment). Part 6 (MCP Server and Tool Security) pairs with Chapters 9–10 and labs LAB-009/LAB-010, which use the `mcp-config-linter` app bundled in the repo.

## Practice exercises

1. **Set up your lab.** Clone the repository, run `npm install`, then `npm run dev`. Open the web portal and find the twelve-stage case study view. Write down which stage surprises you most and why.
2. **Interrogate the registry.** Using `jq`, list the stage IDs and titles: `jq -r '.stages[] | "\(.id) \(.title)"' content/registry/enterprise-defense.json`. Then count the controls and detections. Note the naming pattern — which categories (IAM, ORCH, API, SBX, CACHE, SEC, MCP, DATA, MID, SP) can you infer just from control IDs?
3. **Plan your path.** Using the stage table above, sketch a six-week study plan that assigns two to three stages per week, and name the lab you will complete for each. Compare it with the registry's built-in cohort plan.

## Expected outcomes

After this part, you should have the repository running locally, know where the registry lives, and be able to state — without looking — what STAGE-01 and STAGE-12 are and why the series treats them as two ends of one chain. You should also be able to explain to a colleague why this material is safe to share: everything is synthetic, defensive, and disclosure-oriented.

## Knowledge check

1. What is the single source of truth for stage, control, detection, and lab identifiers in this project?

   **Answer:** The content registry at `content/registry/enterprise-defense.json`. All deliverables — tutorials, book chapters, labs, tools, and telemetry — reference its stable identifiers (STAGE-*, CTRL-*, DETECT-*, LAB-*, REF-*).

2. Why does the series present twelve weaknesses as one chain instead of twelve separate incidents?

   **Answer:** Because chained failures are the real-world pattern: individually survivable weaknesses combine into an enterprise-level breach. Studying the chain teaches blast-radius and defense-in-depth reasoning that isolated vulnerability examples cannot.

3. Which command starts the local web portal, and what is required first?

   **Answer:** `npm run dev` (a Vite application under `apps/web-portal`), after running `npm install` with Node.js 22 or newer.

4. True or false: the tutorials include working exploit techniques so learners can verify findings themselves.

   **Answer:** False. This is defensive education only — no exploit code, payloads, token-extraction procedures, or unauthorized-access instructions. All examples are synthetic `*.example` systems.

## Summary

- The series is a 13-part tutorial path over an open-source project whose registry defines 12 case-study stages, 40+ controls, 13 detections, 14 telemetry event types, and 20 workbook labs.
- The case study shows one synthetic organization failing twelve times in sequence — from federation trust (STAGE-01) to customer data (STAGE-12) — so you learn to interrupt chains, not just patch bugs.
- Tutorials map to book chapters and labs: for instance, Part 2 pairs with Chapters 2–3 and LAB-001/002; Part 6 pairs with Chapters 9–10 and LAB-009/010.
- The portal and linter tools run locally with Node 22+: `npm install`, `npm run dev`, `npm test`. Everything is client-side.
- Safety first: defensive content only, fully synthetic `*.example` data, and responsible disclosure outside the course.

## What's next

Part 1 explains the core idea the whole series is built on: how individually survivable weaknesses chain into enterprise-scale failures — and the first defensive principles that break them.

## References

- [REF-002] NIST Cybersecurity Framework (CSF) 2.0 — NIST
- [REF-001] NIST SP 800-207: Zero Trust Architecture — NIST
- [REF-006] Artificial Intelligence Risk Management Framework (AI RMF 1.0) — NIST
